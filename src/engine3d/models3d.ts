import * as THREE from 'three';
import {
  CLINIC_FLOOR_ELEV,
  RECEPTION_CHAIR_LOCAL_X,
  RECEPTION_CHAIR_LOCAL_Z,
  WORLD_TREES,
  WorldTreeDef,
  WorldTreeSpecies,
} from '../engine/isometricMath';
import { ClinicRoom, SpriteKind } from '../types/clinic';
import { glbRegistry } from './glbRegistry';
import {
  buildSudaneseExterior3D,
  createNeemFoliageTexture,
  createNeemBoughGeometry,
  createNeemSkirtGeometry,
  PatientTransportRequest,
  PatientTransportStatus,
} from './sudaneseExterior3d';
import { batchStaticMeshes } from './staticBatch';
import { applyCrispSignageShader, TextureBundle } from './textures3d';

export { WORLD_TREES };
export type { WorldTreeDef };

function setShadow(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      if (child.userData.noCastShadow) {
        child.castShadow = false;
        child.receiveShadow = false;
        return;
      }
      if (child.userData.receiveOnly) {
        child.castShadow = false;
        child.receiveShadow = receive;
        return;
      }
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function makeMat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial(params);
}

export interface ClinicDoorHandle {
  id: string;
  kind: 'sliding_z' | 'swing_z' | 'swing_x';
  centerX: number;
  centerZ: number;
  triggerRadius: number;
  requiredRoomId?: string;
  alwaysOpen?: boolean;
  manualPush?: boolean;
  openAmount: number;
  swingSign?: number;
  holdTimer?: number;
  leftLeaf: THREE.Object3D;
  rightLeaf?: THREE.Object3D;
  baseOffset?: number;
}

export interface DoorActorInput {
  x: number;
  z: number;
  vx: number;
  vz: number;
  isMoving: boolean;
}

export interface SmartLightMeta {
  kind: 'garden_lamp' | 'street_lamp' | 'indoor_lamp' | 'wall_lamp' | 'sign_lamp' | 'ir_lamp';
  localPos: [number, number, number];
  emissiveMats: THREE.MeshStandardMaterial[];
  softEmissiveMats?: THREE.MeshStandardMaterial[];
  haloMats?: THREE.MeshBasicMaterial[];
  haloMaxOpacities?: number[];
}

export interface WaterCoolerRigMeta {
  alcoveCup: THREE.Group;
  alcoveWater: THREE.Mesh;
  stream: THREE.Mesh;
  returnedCup: THREE.Group;
  bubble: THREE.Mesh;
}

export interface ReceptionDeskRigMeta {
  deskFile: THREE.Group;
}

export interface FountainRigMeta {
  arcs: THREE.Mesh[];
  ripples: THREE.Mesh[];
  waterMat: THREE.MeshStandardMaterial;
}

export interface MagnetoRigMeta {
  solenoidRing: THREE.Group;
  coilMat: THREE.MeshStandardMaterial;
  fluxMat: THREE.MeshBasicMaterial;
  ledMat: THREE.MeshStandardMaterial;
  consoleAnchor: THREE.Object3D;
  currentX: number;
  currentVelX: number;
  scanPhase: number;
}

export interface TiltTableRigMeta {
  tiltGroup: THREE.Group;
  strapsGroup: THREE.Group;
  ramMesh: THREE.Mesh;
  ledMat: THREE.MeshStandardMaterial;
  consoleAnchor: THREE.Object3D;
  currentTiltAlpha: number;
  currentDeg: number;
}

export interface TractionTableRigMeta {
  lumbarSlideGroup: THREE.Group;
  winchDrum: THREE.Mesh;
  ledMat: THREE.MeshStandardMaterial;
  consoleAnchor: THREE.Object3D;
  currentSlideX: number;
}

export interface BikeStationRigMeta {
  crankGroup: THREE.Group;
  wheelMesh: THREE.Mesh;
  screenMat: THREE.MeshStandardMaterial;
  consoleAnchor: THREE.Object3D;
}

export interface TreadmillStationRigMeta {
  deckTiltGroup: THREE.Group;
  beltSlats: THREE.Mesh[];
  screenMat: THREE.MeshStandardMaterial;
  consoleAnchor: THREE.Object3D;
  beltPhase: number;
}

export interface ParallelBarsRigMeta {
  railsGroup: THREE.Group;
  consoleAnchor: THREE.Object3D;
  currentOffsetY: number;
}

export interface WallBarsRigMeta {
  bandsGroup: THREE.Group;
  consoleAnchor: THREE.Object3D;
}

export interface PulleyRigMeta {
  stackPlates: THREE.Mesh[];
  pinMesh: THREE.Mesh;
  carriageGroup: THREE.Group;
  handleL: THREE.Mesh;
  handleR: THREE.Mesh;
  consoleAnchor: THREE.Object3D;
}

export interface BalanceStationRigMeta {
  plateGroup: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  screenMat: THREE.MeshStandardMaterial;
  consoleAnchor: THREE.Object3D;
}

export interface ClinicWorldHandle {
  group: THREE.Group;
  doors: ClinicDoorHandle[];
  skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uNightFactor: { value: number };
    uTime: { value: number };
  };
  roomLightMats: Map<string, THREE.MeshStandardMaterial>;
  roomWashMats: Map<string, THREE.MeshBasicMaterial>;
  roomPoolMats: Map<string, THREE.MeshBasicMaterial>;
  roomSconceAnchors: Map<string, { x: number; y: number; z: number }>;
  interiorCoveMat: THREE.MeshStandardMaterial;
  entranceSconceMat: THREE.MeshStandardMaterial;
  facadeSignMat: THREE.MeshStandardMaterial;
  villaWinMat: THREE.MeshStandardMaterial;
  pillarLanternMat: THREE.MeshStandardMaterial;
  worldTreeHitMeshes: THREE.Group;
  lockedRoomCovers: THREE.Mesh[];
  updateExterior?: (timeSec: number, nightBlend: number) => void;
  dispatchPatientTransport?: (req: PatientTransportRequest) => void;
  getPatientTransportState?: (id: string) => PatientTransportStatus | null;
  notifyPassengerTransferred?: (id: string) => void;
  setZoomLod: (zoom: number) => void;
  dispose: () => void;
}

export function updateDoors3D(
  doors: ClinicDoorHandle[],
  actors: DoorActorInput[],
  unlockedRooms: Set<string>,
  dt: number
) {
  for (const door of doors) {
    let target = 0;
    let isOpeningNow = false;

    if (door.alwaysOpen) {
      target = 1;
      isOpeningNow = true;
    } else {
      const canOpen = !door.requiredRoomId || unlockedRooms.has(door.requiredRoomId);
      if (canOpen) {
        if (door.manualPush) {
          // Interior hinged doors start yielding smoothly as a person reaches to push (~0.80m),
          // swing smoothly clear as they cross the threshold, then settle closed via hydraulic closer
          let pushed = false;
          let pushTarget = 0;
          let pushDir = door.swingSign ?? 1;

          for (const actor of actors) {
            const dx = actor.x - door.centerX;
            const dz = actor.z - door.centerZ;
            const perpDist = door.kind === 'swing_z' ? Math.abs(dx) : Math.abs(dz);
            const alongDist = door.kind === 'swing_z' ? Math.abs(dz) : Math.abs(dx);
            if (alongDist > 0.62 || perpDist > 0.82) continue;

            const speed = Math.hypot(actor.vx, actor.vz);
            const approachDot =
              door.kind === 'swing_z'
                ? -Math.sign(dx || 1) * (actor.vx / (speed || 1))
                : -Math.sign(dz || 1) * (actor.vz / (speed || 1));
            const headingIntoDoor = actor.isMoving && speed > 0.08 && approachDot > 0.15;

            if (headingIntoDoor && perpDist <= 0.82) {
              pushed = true;
              const proximity = THREE.MathUtils.clamp((0.82 - perpDist) / 0.38, 0.35, 1.0);
              pushTarget = Math.max(pushTarget, proximity);
              if (door.openAmount < 0.18) {
                if (door.kind === 'swing_z') {
                  const travelX = Math.abs(actor.vx) > 0.05 ? Math.sign(actor.vx) : -Math.sign(dx || -1);
                  pushDir = travelX >= 0 ? -1 : 1;
                } else {
                  const travelZ = Math.abs(actor.vz) > 0.05 ? Math.sign(actor.vz) : -Math.sign(dz || -1);
                  pushDir = travelZ >= 0 ? -1 : 1;
                }
                door.swingSign = pushDir;
              }
            } else if (perpDist <= 0.44 && (actor.isMoving || door.openAmount > 0.16)) {
              pushed = true;
              pushTarget = 1.0;
            }
          }

          if (pushed) {
            target = Math.max(door.openAmount, pushTarget);
            isOpeningNow = true;
            door.holdTimer = Math.max(door.holdTimer ?? 0, 0.38);
          } else if ((door.holdTimer ?? 0) > 0) {
            door.holdTimer = Math.max(0, (door.holdTimer ?? 0) - dt);
            target = Math.max(door.openAmount * 0.96, 0.86);
          } else {
            target = 0;
          }
        } else {
          // Automatic exterior sliding entrance doors
          for (const actor of actors) {
            if (Math.hypot(actor.x - door.centerX, actor.z - door.centerZ) <= door.triggerRadius) {
              target = 1;
              isOpeningNow = true;
              break;
            }
          }
        }
      }
    }

    // Smooth inertia curve: calm hydraulic open/close without robotic snap
    const dampRate = door.manualPush
      ? isOpeningNow
        ? 8.2
        : target > 0.05
          ? 3.8
          : 2.6
      : isOpeningNow
        ? 6.4
        : 3.8;
    door.openAmount = THREE.MathUtils.damp(door.openAmount, target, dampRate, dt);
    if (!isOpeningNow && target === 0 && door.openAmount < 0.004) {
      door.openAmount = 0;
    }

    // Soft S-curve easing for hinged leaf feel
    const easedSwing =
      door.openAmount <= 0
        ? 0
        : door.openAmount * door.openAmount * (3 - 2 * door.openAmount) * 0.25 +
          door.openAmount * 0.75;

    if (door.kind === 'sliding_z') {
      const base = door.baseOffset ?? 0.47;
      const slide = door.openAmount * 0.82;
      door.leftLeaf.position.z = -base - slide;
      if (door.rightLeaf) {
        door.rightLeaf.position.z = base + slide;
      }
    } else if (door.kind === 'swing_z') {
      const sign = door.swingSign ?? 1;
      const ang = easedSwing * 1.46 * sign;
      door.leftLeaf.rotation.y = -ang;
      if (door.rightLeaf) {
        door.rightLeaf.rotation.y = ang;
      }
    } else if (door.kind === 'swing_x') {
      const sign = door.swingSign ?? 1;
      const ang = easedSwing * 1.46 * sign;
      door.leftLeaf.rotation.y = ang;
      if (door.rightLeaf) {
        door.rightLeaf.rotation.y = -ang;
      }
    }
  }
}

/**
 * Builds the realistic architectural clinic, sky dome, distant horizon,
 * paved avenue, fountain courtyard, rear solar utility zone, and natural multi-species trees.
 */
function applyFoliageWindShader(
  mat: THREE.Material,
  timeUniform: { value: number },
  amp: number,
  opts?: { heightBase?: number; heightScale?: number; localGrassHeight?: number; tag?: string }
) {
  const heightBase = opts?.heightBase ?? 0.85;
  const heightScale = opts?.heightScale ?? 0.42;
  const localGrassH = opts?.localGrassHeight ?? 0;
  const cacheTag = opts?.tag ?? (localGrassH > 0 ? 'grass' : 'tree');

  mat.customProgramCacheKey = () => `foliage-wind-v1-${cacheTag}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeUniform;
    shader.uniforms.uWindAmp = { value: amp };
    shader.uniforms.uWindBase = { value: heightBase };
    shader.uniforms.uWindHScale = { value: heightScale };
    shader.uniforms.uLocalGrassH = { value: localGrassH };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindAmp;
        uniform float uWindBase;
        uniform float uWindHScale;
        uniform float uLocalGrassH;`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 windWorldPos = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          windWorldPos = instanceMatrix * windWorldPos;
        #endif
        windWorldPos = modelMatrix * windWorldPos;
        float windH = uLocalGrassH > 0.0
          ? clamp(transformed.y / uLocalGrassH, 0.0, 1.0)
          : clamp((windWorldPos.y - uWindBase) * uWindHScale, 0.0, 1.25);
        float gustPhase = uWindTime * 1.25 + windWorldPos.x * 0.31 + windWorldPos.z * 0.23;
        float leafFlutter = sin(uWindTime * 2.85 + windWorldPos.x * 1.85 + windWorldPos.z * 1.65) * 0.34;
        float sway = (sin(gustPhase) + 0.42 * sin(gustPhase * 1.67 + 1.1) + leafFlutter) * uWindAmp * windH;
        windWorldPos.x += sway;
        windWorldPos.z += sway * 0.56;
        vec4 mvPosition = viewMatrix * windWorldPos;
        gl_Position = projectionMatrix * mvPosition;`
      );
  };
}

export function buildClinicWorld3D(
  rooms: ClinicRoom[],
  textures: TextureBundle,
  removedTreeIds: string[] = []
): ClinicWorldHandle {
  const root = new THREE.Group();
  const distantDetailsGroup = new THREE.Group();
  const microDetailsGroup = new THREE.Group();
  root.add(distantDetailsGroup, microDetailsGroup);
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // 0. Atmospheric Sudanese Day / Khartoum Night Sky Dome with procedural twinkling stars
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x4e8ed4) },
    uHorizonColor: { value: new THREE.Color(0xe9d3b4) },
    uNightFactor: { value: 0 },
    uTime: { value: 0 },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform float uNightFactor;
        uniform float uTime;
        varying vec3 vWorldPos;
        varying vec3 vLocalDir;

        float starHash(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yzx + 19.19);
          return fract((p.x + p.y) * p.z);
        }

        float skyHash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float skyNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(skyHash2(i), skyHash2(i + vec2(1.0, 0.0)), f.x),
            mix(skyHash2(i + vec2(0.0, 1.0)), skyHash2(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          float h = clamp((vWorldPos.y + 4.0) / 55.0, 0.0, 1.0);
          float hCurve = h * (1.38 - 0.38 * h);
          vec3 col = mix(uHorizonColor, uTopColor, hCurve);

          // Lightweight daytime high-altitude cloud wisps (single-octave fast blend)
          float dayMask = 1.0 - smoothstep(0.0, 0.55, uNightFactor);
          if (dayMask > 0.01 && vLocalDir.y > 0.03) {
            vec2 cloudUv = vLocalDir.xz / (vLocalDir.y + 0.18) * 1.15 + vec2(uTime * 0.0045, uTime * 0.0018);
            float cNoise = skyNoise2(cloudUv) * 0.68 + skyNoise2(cloudUv * 2.1 + vec2(7.3, 4.1)) * 0.32;
            float cloudBand = smoothstep(0.50, 0.78, cNoise) * smoothstep(0.04, 0.28, vLocalDir.y) * (1.0 - smoothstep(0.55, 0.92, vLocalDir.y));
            vec3 cloudCol = vec3(0.97, 0.97, 0.96);
            col = mix(col, cloudCol, cloudBand * 0.36 * dayMask);
          }

          if (uNightFactor > 0.02 && vLocalDir.y > 0.04) {
            vec3 grid = floor(vLocalDir * 135.0);
            float rnd = starHash(grid);
            if (rnd > 0.986) {
              vec3 cellCenter = normalize(grid + 0.5);
              float d = length(vLocalDir - cellCenter) * 135.0;
              float twinkle = 0.65 + 0.35 * sin(uTime * (1.8 + rnd * 4.0) + rnd * 40.0);
              float starMask = smoothstep(0.32, 0.04, d) * smoothstep(0.04, 0.25, vLocalDir.y);
              col += vec3(0.88, 0.93, 1.0) * starMask * twinkle * uNightFactor * 1.15;
            }
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(140, 16, 10)), skyMat);
  skyDome.position.set(14, 0, 12);
  root.add(skyDome);

  // Calibrated Natural Daylight PBR Materials (analytical biome variation — zero per-pixel hash loops)
  const grassMat = trackMat(makeMat({ map: textures.grass, roughness: 0.96, metalness: 0.0 }));
  grassMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vGrassWorldXZ;'
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvGrassWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vGrassWorldXZ;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 gp = vGrassWorldXZ;
        float w1 = sin(gp.x * 0.16 + sin(gp.y * 0.11) * 1.3) * cos(gp.y * 0.15 - gp.x * 0.07);
        float w2 = sin(gp.x * 0.43 - gp.y * 0.37 + 1.4) * cos(gp.x * 0.29 + gp.y * 0.41);
        float mixFactor = clamp(0.5 + w1 * 0.31 + w2 * 0.19, 0.0, 1.0);
        float bareEarth = smoothstep(0.76, 0.94, 0.5 + w2 * 0.34 + w1 * 0.18);
        vec3 lushTone = vec3(0.76, 0.96, 0.68);
        vec3 dryStraw = vec3(1.06, 1.01, 0.78);
        vec3 deepShade = vec3(0.68, 0.82, 0.62);
        vec3 soilColor = vec3(0.45, 0.38, 0.26);
        vec3 tint = mix(deepShade, lushTone, smoothstep(0.22, 0.58, mixFactor));
        tint = mix(tint, dryStraw, smoothstep(0.58, 0.90, mixFactor) * 0.58);
        diffuseColor.rgb *= tint;
        diffuseColor.rgb = mix(diffuseColor.rgb, soilColor, bareEarth * 0.68);`
      );
  };
  const paverMat = trackMat(
    makeMat({
      map: textures.courtyardPaver,
      bumpMap: textures.paverBump,
      bumpScale: 0.018,
      roughness: 0.74,
      metalness: 0.02,
    })
  );
  const stuccoWhiteMat = trackMat(
    makeMat({
      map: textures.plasterAlbedo,
      bumpMap: textures.stuccoBump,
      roughnessMap: textures.plasterRough,
      bumpScale: 0.056,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.2,
    })
  );
  // Zero-cost world-space natural plaster variation & subtle vertical contact shading (breaks flat cartoon look!)
  stuccoWhiteMat.customProgramCacheKey = () => 'clinic_plaster_patina_v1';
  stuccoWhiteMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlasterWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvPlasterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPlasterWorldPos;
        float plHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float plNoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(plHash(i), plHash(i + vec2(1.0, 0.0)), f.x),
                     mix(plHash(i + vec2(0.0, 1.0)), plHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wpWall = vec2(vPlasterWorldPos.x + vPlasterWorldPos.z, vPlasterWorldPos.y);
        float pMacro = plNoise(wpWall * 0.36);
        float pMid = plNoise(wpWall * 1.15 + vec2(4.2, 8.7));
        float pStreak = plNoise(vec2((vPlasterWorldPos.x + vPlasterWorldPos.z) * 1.85, vPlasterWorldPos.y * 0.32));
        float shadeVar = 0.945 + 0.09 * (pMacro * 0.55 + pMid * 0.30 + pStreak * 0.15);
        // Very soft warm/cool shift across rooms so no two walls feel copy-pasted
        float warmShift = (pMacro - 0.5) * 0.032;
        diffuseColor.rgb *= vec3(shadeVar + warmShift, shadeVar, shadeVar - warmShift * 0.8);
        // Subtle dado-rail lower shading & upper cornice grounding
        float h = vPlasterWorldPos.y;
        float botAo = smoothstep(0.92, 1.38, h);
        float topAo = smoothstep(3.05, 2.52, h);
        diffuseColor.rgb *= mix(0.90, 1.0, botAo) * mix(0.94, 1.0, topAo);`
      );
  };
  const darkMullionMat = trackMat(
    makeMat({
      color: 0x26303e,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.003,
      roughness: 0.34,
      metalness: 0.74,
      envMapIntensity: 0.7,
    })
  );
  const aluminumTrimMat = trackMat(
    makeMat({
      color: 0xbac3cf,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.004,
      roughness: 0.34,
      metalness: 0.72,
      envMapIntensity: 0.75,
    })
  );
  const wainscotBlueMat = trackMat(
    makeMat({
      map: textures.wainscotAlbedo,
      bumpMap: textures.wainscotBump,
      bumpScale: 0.028,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.24,
    })
  );
  wainscotBlueMat.customProgramCacheKey = () => 'clinic_wainscot_patina_v1';
  wainscotBlueMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWainWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvWainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWainWorldPos;
        float wnHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wnNoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wnHash(i), wnHash(i + vec2(1.0, 0.0)), f.x),
                     mix(wnHash(i + vec2(0.0, 1.0)), wnHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wN = wnNoise(vec2(vWainWorldPos.x + vWainWorldPos.z, vWainWorldPos.y) * 0.65);
        float baseAo = smoothstep(0.08, 0.36, vWainWorldPos.y);
        diffuseColor.rgb *= (0.94 + 0.10 * wN) * mix(0.86, 1.0, baseAo);`
      );
  };
  const epdmGasketMat = trackMat(
    makeMat({ color: 0x18202c, roughness: 0.88, metalness: 0.05 })
  );
  const woodSlatMat = trackMat(
    makeMat({
      map: textures.wood,
      bumpMap: textures.woodBump,
      bumpScale: 0.012,
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ec5e0,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.36,
      envMapIntensity: 1.05,
    })
  );
  const etchedGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2eef7,
      roughness: 0.28,
      metalness: 0.04,
      transparent: true,
      opacity: 0.54,
      envMapIntensity: 0.75,
    })
  );
  const warmLedMat = trackMat(
    makeMat({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.28,
    })
  );
  const entranceSconceMat = trackMat(
    makeMat({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.25,
      roughness: 0.28,
    })
  );
  const pillarLanternMat = trackMat(
    makeMat({
      color: 0xe2e8f0,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.12,
      roughness: 0.32,
    })
  );
  const villaWinMat = trackMat(
    makeMat({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.2, roughness: 0.25 })
  );
  const contactAoMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  const aoPlaneGeom = trackGeom(new THREE.PlaneGeometry(1, 1));

  const _tMat4 = new THREE.Matrix4();
  const _tQuat = new THREE.Quaternion();
  const _tPos = new THREE.Vector3();
  const _tScale = new THREE.Vector3();
  const _tEuler = new THREE.Euler();
  const _tCol = new THREE.Color();

  // Complete Sudanese Khartoum Exterior Neighborhood (replaces former green lawn, cottage & timber fence)
  const sudaneseExterior = buildSudaneseExterior3D({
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
    villaWinMat,
    facadeSignMat: entranceSconceMat,
    anisotropy: textures.asphalt.anisotropy || 8,
  });

  const doors: ClinicDoorHandle[] = [
    {
      id: 'courtyard_gate',
      kind: 'swing_z',
      centerX: 27.0,
      centerZ: 15.0,
      triggerRadius: 2.2,
      alwaysOpen: true,
      openAmount: 1,
      leftLeaf: sudaneseExterior.gateLeftPivot,
      rightLeaf: sudaneseExterior.gateRightPivot,
    },
  ];


  // 4. Elevated Architectural Clinic Foundation Podium & Realistic Medical Floors (x: 2..22, z: 2..22)
  const plinth = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(20.66, 0.24, 20.66)),
    trackMat(makeMat({ color: 0x7b7265, roughness: 0.92 }))
  );
  plinth.position.set(12.0, 0.08, 12.0); // extends from y=-0.04 up to y=0.20
  plinth.receiveShadow = true;
  root.add(plinth);

  const plinthCoping = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(20.44, 0.14, 20.44)),
    trackMat(makeMat({ color: 0x958b7b, roughness: 0.9 }))
  );
  plinthCoping.position.set(12.0, 0.23, 12.0); // extends up to y=0.30 seamlessly under clinic slab
  plinthCoping.receiveShadow = true;
  root.add(plinthCoping);

  // Subtle street-dust splash band hugging the south clinic exterior base along the unpaved road
  const southWallDustMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a7459,
      transparent: true,
      opacity: 0.58,
      roughness: 0.98,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const southWallDustBand = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(20.2, 0.42)),
    southWallDustMat
  );
  southWallDustBand.position.set(12.0, 0.5, 22.129);
  southWallDustBand.receiveShadow = true;
  root.add(southWallDustBand);

  const clinicBuildingGroup = new THREE.Group();
  clinicBuildingGroup.position.y = CLINIC_FLOOR_ELEV;
  root.add(clinicBuildingGroup);

  const slab = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(20.28, 0.08, 20.28)),
    trackMat(makeMat({ color: 0xa89f90, roughness: 0.88 }))
  );
  slab.position.set(12.0, -0.005, 12.0); // top at y=0.035, cleanly beneath tiled floorMesh (0.035..0.085)
  slab.receiveShadow = true;
  clinicBuildingGroup.add(slab);

  const applyMedicalFloorShader = (
    mat: THREE.MeshStandardMaterial,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    inlayHex: number,
    inlayStrength: number,
    showMedallion: boolean
  ) => {
    mat.customProgramCacheKey = () => 'medical_floor_inlay_v1';
    mat.onBeforeCompile = (shader) => {
      const inlayCol = new THREE.Color(inlayHex);
      shader.uniforms.uRoomBounds = { value: new THREE.Vector4(minX, maxX, minZ, maxZ) };
      shader.uniforms.uInlayTint = { value: inlayCol };
      shader.uniforms.uInlayStrength = { value: inlayStrength };
      shader.uniforms.uShowMedallion = { value: showMedallion ? 1.0 : 0.0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFloorWorldXZ;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvFloorWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vFloorWorldXZ;
          uniform vec4 uRoomBounds;
          uniform vec3 uInlayTint;
          uniform float uInlayStrength;
          uniform float uShowMedallion;
          float mfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float mfNoise(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mfHash(i), mfHash(i + vec2(1.0, 0.0)), f.x),
                       mix(mfHash(i + vec2(0.0, 1.0)), mfHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float mBroad = mfNoise(vFloorWorldXZ * 0.24);
          float mSubtle = mfNoise(vFloorWorldXZ * 0.72 + vec2(7.1, 3.4));
          diffuseColor.rgb *= (0.975 + 0.04 * (mBroad * 0.65 + mSubtle * 0.35));
          float dWall = min(
            min(vFloorWorldXZ.x - uRoomBounds.x, uRoomBounds.y - vFloorWorldXZ.x),
            min(vFloorWorldXZ.y - uRoomBounds.z, uRoomBounds.w - vFloorWorldXZ.y)
          );
          float wallAo = smoothstep(0.0, 0.36, dWall);
          diffuseColor.rgb *= mix(0.89, 1.0, wallAo);

          // Zero-cost architectural tile inlays (border band + subtle geometric center medallion)
          if (uShowMedallion > 0.5) {
            vec2 rSize = uRoomBounds.yw - uRoomBounds.xz;
            vec2 rCenter = 0.5 * (uRoomBounds.xz + uRoomBounds.yw);
            float minSpan = min(rSize.x, rSize.y);
            // Crisp slim border strip inset cleanly from walls (follows tile aesthetic)
            float bOuter = 1.0 - smoothstep(0.015, 0.045, abs(dWall - 0.66));
            float bInner = 1.0 - smoothstep(0.012, 0.036, abs(dWall - 0.84));
            float borderMask = max(bOuter * 0.78, bInner * 0.42);
            // Centered simple geometric tile medallion (rotated diamond + inner square)
            float medMask = 0.0;
            if (minSpan >= 3.6) {
              vec2 d = abs(vFloorWorldXZ - rCenter);
              float manhattan = d.x + d.y;
              float cheb = max(d.x, d.y);
              float medR = clamp(minSpan * 0.19, 0.62, 1.15);
              // Outer subtle diamond ring
              float diamRing = 1.0 - smoothstep(0.02, 0.055, abs(manhattan - medR));
              // Inner delicate tile square frame
              float sqRing = 1.0 - smoothstep(0.016, 0.046, abs(cheb - medR * 0.54));
              // Small crisp center diamond accent
              float coreDiam = 1.0 - smoothstep(medR * 0.22, medR * 0.25, manhattan);
              // Subtle 4-way crosshair tile accent connecting frame to diamond
              float cross = (1.0 - smoothstep(0.025, 0.05, min(d.x, d.y))) *
                            smoothstep(medR * 0.28, medR * 0.34, cheb) *
                            (1.0 - smoothstep(medR * 0.50, medR * 0.56, cheb));
              medMask = max(max(diamRing * 0.85, sqRing * 0.58), max(coreDiam * 0.62, cross * 0.4));
            }
            float inlayAmt = clamp(max(borderMask, medMask) * uInlayStrength, 0.0, 0.52);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uInlayTint, inlayAmt);
          }`
        );
    };
  };

  const cloneTileTex = (src: THREE.CanvasTexture, rx: number, ry: number) => {
    const t = src.clone();
    t.needsUpdate = true;
    t.repeat.set(rx, ry);
    disposables.push(t);
    return t;
  };

  const lockedRoomCovers: THREE.Mesh[] = [];
  for (const room of rooms) {
    const w = room.maxX - room.minX + 1;
    const d = room.maxY - room.minY + 1;
    const cx = room.minX + w / 2;
    const cz = room.minY + d / 2;
    const repX = w * 0.5;
    const repY = d * 0.5;

    const roughTex = cloneTileTex(textures.tileBlueRough, repX, repY);
    const normalTex = cloneTileTex(textures.tileNormal, repX, repY);

    let mat: THREE.MeshStandardMaterial;
    if (!room.unlocked) {
      const lockedTex = cloneTileTex(textures.tileBlue, repX, repY);
      mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x7f8e9e,
          map: lockedTex,
          roughnessMap: roughTex,
          normalMap: normalTex,
          normalScale: new THREE.Vector2(0.75, 0.75),
          roughness: 0.96,
          metalness: 0.01,
          envMapIntensity: 0.18,
        })
      );
      applyMedicalFloorShader(mat, room.minX, room.maxX + 1, room.minY, room.maxY + 1, 0x8ea0b2, 0.0, false);
    } else if (room.floorTheme === 'gym_royal') {
      const gymTex = cloneTileTex(textures.gymRoyal, repX, repY);
      mat = trackMat(
        new THREE.MeshStandardMaterial({
          map: gymTex,
          roughnessMap: roughTex,
          normalMap: normalTex,
          normalScale: new THREE.Vector2(1.05, 1.05),
          roughness: 0.97,
          metalness: 0.0,
          envMapIntensity: 0.11,
        })
      );
      applyMedicalFloorShader(mat, room.minX, room.maxX + 1, room.minY, room.maxY + 1, 0x6f879d, 0.42, true);
    } else if (room.floorTheme === 'tile_mint') {
      const mintTex = cloneTileTex(textures.tileMint, repX, repY);
      mat = trackMat(
        new THREE.MeshStandardMaterial({
          map: mintTex,
          roughnessMap: roughTex,
          normalMap: normalTex,
          normalScale: new THREE.Vector2(1.05, 1.05),
          roughness: 0.97,
          metalness: 0.0,
          envMapIntensity: 0.11,
        })
      );
      applyMedicalFloorShader(mat, room.minX, room.maxX + 1, room.minY, room.maxY + 1, 0x6d8e83, 0.42, true);
    } else {
      const blueTex = cloneTileTex(textures.tileBlue, repX, repY);
      mat = trackMat(
        new THREE.MeshStandardMaterial({
          map: blueTex,
          roughnessMap: roughTex,
          normalMap: normalTex,
          normalScale: new THREE.Vector2(1.08, 1.08),
          roughness: 0.98,
          metalness: 0.0,
          envMapIntensity: 0.1,
        })
      );
      applyMedicalFloorShader(mat, room.minX, room.maxX + 1, room.minY, room.maxY + 1, 0x7b8ea0, 0.36, true);
    }

    const floorMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, 0.05, d)), mat);
    floorMesh.position.set(cx, 0.06, cz);
    floorMesh.receiveShadow = true;
    clinicBuildingGroup.add(floorMesh);

    if (!room.unlocked) {
      const cover = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(w - 0.14, 0.08, d - 0.14)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            transparent: true,
            opacity: 0.62,
            roughness: 0.3,
          })
        )
      );
      cover.position.set(cx, 1.74, cz);
      cover.userData.roomId = room.id;
      lockedRoomCovers.push(cover);
      clinicBuildingGroup.add(cover);
    }
  }

  // Smart Architectural Room Side Wall Sconces (mounted cleanly on walls + baked zero-shader wall-wash & floor-spill halos)
  const roomLightMats = new Map<string, THREE.MeshStandardMaterial>();
  const roomWashMats = new Map<string, THREE.MeshBasicMaterial>();
  const roomPoolMats = new Map<string, THREE.MeshBasicMaterial>();
  const roomSconceAnchors = new Map<string, { x: number; y: number; z: number }>();
  const sconceUnitPlane = trackGeom(new THREE.PlaneGeometry(1, 1));

  for (const room of rooms) {
    const rMat = trackMat(
      makeMat({
        color: 0xf8fafc,
        emissive: 0xffedd5,
        emissiveIntensity: 0.08,
        roughness: 0.25,
      })
    );
    roomLightMats.set(room.id, rMat);

    const wMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.sconceWash,
        color: 0xffd79e,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    roomWashMats.set(room.id, wMat);

    const pMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.sconcePool,
        color: 0xffd79e,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    roomPoolMats.set(room.id, pMat);

    const cx = (room.minX + room.maxX + 1) / 2;
    const cz = (room.minY + room.maxY + 1) / 2;

    // 1) North / Horizontal Partition Wall Sconce
    const wallBar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.6, 0.08, 0.11)), rMat);
    const barHousing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(2.74, 0.11, 0.14)), darkMullionMat);
    const northWash = new THREE.Mesh(sconceUnitPlane, wMat);
    const northFloorPool = new THREE.Mesh(sconceUnitPlane, pMat);
    northFloorPool.rotation.x = -Math.PI / 2;

    if (room.minY === 2) {
      wallBar.position.set(cx, 2.74, 2.18);
      barHousing.position.set(cx, 2.8, 2.17);
      northWash.position.set(cx, 1.62, 2.165);
      northWash.scale.set(3.8, 2.25, 1);
      northFloorPool.position.set(cx, 0.092, 3.25);
      northFloorPool.scale.set(4.4, 2.5, 1);
    } else {
      wallBar.position.set(cx, 1.74, room.minY + 0.135);
      barHousing.position.set(cx, 1.8, room.minY + 0.125);
      northWash.position.set(cx, 0.94, room.minY + 0.115);
      northWash.scale.set(3.4, 1.56, 1);
      northFloorPool.position.set(cx, 0.092, room.minY + 1.15);
      northFloorPool.scale.set(4.1, 2.35, 1);
    }
    clinicBuildingGroup.add(barHousing, wallBar, northWash, northFloorPool);

    // 2) West / Vertical Divider Wall Sconce
    const sideWash = new THREE.Mesh(sconceUnitPlane, wMat);
    sideWash.rotation.y = Math.PI / 2;
    const sideFloorPool = new THREE.Mesh(sconceUnitPlane, pMat);
    sideFloorPool.rotation.x = -Math.PI / 2;

    if (room.minX === 2) {
      const sideBar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.11, 0.08, 2.6)), rMat);
      sideBar.position.set(2.18, 2.74, cz);
      const sideHousing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.11, 2.74)), darkMullionMat);
      sideHousing.position.set(2.17, 2.8, cz);
      sideWash.position.set(2.165, 1.62, cz);
      sideWash.scale.set(3.8, 2.25, 1);
      sideFloorPool.position.set(3.25, 0.092, cz);
      sideFloorPool.scale.set(2.5, 4.4, 1);
      clinicBuildingGroup.add(sideHousing, sideBar, sideWash, sideFloorPool);
    } else {
      const divBar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.11, 0.08, 2.4)), rMat);
      divBar.position.set(12.135, 1.74, cz);
      const divHousing = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.11, 2.54)), darkMullionMat);
      divHousing.position.set(12.125, 1.8, cz);
      sideWash.position.set(12.115, 0.94, cz);
      sideWash.scale.set(3.2, 1.54, 1);
      sideFloorPool.position.set(13.15, 0.092, cz);
      sideFloorPool.scale.set(2.35, 4.1, 1);
      clinicBuildingGroup.add(divHousing, divBar, sideWash, sideFloorPool);
    }

    // 3) Smart primary wall-sconce anchor (places dynamic PointLight directly at the side wall sconce in world space)
    if (room.minX === 2) {
      roomSconceAnchors.set(room.id, { x: 2.95, y: 2.25 + CLINIC_FLOOR_ELEV, z: cz });
    } else if (room.minY === 2) {
      roomSconceAnchors.set(room.id, { x: cx, y: 2.25 + CLINIC_FLOOR_ELEV, z: 2.95 });
    } else {
      roomSconceAnchors.set(room.id, { x: 12.95, y: 1.82 + CLINIC_FLOOR_ELEV, z: cz });
    }
  }

  // 5. Deeper Architectural Clinic Building (3.50m thick outer walls, 2.95m facade, 1.88m interior partitions with dado/skirting/pilasters)
  const addWallSpan = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    height: number,
    thickness = 0.24,
    hasWindow = false
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const isAlongX = Math.abs(dx) >= Math.abs(dz);
    const sx = isAlongX ? len : thickness;
    const sz = isAlongX ? thickness : len;
    const trimAddX = isAlongX ? 0 : 0.045;
    const trimAddZ = isAlongX ? 0.045 : 0;

    if (hasWindow && height >= 0.85) {
      const kneeH = height < 1.2 ? 0.44 : 0.58;
      const knee = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(sx, kneeH, sz)), stuccoWhiteMat);
      knee.position.set(cx, 0.07 + kneeH / 2, cz);
      knee.castShadow = true;
      knee.receiveShadow = true;
      clinicBuildingGroup.add(knee);

      // Floor baseboard skirting + protruding window sill reveal + EPDM gasket + transom
      const skirt = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(sx + trimAddX * 0.72, 0.105, sz + trimAddZ * 0.72)),
        darkMullionMat
      );
      skirt.position.set(cx, 0.12, cz);
      clinicBuildingGroup.add(skirt);

      const sillReveal = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(sx + trimAddX * 0.9, 0.025, sz + trimAddZ * 0.9)),
        epdmGasketMat
      );
      sillReveal.position.set(cx, 0.07 + kneeH - 0.005, cz);
      clinicBuildingGroup.add(sillReveal);

      const sill = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(sx + trimAddX * 1.48, 0.068, sz + trimAddZ * 1.48)),
        aluminumTrimMat
      );
      sill.position.set(cx, 0.07 + kneeH + 0.022, cz);
      clinicBuildingGroup.add(sill);

      const glassH = height - kneeH - 0.12;
      const gsX = isAlongX ? len - 0.16 : 0.045;
      const gsZ = isAlongX ? 0.045 : len - 0.16;
      const pane = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(gsX, glassH, gsZ)), glassMat);
      pane.position.set(cx, 0.07 + kneeH + 0.04 + glassH / 2, cz);
      clinicBuildingGroup.add(pane);

      // Horizontal architectural transom bar on tall curtain glass bays
      if (height >= 2.0) {
        const transom = new THREE.Mesh(
          trackGeom(new THREE.BoxGeometry(isAlongX ? len - 0.08 : thickness * 0.88, 0.06, isAlongX ? thickness * 0.88 : len - 0.08)),
          darkMullionMat
        );
        transom.position.set(cx, 0.07 + height - 0.62, cz);
        clinicBuildingGroup.add(transom);
      }

      // Vertical architectural window mullions dividing curtain glass into realistic bays
      const mullCount = Math.floor(len / 2.2);
      if (mullCount >= 1) {
        const mullW = isAlongX ? 0.085 : thickness * 0.92;
        const mullD = isAlongX ? thickness * 0.92 : 0.085;
        const mullGeom = trackGeom(new THREE.BoxGeometry(mullW, glassH + 0.04, mullD));
        for (let mi = 1; mi <= mullCount; mi++) {
          const t = mi / (mullCount + 1);
          const m = new THREE.Mesh(mullGeom, darkMullionMat);
          m.position.set(x1 + dx * t, 0.07 + kneeH + 0.03 + glassH / 2, z1 + dz * t);
          clinicBuildingGroup.add(m);
        }
      }

      const topFrame = new THREE.Mesh(
        trackGeom(new THREE.BoxGeometry(sx + trimAddX * 0.92, 0.11, sz + trimAddZ * 0.92)),
        darkMullionMat
      );
      topFrame.position.set(cx, 0.07 + height - 0.05, cz);
      topFrame.castShadow = true;
      clinicBuildingGroup.add(topFrame);
      return;
    }

    const baseH = Math.min(height * 0.28, 0.44);
    // Recessed dark floor baseboard / skirting trim + shadow-gap reveal
    const skirt = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(sx + trimAddX * 0.78, 0.11, sz + trimAddZ * 0.78)),
      darkMullionMat
    );
    skirt.position.set(cx, 0.125, cz);
    clinicBuildingGroup.add(skirt);

    const wain = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(sx, baseH, sz)), wainscotBlueMat);
    wain.position.set(cx, 0.07 + baseH / 2, cz);
    wain.castShadow = true;
    wain.receiveShadow = true;
    clinicBuildingGroup.add(wain);

    // Shadow-gap trim + protruding architectural dado / chair-rail molding between wainscot & plaster
    const dadoShadow = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(sx + trimAddX * 0.55, 0.022, sz + trimAddZ * 0.55)),
      epdmGasketMat
    );
    dadoShadow.position.set(cx, 0.07 + baseH - 0.015, cz);
    const dado = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(sx + trimAddX, 0.055, sz + trimAddZ)),
      aluminumTrimMat
    );
    dado.position.set(cx, 0.07 + baseH + 0.008, cz);
    clinicBuildingGroup.add(dadoShadow, dado);

    const upperH = Math.max(0.06, height - baseH);
    const upper = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(sx, upperH, sz)), stuccoWhiteMat);
    upper.position.set(cx, 0.07 + baseH + upperH / 2, cz);
    upper.castShadow = true;
    upper.receiveShadow = true;
    clinicBuildingGroup.add(upper);

    const capReveal = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(sx + trimAddX * 0.65, 0.02, sz + trimAddZ * 0.65)),
      epdmGasketMat
    );
    capReveal.position.set(cx, 0.07 + height - 0.005, cz);
    const cap = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(sx + trimAddX * 1.25, 0.075, sz + trimAddZ * 1.25)),
      aluminumTrimMat
    );
    cap.position.set(cx, 0.07 + height + 0.037, cz);
    clinicBuildingGroup.add(capReveal, cap);
  };

  // Back perimeter walls (deep 0.30m thickness, tall 3.50m, x: 2..22, z: 2..22)
  addWallSpan(2, 2, 22, 2, 3.5, 0.3);
  addWallSpan(2, 2, 2, 22, 3.5, 0.3);

  // Architectural corner & junction pilasters adding crisp 3D structural depth
  const addPilaster = (px: number, pz: number, w: number, h: number) => {
    const col = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, h, w)), stuccoWhiteMat);
    col.position.set(px, 0.07 + h / 2, pz);
    col.castShadow = true;
    col.receiveShadow = true;
    const base = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w + 0.05, 0.44, w + 0.05)), wainscotBlueMat);
    base.position.set(px, 0.29, pz);
    const cap = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w + 0.07, 0.08, w + 0.07)), darkMullionMat);
    cap.position.set(px, 0.07 + h + 0.04, pz);
    clinicBuildingGroup.add(col, base, cap);
  };
  addPilaster(2, 2, 0.38, 3.52);
  addPilaster(22, 2, 0.34, 2.98);
  addPilaster(2, 22, 0.34, 1.15);
  addPilaster(22, 22, 0.34, 2.98);

  // Recessed architectural LED cove + crisp cyan cornice trim along top of back walls
  const ledStripBack = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(19.2, 0.055, 0.09)), warmLedMat);
  ledStripBack.position.set(12.0, 3.38, 2.2);
  const ledStripLeft = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.09, 0.055, 19.2)), warmLedMat);
  ledStripLeft.position.set(2.2, 3.38, 12.0);
  const clinicCyanCoveMat = trackMat(
    makeMat({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.72, roughness: 0.25 })
  );
  const partCoveN = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(19.4, 0.045, 0.22)), clinicCyanCoveMat);
  partCoveN.position.set(12.0, 1.98, 10.0);
  const partCoveE = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.22, 0.045, 19.4)), clinicCyanCoveMat);
  partCoveE.position.set(12.0, 1.98, 12.0);
  clinicBuildingGroup.add(ledStripBack, ledStripLeft, partCoveN, partCoveE);

  // Cutaway front-left wall (z=22, glazed knee wall H=1.12 so interior stays clearly visible)
  addWallSpan(2, 22, 7.2, 22, 1.12, 0.24, true);
  addWallSpan(7.2, 22, 12.4, 22, 1.12, 0.24);
  addWallSpan(12.4, 22, 22, 22, 1.12, 0.24, true);

  // Tall Front Storefront Curtain Wall (x = 22, H=2.95m, entrance opening z = 14..16)
  addWallSpan(22, 2, 22, 14, 2.95, 0.24, true);
  addWallSpan(22, 16, 22, 22, 2.95, 0.24, true);

  // Architectural timber louver accent columns flanking main clinic entrance (x=22, z=13.1..16.9)
  for (let lz = 13.15; lz <= 13.65; lz += 0.18) {
    const slat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 3.12, 0.06)), woodSlatMat);
    slat.position.set(22.16, 1.63, lz);
    clinicBuildingGroup.add(slat);
  }
  for (let lz = 16.35; lz <= 16.85; lz += 0.18) {
    const slat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 3.12, 0.06)), woodSlatMat);
    slat.position.set(22.16, 1.63, lz);
    clinicBuildingGroup.add(slat);
  }

  // Interior Partition Walls (H = 1.88m, thickness = 0.20m — deeper architectural partitions!)
  addWallSpan(2, 10, 6, 10, 1.88, 0.2);
  addWallSpan(7, 10, 16, 10, 1.88, 0.2);
  addWallSpan(17, 10, 22, 10, 1.88, 0.2);

  addWallSpan(12, 2, 12, 5, 1.88, 0.2);
  addWallSpan(12, 6, 12, 14, 1.88, 0.2);
  addWallSpan(12, 15, 12, 22, 1.88, 0.2);

  // Interior wall T-junction pilasters
  addPilaster(12, 10, 0.26, 1.9);
  addPilaster(2, 10, 0.34, 1.9);
  addPilaster(12, 2, 0.34, 1.9);
  addPilaster(22, 10, 0.28, 1.9);
  addPilaster(12, 22, 0.28, 1.15);

  // Clean Reception Brand Emblem + "Powered by طاهر محمد" directly on the middle plaster wall (no wood slats or sign frame)
  const wallLogoMat = applyCrispSignageShader(
    trackMat(
      makeMat({
        map: textures.therasonWall,
        emissiveMap: textures.therasonWall,
        emissive: 0xffffff,
        emissiveIntensity: 0.34,
        transparent: true,
        alphaTest: 0.02,
        depthWrite: false,
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    ),
    -1.25
  );
  const wallLogo = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(2.64, 0.74)),
    wallLogoMat
  );
  wallLogo.castShadow = false;
  wallLogo.receiveShadow = false;
  wallLogo.rotation.y = Math.PI / 2;
  wallLogo.position.set(12.114, 1.36, 18.6);
  clinicBuildingGroup.add(wallLogo);

  const wallCert = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.04, 0.48, 0.62)),
    trackMat(makeMat({ map: textures.certificateFrame, roughness: 0.38 }))
  );
  wallCert.position.set(12.125, 1.38, 12.0);
  clinicBuildingGroup.add(wallCert);

  // Carved/engraved bas-relief wall inscription directly into the clinic plaster ("POWERED BY | طــاهـر محمد")
  const wallPoweredText = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(5.6, 1.05)),
    applyCrispSignageShader(
      trackMat(
        makeMat({
          map: textures.poweredByWall,
          bumpMap: textures.poweredByWallBump,
          bumpScale: 0.055,
          transparent: true,
          depthWrite: false,
          roughness: 0.94,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      ),
      -1.0
    )
  );
  wallPoweredText.rotation.y = Math.PI / 2;
  wallPoweredText.position.set(2.156, 2.02, 15.8);
  wallPoweredText.receiveShadow = true;
  clinicBuildingGroup.add(wallPoweredText);

  // Normal Single-Leaf Interior Doors (standard ~0.92m single door opening, matching raised 1.88m partitions)
  const addAnimatedSingleDoor = (
    id: string,
    cx: number,
    cz: number,
    axis: 'z' | 'x',
    requiredRoomId?: string
  ) => {
    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(
        trackGeom(
          new THREE.BoxGeometry(axis === 'z' ? 0.24 : 0.08, 1.88, axis === 'z' ? 0.08 : 0.24)
        ),
        darkMullionMat
      );
      jamb.position.set(
        axis === 'z' ? cx : cx + side * 0.48,
        1.01,
        axis === 'z' ? cz + side * 0.48 : cz
      );
      clinicBuildingGroup.add(jamb);
    }

    const piv = new THREE.Group();
    piv.position.set(axis === 'z' ? cx : cx - 0.45, 0.08, axis === 'z' ? cz - 0.45 : cz);
    const len = 0.88;
    const body = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(axis === 'z' ? 0.055 : len, 1.78, axis === 'z' ? len : 0.055)),
      woodSlatMat
    );
    body.position.set(axis === 'z' ? 0 : len / 2, 0.89, axis === 'z' ? len / 2 : 0);
    body.castShadow = false;

    // Brushed stainless steel kickplate along bottom edge
    const kickPlate = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(axis === 'z' ? 0.062 : len - 0.04, 0.2, axis === 'z' ? len - 0.04 : 0.062)),
      aluminumTrimMat
    );
    kickPlate.position.set(axis === 'z' ? 0 : len / 2, 0.11, axis === 'z' ? len / 2 : 0);

    // EPDM gasket frame + safety vision glass panel
    const visionBezel = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(axis === 'z' ? 0.068 : 0.31, 0.6, axis === 'z' ? 0.31 : 0.068)),
      epdmGasketMat
    );
    visionBezel.position.set(axis === 'z' ? 0 : len * 0.58, 1.24, axis === 'z' ? len * 0.58 : 0);
    const visionGlass = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(axis === 'z' ? 0.072 : 0.25, 0.54, axis === 'z' ? 0.25 : 0.072)),
      glassMat
    );
    visionGlass.position.set(axis === 'z' ? 0 : len * 0.58, 1.24, axis === 'z' ? len * 0.58 : 0);

    // Brushed lever lockset & escutcheon plate
    const lockPlate = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(axis === 'z' ? 0.076 : 0.05, 0.14, axis === 'z' ? 0.05 : 0.076)),
      aluminumTrimMat
    );
    lockPlate.position.set(axis === 'z' ? 0 : len * 0.84, 0.9, axis === 'z' ? len * 0.84 : 0);
    const handle = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(axis === 'z' ? 0.115 : 0.14, 0.026, axis === 'z' ? 0.14 : 0.115)),
      aluminumTrimMat
    );
    handle.position.set(axis === 'z' ? 0 : len * 0.81, 0.92, axis === 'z' ? len * 0.81 : 0);

    // Overhead hydraulic door closer arm & body
    const closerBody = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(axis === 'z' ? 0.08 : 0.22, 0.055, axis === 'z' ? 0.22 : 0.08)),
      darkMullionMat
    );
    closerBody.position.set(axis === 'z' ? 0 : len * 0.28, 1.71, axis === 'z' ? len * 0.28 : 0);

    piv.add(body, kickPlate, visionBezel, visionGlass, lockPlate, handle, closerBody);
    clinicBuildingGroup.add(piv);

    // Brushed stainless medical floor transition strip separating room tiles cleanly under the door leaf
    const doorThreshold = new THREE.Mesh(
      trackGeom(
        new THREE.BoxGeometry(axis === 'z' ? 0.18 : 0.94, 0.006, axis === 'z' ? 0.94 : 0.18)
      ),
      aluminumTrimMat
    );
    doorThreshold.position.set(cx, 0.086, cz);
    doorThreshold.receiveShadow = true;
    clinicBuildingGroup.add(doorThreshold);

    doors.push({
      id,
      kind: axis === 'z' ? 'swing_z' : 'swing_x',
      centerX: cx,
      centerZ: cz,
      triggerRadius: 0.9,
      requiredRoomId,
      manualPush: true,
      openAmount: 0,
      swingSign: 1,
      holdTimer: 0,
      leftLeaf: piv,
    });
  };

  addAnimatedSingleDoor('door_reception_bay', 12.0, 14.5, 'z');
  addAnimatedSingleDoor('door_bay_west', 6.5, 10.0, 'x', 'room_gym');
  addAnimatedSingleDoor('door_rec_east', 16.5, 10.0, 'x', 'room_specialty_2');
  addAnimatedSingleDoor('door_west_east', 12.0, 5.5, 'z', 'room_specialty_2');

  // 6. Grand Main Entrance Portico Canopy & Automatic Sliding Glass Double Doors (x = 22, z = 14..16)
  const entranceGroup = new THREE.Group();
  entranceGroup.position.set(22.0, 0, 15.0);
  // Brushed stainless steel sliding threshold track
  const thresholdStrip = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.14, 0.018, 2.04)),
    aluminumTrimMat
  );
  thresholdStrip.position.set(0, 0.085, 0);
  entranceGroup.add(thresholdStrip);

  for (const dz of [-1.06, 1.06]) {
    const col = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.36, 3.12, 0.32)), stuccoWhiteMat);
    col.position.set(0, 1.56, dz);
    col.castShadow = true;
    const colBase = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.4, CLINIC_FLOOR_ELEV + 0.06, 0.36)),
      stuccoWhiteMat
    );
    colBase.position.set(0, -(CLINIC_FLOOR_ELEV + 0.06) / 2 + 0.03, dz);
    colBase.castShadow = true;
    const sconce = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.14, 0.32, 0.14)), entranceSconceMat);
    sconce.position.set(0.22, 1.88, dz);
    entranceGroup.add(col, colBase, sconce);
  }
  const makeSlidingPanel = (zOffset: number) => {
    const panelGroup = new THREE.Group();
    panelGroup.position.set(0, 0.08, zOffset);
    const frame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.07, 2.44, 0.94)), darkMullionMat);
    frame.position.y = 1.22;
    const pane = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.035, 2.16, 0.8)), glassMat);
    pane.position.y = 1.26;
    const safetyStripe = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.04, 0.16, 0.8)),
      etchedGlassMat
    );
    safetyStripe.position.y = 1.12;
    const kick = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.08, 0.18, 0.92)), aluminumTrimMat);
    kick.position.y = 0.09;
    const pullBar = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.11, 0.54, 0.035)), aluminumTrimMat);
    pullBar.position.set(0, 1.12, zOffset < 0 ? 0.34 : -0.34);
    panelGroup.add(frame, pane, safetyStripe, kick, pullBar);
    entranceGroup.add(panelGroup);
    return panelGroup;
  };
  const mainLeftSlide = makeSlidingPanel(-0.47);
  const mainRightSlide = makeSlidingPanel(0.47);
  doors.push({
    id: 'main_entrance',
    kind: 'sliding_z',
    centerX: 22.0,
    centerZ: 15.0,
    triggerRadius: 1.85,
    openAmount: 0,
    leftLeaf: mainLeftSlide,
    rightLeaf: mainRightSlide,
    baseOffset: 0.47,
  });

  // Overhead automatic door header bar + motion sensor + green active status LED
  const doorHeaderBar = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.22, 0.18, 2.1)),
    darkMullionMat
  );
  doorHeaderBar.position.set(0, 2.62, 0);
  const sensorBox = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.09, 0.07, 0.28)),
    epdmGasketMat
  );
  sensorBox.position.set(0.14, 2.62, 0);
  const sensorLed = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.02, 0.025, 0.05)),
    trackMat(makeMat({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.1, roughness: 0.3 }))
  );
  sensorLed.position.set(0.185, 2.62, 0);
  entranceGroup.add(doorHeaderBar, sensorBox, sensorLed);

  const canopy = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.36, 0.16, 2.78)), darkMullionMat);
  canopy.position.set(0.46, 3.04, 0);
  canopy.castShadow = true;
  const canopyGlow = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.16, 0.045, 2.52)), entranceSconceMat);
  canopyGlow.position.set(0.46, 2.94, 0);
  const canopyBlue = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.4, 0.08, 2.86)), wainscotBlueMat);
  canopyBlue.position.set(0.46, 3.14, 0);

  // Prominent Crisp High-Contrast "THERASON CLINIC" Facade Signboard (exact 2048:576 aspect ratio, negative LOD bias)
  const facadeSignMat = applyCrispSignageShader(
    trackMat(
      makeMat({
        map: textures.therasonFacadeSign,
        emissiveMap: textures.therasonFacadeSign,
        emissive: 0xffffff,
        emissiveIntensity: 0.56,
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    -0.58
  );
  const facadeBox = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.16, 1.18, 3.88)), darkMullionMat);
  facadeBox.position.set(0.32, 3.8, 0);
  facadeBox.castShadow = true;
  const facadeBacking = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.025, 1.1, 3.78)),
    trackMat(makeMat({ color: 0x04122b, roughness: 0.85, metalness: 0.0 }))
  );
  facadeBacking.position.set(0.408, 3.8, 0);
  const facadeFace = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(3.74, 1.05)), facadeSignMat);
  facadeFace.rotation.y = Math.PI / 2;
  facadeFace.position.set(0.425, 3.8, 0);
  facadeFace.castShadow = false;
  facadeFace.receiveShadow = false;

  entranceGroup.add(canopy, canopyGlow, canopyBlue, facadeBox, facadeBacking, facadeFace);
  clinicBuildingGroup.add(entranceGroup);

  // 7. Static Lightweight Sudanese Neem Trees (`أشجار النيم السودانية`) — zero wind swaying!
  const worldNeemTex = createNeemFoliageTexture();
  disposables.push(worldNeemTex);

  const barkMat = trackMat(
    makeMat({
      map: textures.bark,
      color: 0x8f745a,
      bumpMap: textures.barkBump,
      bumpScale: 0.058,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const birchBarkMat = trackMat(
    makeMat({
      map: textures.bark,
      color: 0x765e48,
      bumpMap: textures.barkBump,
      bumpScale: 0.06,
      roughness: 0.97,
      metalness: 0.0,
    })
  );
  const leafCardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: worldNeemTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    })
  );
  const cypressCardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: worldNeemTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
    })
  );
  const innerShadeMat = trackMat(makeMat({ color: 0x1e3819, roughness: 0.95 }));
  const innerCypressMat = trackMat(makeMat({ color: 0x1e3819, roughness: 0.95 }));
  const soilMoundMat = trackMat(makeMat({ color: 0x725638, roughness: 0.97, metalness: 0.0 }));

  const leafCardGeom = trackGeom(createNeemBoughGeometry(1.48, 1.28));
  const skirtCardGeom = trackGeom(createNeemSkirtGeometry(1.28, 1.32));
  const crownCoreGeom = trackGeom(new THREE.DodecahedronGeometry(0.45, 0));
  const soilMoundGeom = trackGeom(new THREE.CylinderGeometry(0.46, 0.72, 0.08, 12));

  interface SpeciesTemplatePart {
    mesh: THREE.Mesh;
    kind: 'bark' | 'birchBark' | 'shade' | 'cypressShade' | 'leafCard' | 'innerLeaf' | 'skirtCard' | 'cypressCard';
  }

  const makeCurvedLimbGeom = (
    pts: Array<[number, number, number]>,
    rStart: number,
    rEnd: number,
    radialSegs = 7
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const avgRadius = Math.max(1e-4, (rStart + rEnd) * 0.5);
    const tubeG = trackGeom(new THREE.TubeGeometry(curve, 8, avgRadius, radialSegs, false));
    // Taper radius organically from base to tip along spline V coordinate
    const pos = tubeG.attributes.position as THREE.BufferAttribute;
    const uv = tubeG.attributes.uv as THREE.BufferAttribute;
    const tmpC = new THREE.Vector3();
    const tmpP = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const t = THREE.MathUtils.clamp(uv.getX(i), 0, 1);
      curve.getPointAt(t, tmpC);
      tmpP.fromBufferAttribute(pos, i).sub(tmpC);
      const targetScale = THREE.MathUtils.lerp(rStart, rEnd, t) / avgRadius;
      tmpP.multiplyScalar(targetScale).add(tmpC);
      pos.setXYZ(i, tmpP.x, tmpP.y, tmpP.z);
    }
    pos.needsUpdate = true;
    tubeG.computeVertexNormals();
    return tubeG;
  };

  const buildSpeciesTemplate = (species: WorldTreeSpecies): THREE.Group => {
    const t = new THREE.Group();

    const addPart = (
      geom: THREE.BufferGeometry,
      mat: THREE.Material,
      kind: SpeciesTemplatePart['kind'],
      px = 0,
      py = 0,
      pz = 0,
      rx = 0,
      ry = 0,
      rz = 0,
      sx = 1,
      sy = 1,
      sz = 1
    ) => {
      const m = new THREE.Mesh(geom, mat);
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.scale.set(sx, sy, sz);
      m.userData.speciesKind = kind;
      t.add(m);
      return m;
    };

    // Real Sudanese Neem archetypes — taller upright trunks & balanced rounded oval crowns (not wide flat pancakes!)
    const spreadScale =
      species === 'cypress' ? 0.78 : species === 'birch' ? 0.74 : species === 'acacia' ? 0.9 : species === 'wild_fig' ? 0.84 : 0.78;
    const heightScale =
      species === 'cypress' ? 1.24 : species === 'birch' ? 1.08 : species === 'acacia' ? 1.12 : 1.14;
    const seedOff =
      species === 'cypress' ? 0.65 : species === 'acacia' ? 1.35 : species === 'wild_fig' ? 2.15 : species === 'birch' ? 3.05 : 0.08;
    const bCount = species === 'birch' || species === 'oak' ? 4 : 5;
    const isLeaning = species === 'cypress';
    const leanX = isLeaning ? 0.1 : Math.sin(seedOff) * 0.05;
    const leanZ = isLeaning ? 0.06 : Math.cos(seedOff) * 0.03;
    const useAltBark = species === 'birch' || species === 'oak' || species === 'cypress';
    const forkH = 1.52 * heightScale;

    // Thick slightly curving furrowed grey-brown bark trunk
    addPart(
      makeCurvedLimbGeom(
        [
          [0, 0, 0],
          [leanX * 0.38, forkH * 0.48, leanZ * 0.38],
          [leanX, forkH, leanZ],
        ],
        0.19,
        0.115,
        8
      ),
      useAltBark ? birchBarkMat : barkMat,
      useAltBark ? 'birchBark' : 'bark'
    );
    addPart(
      makeCurvedLimbGeom(
        [
          [leanX, forkH * 0.94, leanZ],
          [leanX * 0.82, forkH + 0.34, leanZ * 0.82],
          [leanX * 1.08, forkH + 0.68, leanZ * 1.0],
        ],
        0.115,
        0.065,
        6
      ),
      useAltBark ? birchBarkMat : barkMat,
      useAltBark ? 'birchBark' : 'bark'
    );

    for (let bi = 0; bi < bCount; bi++) {
      const ang = (bi / bCount) * Math.PI * 2 + seedOff + (bi % 2) * 0.26;
      const asym = isLeaning && bi < 2 ? 1.12 : 0.88 + ((bi + Math.round(seedOff * 3)) % 3) * 0.08;
      const reach = 0.78 * spreadScale * asym;
      const bx = Math.cos(ang) * reach;
      const bz = Math.sin(ang) * reach;
      const midY = forkH + (0.42 + (bi % 2) * 0.16) * heightScale;
      const tipY = forkH + (0.36 + (bi % 2) * 0.2) * heightScale;

      addPart(
        makeCurvedLimbGeom(
          [
            [leanX, forkH + 0.16, leanZ],
            [leanX + bx * 0.52, midY, leanZ + bz * 0.52],
            [leanX + bx, tipY, leanZ + bz],
          ],
          0.08,
          0.03,
          6
        ),
        useAltBark ? birchBarkMat : barkMat,
        useAltBark ? 'birchBark' : 'bark'
      );

      // Deep interior shaded foliage layer (zero matte plastic balls!)
      addPart(
        leafCardGeom,
        leafCardMat,
        'innerLeaf',
        leanX + bx * 0.56,
        midY + 0.02,
        leanZ + bz * 0.56,
        -0.32,
        ang + Math.PI / 2,
        0.16,
        0.84 * spreadScale,
        0.84 * spreadScale,
        1
      );

      // Outer billowing dome bough
      addPart(
        leafCardGeom,
        leafCardMat,
        'leafCard',
        leanX + bx * 0.9,
        midY + 0.28,
        leanZ + bz * 0.9,
        -0.34,
        ang + Math.PI / 2 + (bi % 2 === 0 ? 0.2 : -0.2),
        0.12,
        0.92 * spreadScale,
        0.9 * spreadScale,
        1
      );

      // Drooping lower canopy fringe skirt
      addPart(
        skirtCardGeom,
        leafCardMat,
        'skirtCard',
        leanX + bx * 1.03,
        tipY - 0.1,
        leanZ + bz * 1.03,
        0.14,
        ang + Math.PI / 2 + (bi % 2 === 0 ? -0.18 : 0.18),
        0.12,
        0.9 * spreadScale,
        0.88 * heightScale,
        1
      );

      // Cross-angled side cluster breaking up radial symmetry
      const sx = -Math.sin(ang) * 0.36 * spreadScale * (bi % 2 === 0 ? 1 : -1);
      const sz = Math.cos(ang) * 0.36 * spreadScale * (bi % 2 === 0 ? 1 : -1);
      addPart(
        leafCardGeom,
        leafCardMat,
        'leafCard',
        leanX + bx * 0.68 + sx,
        midY + 0.48,
        leanZ + bz * 0.68 + sz,
        -0.52,
        ang + (bi % 2 === 0 ? 0.85 : -0.85),
        -0.14,
        0.82 * spreadScale,
        0.82 * spreadScale,
        1
      );
    }

    // Inner crown shadow pocket
    for (let ci = 0; ci < 2; ci++) {
      const ca = ci * 1.5 + seedOff;
      addPart(
        leafCardGeom,
        leafCardMat,
        'innerLeaf',
        leanX + Math.cos(ca) * 0.18,
        forkH + 0.86 + ci * 0.14,
        leanZ + Math.sin(ca) * 0.18,
        -1.08,
        ca,
        0.12,
        0.9 * spreadScale,
        0.9 * spreadScale,
        1
      );
    }

    // Sunlit rounded billowing top crown cap
    const capCount = species === 'acacia' ? 7 : 6;
    for (let ti = 0; ti < capCount; ti++) {
      const ta = (ti / capCount) * Math.PI * 2 + seedOff * 0.5;
      const isTop = ti < 2;
      const rad = (isTop ? 0.18 : 0.62) * spreadScale;
      addPart(
        leafCardGeom,
        leafCardMat,
        'leafCard',
        leanX + Math.cos(ta) * rad + (isLeaning ? 0.14 : 0),
        forkH + (isTop ? 1.4 : 1.12) + (ti % 2) * 0.14,
        leanZ + Math.sin(ta) * rad,
        isTop ? -1.16 : -0.62,
        ta + Math.PI * 0.25,
        (ti % 2 === 0 ? 1 : -1) * 0.18,
        (isTop ? 0.96 : 0.88) * spreadScale,
        (isTop ? 0.96 : 0.88) * spreadScale,
        1
      );
    }

    t.updateMatrixWorld(true);
    return t;
  };

  const speciesTemplates: Record<WorldTreeSpecies, THREE.Group> = {
    oak: buildSpeciesTemplate('oak'),
    wild_fig: buildSpeciesTemplate('wild_fig'),
    acacia: buildSpeciesTemplate('acacia'),
    cypress: buildSpeciesTemplate('cypress'),
    birch: buildSpeciesTemplate('birch'),
  };

  const removedSet = new Set(removedTreeIds);
  const activeTrees = WORLD_TREES.filter((t) => !removedSet.has(t.id));

  // Merge active outdoor trees into grouped InstancedMeshes + invisible raycast proxies for reliable click/tap removal
  const worldTreeHitMeshes = new THREE.Group();
  root.add(worldTreeHitMeshes);
  const treeHitMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  const hitTrunkGeom = trackGeom(new THREE.CylinderGeometry(0.46, 0.58, 2.35, 8));
  const hitCanopyGeom = trackGeom(new THREE.SphereGeometry(1, 10, 8));

  const _treeRootMat4 = new THREE.Matrix4();
  const _childWorldMat4 = new THREE.Matrix4();
  const barkByGeom = new Map<THREE.BufferGeometry, THREE.Matrix4[]>();
  const birchBarkByGeom = new Map<THREE.BufferGeometry, THREE.Matrix4[]>();
  const shadeList: THREE.Matrix4[] = [];
  const cypressShadeList: THREE.Matrix4[] = [];
  const leafList: Array<{ mat4: THREE.Matrix4; tint: number }> = [];
  const skirtList: Array<{ mat4: THREE.Matrix4; tint: number }> = [];
  const cypressCardList: Array<{ mat4: THREE.Matrix4; tint: number }> = [];

  const leafTints = [0xc2ccab, 0xb5c29d, 0xc9d1b4, 0xadbb94, 0xbbc6a6, 0xb2be9a];
  const innerLeafTints = [0x455939, 0x3a4d30];
  const cypressTints = [0xd4dfd0, 0xc4d3c1, 0xb9cbb6];

  if (activeTrees.length > 0) {
    const treeAoInst = new THREE.InstancedMesh(aoPlaneGeom, contactAoMat, activeTrees.length);
    treeAoInst.castShadow = false;
    const soilMoundInst = new THREE.InstancedMesh(soilMoundGeom, soilMoundMat, activeTrees.length);
    soilMoundInst.castShadow = false;
    soilMoundInst.receiveShadow = true;

    activeTrees.forEach((tree, idx) => {
      const { x: tx, z: tz, scale: sc, rotY, species } = tree;
      const groundBaseY = tx < -9.0 || tz > 23.0 ? -0.04 : 0.0;
      _tPos.set(tx, groundBaseY + 0.02, tz);
      _tEuler.set(-Math.PI / 2, 0, 0);
      _tQuat.setFromEuler(_tEuler);
      const aoR = species === 'cypress' ? 1.55 * sc : species === 'acacia' ? 2.65 * sc : 2.3 * sc;
      _tScale.set(aoR, aoR, 1);
      _tMat4.compose(_tPos, _tQuat, _tScale);
      treeAoInst.setMatrixAt(idx, _tMat4);

      _tPos.set(tx, groundBaseY + 0.02, tz);
      _tEuler.set(0, rotY, 0);
      _tQuat.setFromEuler(_tEuler);
      const soilScale = species === 'cypress' ? 0.85 * sc : 1.05 * sc;
      _tScale.set(soilScale, sc, soilScale);
      _tMat4.compose(_tPos, _tQuat, _tScale);
      soilMoundInst.setMatrixAt(idx, _tMat4);

      _tPos.set(tx, 0, tz);
      _tEuler.set(0, rotY, 0);
      _tQuat.setFromEuler(_tEuler);
      _tScale.setScalar(sc * 1.12);
      _treeRootMat4.compose(_tPos, _tQuat, _tScale);

      const tpl = speciesTemplates[species] || speciesTemplates.oak;
      tpl.children.forEach((child) => {
        const m = child as THREE.Mesh;
        if (!m.isMesh) return;
        _childWorldMat4.multiplyMatrices(_treeRootMat4, m.matrix);
        const sKind = m.userData.speciesKind as SpeciesTemplatePart['kind'];
        if (sKind === 'bark') {
          const arr = barkByGeom.get(m.geometry);
          if (arr) arr.push(_childWorldMat4.clone());
          else barkByGeom.set(m.geometry, [_childWorldMat4.clone()]);
        } else if (sKind === 'birchBark') {
          const arr = birchBarkByGeom.get(m.geometry);
          if (arr) arr.push(_childWorldMat4.clone());
          else birchBarkByGeom.set(m.geometry, [_childWorldMat4.clone()]);
        } else if (sKind === 'shade') {
          shadeList.push(_childWorldMat4.clone());
        } else if (sKind === 'cypressShade') {
          cypressShadeList.push(_childWorldMat4.clone());
        } else if (sKind === 'leafCard') {
          leafList.push({ mat4: _childWorldMat4.clone(), tint: leafTints[idx % leafTints.length] });
        } else if (sKind === 'innerLeaf') {
          leafList.push({ mat4: _childWorldMat4.clone(), tint: innerLeafTints[idx % innerLeafTints.length] });
        } else if (sKind === 'skirtCard') {
          skirtList.push({ mat4: _childWorldMat4.clone(), tint: leafTints[idx % leafTints.length] });
        } else if (sKind === 'cypressCard') {
          cypressCardList.push({ mat4: _childWorldMat4.clone(), tint: cypressTints[idx % cypressTints.length] });
        }
      });

      // Invisible 3D raycast proxy group so clicking/tapping ANY wild tree from trunk base to outer crown works 100%
      const s = sc * 1.12;
      const hitGrp = new THREE.Group();
      hitGrp.userData.worldTreeId = tree.id;

      const trunkProxy = new THREE.Mesh(hitTrunkGeom, treeHitMat);
      trunkProxy.position.set(tx, 1.15 * s, tz);
      trunkProxy.scale.set(s, s, s);
      trunkProxy.userData.worldTreeId = tree.id;
      trunkProxy.userData.noCastShadow = true;
      hitGrp.add(trunkProxy);

      if (species === 'cypress') {
        const lowCanopy = new THREE.Mesh(hitCanopyGeom, treeHitMat);
        lowCanopy.position.set(tx, 1.85 * s, tz);
        lowCanopy.scale.set(1.0 * s, 1.15 * s, 1.0 * s);
        lowCanopy.userData.worldTreeId = tree.id;
        lowCanopy.userData.noCastShadow = true;
        const topCanopy = new THREE.Mesh(hitCanopyGeom, treeHitMat);
        topCanopy.position.set(tx, 2.85 * s, tz);
        topCanopy.scale.set(0.85 * s, 0.95 * s, 0.85 * s);
        topCanopy.userData.worldTreeId = tree.id;
        topCanopy.userData.noCastShadow = true;
        hitGrp.add(lowCanopy, topCanopy);
      } else if (species === 'acacia') {
        const canopyProxy = new THREE.Mesh(hitCanopyGeom, treeHitMat);
        canopyProxy.position.set(tx, 2.2 * s, tz);
        canopyProxy.scale.set(1.75 * s, 0.82 * s, 1.75 * s);
        canopyProxy.userData.worldTreeId = tree.id;
        canopyProxy.userData.noCastShadow = true;
        hitGrp.add(canopyProxy);
      } else {
        const canopyProxy = new THREE.Mesh(hitCanopyGeom, treeHitMat);
        canopyProxy.position.set(tx, 2.18 * s, tz);
        canopyProxy.scale.set(1.52 * s, 1.25 * s, 1.52 * s);
        canopyProxy.userData.worldTreeId = tree.id;
        canopyProxy.userData.noCastShadow = true;
        hitGrp.add(canopyProxy);
      }
      worldTreeHitMeshes.add(hitGrp);
    });
    treeAoInst.instanceMatrix.needsUpdate = true;
    treeAoInst.computeBoundingSphere();
    soilMoundInst.instanceMatrix.needsUpdate = true;
    soilMoundInst.computeBoundingSphere();
    microDetailsGroup.add(treeAoInst);
    root.add(soilMoundInst);
  }

  for (const [geom, mats] of barkByGeom.entries()) {
    const inst = new THREE.InstancedMesh(geom, barkMat, mats.length);
    mats.forEach((mat4, i) => inst.setMatrixAt(i, mat4));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = true;
    inst.receiveShadow = true;
    root.add(inst);
  }
  for (const [geom, mats] of birchBarkByGeom.entries()) {
    const inst = new THREE.InstancedMesh(geom, birchBarkMat, mats.length);
    mats.forEach((mat4, i) => inst.setMatrixAt(i, mat4));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = true;
    inst.receiveShadow = true;
    root.add(inst);
  }
  if (shadeList.length > 0) {
    const shadeInst = new THREE.InstancedMesh(crownCoreGeom, innerShadeMat, shadeList.length);
    shadeList.forEach((mat4, i) => shadeInst.setMatrixAt(i, mat4));
    shadeInst.instanceMatrix.needsUpdate = true;
    shadeInst.computeBoundingSphere();
    shadeInst.castShadow = true;
    shadeInst.receiveShadow = true;
    root.add(shadeInst);
  }
  if (cypressShadeList.length > 0) {
    const cShadeInst = new THREE.InstancedMesh(crownCoreGeom, innerCypressMat, cypressShadeList.length);
    cypressShadeList.forEach((mat4, i) => cShadeInst.setMatrixAt(i, mat4));
    cShadeInst.instanceMatrix.needsUpdate = true;
    cShadeInst.computeBoundingSphere();
    cShadeInst.castShadow = true;
    cShadeInst.receiveShadow = true;
    root.add(cShadeInst);
  }

  const spawnFoliageInst = (
    items: Array<{ mat4: THREE.Matrix4; tint: number }>,
    mat: THREE.MeshStandardMaterial,
    geom: THREE.BufferGeometry = leafCardGeom
  ) => {
    if (items.length === 0) return;
    const inst = new THREE.InstancedMesh(geom, mat, items.length);
    items.forEach(({ mat4, tint }, i) => {
      inst.setMatrixAt(i, mat4);
      _tCol.setHex(tint);
      inst.setColorAt(i, _tCol);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = false;
    inst.receiveShadow = true;
    root.add(inst);
  };
  spawnFoliageInst(leafList, leafCardMat, leafCardGeom);
  spawnFoliageInst(skirtList, leafCardMat, skirtCardGeom);
  spawnFoliageInst(cypressCardList, cypressCardMat, leafCardGeom);

  let lastShowMicro = true;
  const setZoomLod = (zoom: number) => {
    // Keep corner details and surrounding Sudanese houses visible across every zoom level!
    const showMicro = zoom >= 0.45;
    if (showMicro !== lastShowMicro) {
      lastShowMicro = showMicro;
      microDetailsGroup.visible = showMicro;
    }
    distantDetailsGroup.visible = true;
  };

  const staticExcluded: THREE.Object3D[] = [
    skyDome,
    worldTreeHitMeshes,
    microDetailsGroup,
    distantDetailsGroup,
    ...lockedRoomCovers,
    ...sudaneseExterior.dynamicRoots,
  ];
  for (let i = 0; i < doors.length; i++) {
    staticExcluded.push(doors[i].leftLeaf);
    const rl = doors[i].rightLeaf;
    if (rl) staticExcluded.push(rl);
  }
  const rootBatch = batchStaticMeshes(root, staticExcluded, { pruneTinyShadowCasters: true });
  const distantBatch = batchStaticMeshes(distantDetailsGroup, [], { pruneTinyShadowCasters: true });
  const microBatch = batchStaticMeshes(microDetailsGroup, [], { pruneTinyShadowCasters: true });

  return {
    group: root,
    doors,
    skyUniforms,
    roomLightMats,
    roomWashMats,
    roomPoolMats,
    roomSconceAnchors,
    interiorCoveMat: warmLedMat,
    entranceSconceMat,
    facadeSignMat,
    villaWinMat,
    pillarLanternMat,
    worldTreeHitMeshes,
    lockedRoomCovers,
    updateExterior: sudaneseExterior.updateExterior,
    dispatchPatientTransport: sudaneseExterior.dispatchPatientTransport,
    getPatientTransportState: sudaneseExterior.getPatientTransportState,
    notifyPassengerTransferred: sudaneseExterior.notifyPassengerTransferred,
    setZoomLod,
    dispose: () => {
      rootBatch.dispose();
      distantBatch.dispose();
      microBatch.dispose();
      sudaneseExterior.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

interface SharedCatalogMats {
  whiteBody: THREE.MeshStandardMaterial;
  silverMetal: THREE.MeshStandardMaterial;
  darkSlate: THREE.MeshStandardMaterial;
  blueUpholstery: THREE.MeshStandardMaterial;
  cyanAccent: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  leafGreen: THREE.MeshStandardMaterial;
  ceramicPot: THREE.MeshStandardMaterial;
  blackRubber: THREE.MeshStandardMaterial;
  warmTimber: THREE.MeshStandardMaterial;
  redAccent: THREE.MeshStandardMaterial;
  emeraldAccent: THREE.MeshStandardMaterial;
  amberAccent: THREE.MeshStandardMaterial;
  frostGlassMat: THREE.MeshStandardMaterial;
  aoPlaneMat: THREE.MeshBasicMaterial;
  barkMat: THREE.MeshStandardMaterial;
  travertineMat: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  blossomCardMat: THREE.MeshStandardMaterial;
  roseCardMat: THREE.MeshStandardMaterial;
  palmCardMat: THREE.MeshStandardMaterial;
  oliveCardMat: THREE.MeshStandardMaterial;
  cypressCardMat: THREE.MeshStandardMaterial;
  solarCellMat: THREE.MeshStandardMaterial;
  receptionScreenMat: THREE.MeshStandardMaterial;
  windTime: { value: number };
}

const sharedCatalogPoolByTextures = new WeakMap<TextureBundle, SharedCatalogMats>();

export function updateFoliageWindTime(textures: TextureBundle, timeSec: number) {
  const pool = sharedCatalogPoolByTextures.get(textures);
  if (pool) {
    pool.windTime.value = timeSec;
  }
}

function getSharedCatalogMats(textures: TextureBundle): SharedCatalogMats {
  const cached = sharedCatalogPoolByTextures.get(textures);
  if (cached) return cached;
  const windTime = { value: 0 };

  const pool: SharedCatalogMats = {
    whiteBody: new THREE.MeshStandardMaterial({
      color: 0xdadfe6,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.0014,
      roughness: 0.40,
      metalness: 0.04,
      envMapIntensity: 0.64,
    }),
    silverMetal: makeMat({
      color: 0xbac2cc,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.004,
      roughness: 0.28,
      metalness: 0.78,
      envMapIntensity: 0.85,
    }),
    darkSlate: makeMat({
      color: 0x243042,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.003,
      roughness: 0.46,
      metalness: 0.28,
    }),
    blueUpholstery: new THREE.MeshStandardMaterial({
      color: 0x225d8a,
      bumpMap: textures.leatherBump,
      bumpScale: 0.0075,
      roughness: 0.46,
      metalness: 0.03,
    }),
    cyanAccent: new THREE.MeshStandardMaterial({
      color: 0x2e7fa8,
      bumpMap: textures.fabricWeaveBump,
      bumpScale: 0.006,
      roughness: 0.48,
      metalness: 0.06,
    }),
    woodMat: makeMat({
      map: textures.wood,
      bumpMap: textures.woodBump,
      bumpScale: 0.012,
      roughness: 0.62,
      metalness: 0.02,
    }),
    leafGreen: makeMat({ color: 0x3b6e2d, roughness: 0.84 }),
    ceramicPot: new THREE.MeshStandardMaterial({
      color: 0xc5bdb0,
      roughness: 0.38,
    }),
    blackRubber: makeMat({ color: 0x141a24, roughness: 0.82, metalness: 0.06 }),
    warmTimber: makeMat({
      color: 0x9c6b3f,
      bumpMap: textures.woodBump,
      bumpScale: 0.01,
      roughness: 0.58,
      metalness: 0.03,
    }),
    redAccent: makeMat({ color: 0xdc2626, roughness: 0.34, metalness: 0.12 }),
    emeraldAccent: makeMat({ color: 0x10b981, roughness: 0.34, metalness: 0.12 }),
    amberAccent: makeMat({ color: 0xf59e0b, roughness: 0.32, metalness: 0.16 }),
    frostGlassMat: new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.54,
      roughness: 0.16,
      metalness: 0.06,
      envMapIntensity: 0.85,
    }),
    aoPlaneMat: new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    }),
    barkMat: makeMat({
      map: textures.bark,
      bumpMap: textures.barkBump,
      bumpScale: 0.028,
      roughness: 0.94,
      metalness: 0.0,
    }),
    travertineMat: makeMat({
      color: 0xd6cdbf,
      bumpMap: textures.paverBump,
      bumpScale: 0.015,
      roughness: 0.72,
      metalness: 0.02,
    }),
    soilMat: makeMat({ color: 0x453121, roughness: 0.96, metalness: 0.0 }),
    blossomCardMat: new THREE.MeshStandardMaterial({
      map: textures.blossomFoliage,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
    }),
    roseCardMat: new THREE.MeshStandardMaterial({
      map: textures.roseFoliage,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0.0,
    }),
    palmCardMat: new THREE.MeshStandardMaterial({
      map: textures.palmFrond,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.76,
      metalness: 0.0,
    }),
    oliveCardMat: new THREE.MeshStandardMaterial({
      map: textures.oliveFoliage,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0.0,
    }),
    cypressCardMat: new THREE.MeshStandardMaterial({
      map: textures.cypressFoliage,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
    }),
    solarCellMat: new THREE.MeshStandardMaterial({
      map: textures.solarCell,
      roughness: 0.16,
      metalness: 0.25,
      envMapIntensity: 0.95,
    }),
    receptionScreenMat: new THREE.MeshStandardMaterial({
      map: textures.receptionScreen,
      emissiveMap: textures.receptionScreen,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.28,
      metalness: 0.04,
    }),
    windTime,
  };

  // Gentle breeze sway on outdoor catalog trees & flowering shrubs (zero CPU cost)
  applyFoliageWindShader(pool.blossomCardMat, windTime, 0.022, { heightBase: 0.35, heightScale: 0.55, tag: 'cat-blossom' });
  applyFoliageWindShader(pool.roseCardMat, windTime, 0.020, { heightBase: 0.25, heightScale: 0.55, tag: 'cat-rose' });
  applyFoliageWindShader(pool.palmCardMat, windTime, 0.032, { heightBase: 0.9, heightScale: 0.42, tag: 'cat-palm' });
  applyFoliageWindShader(pool.oliveCardMat, windTime, 0.026, { heightBase: 0.9, heightScale: 0.42, tag: 'cat-olive' });
  applyFoliageWindShader(pool.cypressCardMat, windTime, 0.022, { heightBase: 0.45, heightScale: 0.48, tag: 'cat-cyp' });

  sharedCatalogPoolByTextures.set(textures, pool);
  const origDispose = textures.dispose;
  textures.dispose = () => {
    Object.values(pool).forEach((entry) => {
      if (entry && typeof (entry as THREE.Material).dispose === 'function') {
        (entry as THREE.Material).dispose();
      }
    });
    origDispose();
  };

  return pool;
}

/**
 * Builds crisp multi-part PBR furniture, medical equipment, and decor items
 * anchored cleanly with soft contact AO decals.
 */
export function createCatalogMesh3D(
  sprite: SpriteKind,
  textures: TextureBundle,
  width: number,
  depth: number,
  rotation: 0 | 1 | 2 | 3,
  isGhost = false
): THREE.Group {
  const outer = new THREE.Group();
  const inner = new THREE.Group();
  outer.add(inner);

  const shared = getSharedCatalogMats(textures);
  const {
    whiteBody,
    silverMetal,
    darkSlate,
    blueUpholstery,
    cyanAccent,
    woodMat,
    leafGreen,
    ceramicPot,
    aoPlaneMat,
  } = shared;

  const isWallMountedSprite =
    sprite === 'wall_sconce_lamp' ||
    sprite === 'anatomy_poster' ||
    sprite === 'ac_nesma' ||
    sprite === 'ac_lg' ||
    sprite === 'wall_clock';

  if (!isGhost && sprite !== 'floor_rug' && sprite !== 'stone_pathway' && !isWallMountedSprite) {
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.96, depth * 0.96),
      aoPlaneMat
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.018;
    ao.userData.noCastShadow = true;
    ao.userData.sharedGlbMat = true;
    ao.userData.lodMicro = true;
    inner.add(ao);
  }

  const haloMats: THREE.MeshBasicMaterial[] = [];
  const haloMaxOpacities: number[] = [];

  const addFloorHalo = (
    radius: number,
    colorHex: number,
    maxOp: number,
    x = 0,
    y = 0.026,
    z = 0
  ) => {
    if (isGhost) return;
    const mat = new THREE.MeshBasicMaterial({
      map: textures.sconcePool,
      color: colorHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.userData.noCastShadow = true;
    inner.add(m);
    haloMats.push(mat);
    haloMaxOpacities.push(maxOp);
  };

  const addBulbAura = (
    radius: number,
    colorHex: number,
    maxOp: number,
    x = 0,
    y = 1,
    z = 0
  ) => {
    if (isGhost) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), mat);
    m.position.set(x, y, z);
    m.userData.noCastShadow = true;
    inner.add(m);
    haloMats.push(mat);
    haloMaxOpacities.push(maxOp);
  };

  const addWallWash = (
    w: number,
    h: number,
    colorHex: number,
    maxOp: number,
    x = 0,
    y = 1,
    z = 0,
    rotY = 0
  ) => {
    if (isGhost) return;
    const mat = new THREE.MeshBasicMaterial({
      map: textures.sconceWash,
      color: colorHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.userData.noCastShadow = true;
    inner.add(m);
    haloMats.push(mat);
    haloMaxOpacities.push(maxOp);
  };

  const sharedMatSet = new Set<THREE.Material>([
    whiteBody,
    silverMetal,
    darkSlate,
    blueUpholstery,
    cyanAccent,
    woodMat,
    leafGreen,
    ceramicPot,
    shared.blackRubber,
    shared.warmTimber,
    shared.redAccent,
    shared.emeraldAccent,
    shared.amberAccent,
    shared.frostGlassMat,
    aoPlaneMat,
    shared.barkMat,
    shared.travertineMat,
    shared.soilMat,
    shared.blossomCardMat,
    shared.roseCardMat,
    shared.palmCardMat,
    shared.oliveCardMat,
    shared.cypressCardMat,
    shared.solarCellMat,
    shared.receptionScreenMat,
  ]);

  const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (sharedMatSet.has(mat)) m.userData.sharedGlbMat = true;
    inner.add(m);
    return m;
  };
  const bevelBox = (
    w: number,
    h: number,
    d: number,
    radius: number,
    bevel: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ) => {
    const b = Math.max(0, Math.min(bevel, h * 0.4, w * 0.25, d * 0.25));
    const iw = Math.max(0.002, w - b * 2);
    const id = Math.max(0.002, d - b * 2);
    const ih = Math.max(0.002, h - b * 2);
    const r = Math.max(0.0015, Math.min(radius, iw * 0.46, id * 0.46));
    const hw = iw * 0.5;
    const hd = id * 0.5;
    const s = new THREE.Shape();
    s.moveTo(-hw + r, -hd);
    s.lineTo(hw - r, -hd);
    s.quadraticCurveTo(hw, -hd, hw, -hd + r);
    s.lineTo(hw, hd - r);
    s.quadraticCurveTo(hw, hd, hw - r, hd);
    s.lineTo(-hw + r, hd);
    s.quadraticCurveTo(-hw, hd, -hw, hd - r);
    s.lineTo(-hw, -hd + r);
    s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    const geom = new THREE.ExtrudeGeometry(s, {
      depth: ih,
      bevelEnabled: b > 0.0005,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 2,
      curveSegments: 5,
    });
    geom.rotateX(-Math.PI / 2);
    geom.center();
    geom.computeVertexNormals();
    const m = new THREE.Mesh(geom, mat);
    m.position.set(x, y, z);
    if (sharedMatSet.has(mat)) m.userData.sharedGlbMat = true;
    inner.add(m);
    return m;
  };
  const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 10), mat);
    m.position.set(x, y, z);
    if (sharedMatSet.has(mat)) m.userData.sharedGlbMat = true;
    inner.add(m);
    return m;
  };
  const smoothCyl = (
    rt: number,
    rb: number,
    h: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    radialSegs = 14
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, radialSegs), mat);
    m.position.set(x, y, z);
    if (sharedMatSet.has(mat)) m.userData.sharedGlbMat = true;
    inner.add(m);
    return m;
  };
  const sphereCap = (r: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    m.position.set(x, y, z);
    if (sharedMatSet.has(mat)) m.userData.sharedGlbMat = true;
    inner.add(m);
    return m;
  };
  const tube = (
    pts: Array<[number, number, number]>,
    radius: number,
    mat: THREE.Material,
    segs = 12
  ) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 7, false), mat);
    if (sharedMatSet.has(mat)) m.userData.sharedGlbMat = true;
    inner.add(m);
    return m;
  };

  const {
    blackRubber,
    warmTimber,
    redAccent,
    emeraldAccent,
    amberAccent,
    frostGlassMat,
    barkMat,
    travertineMat,
    soilMat,
    blossomCardMat,
    roseCardMat,
    palmCardMat,
    oliveCardMat,
    cypressCardMat,
    solarCellMat,
    receptionScreenMat,
  } = shared;

  switch (sprite) {
    case 'treatment_bed': {
      // Authentic hospital & physiotherapy electric hi-lo examination/treatment bed
      // Head end at -X (-0.86), foot end at +X (+0.86), sitting/lying deck top strictly at y = 0.52
      const medicalSteel = new THREE.MeshStandardMaterial({
        color: 0xe6ecf2,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.0025,
        roughness: 0.28,
        metalness: 0.24,
      });
      const plinthVinyl = new THREE.MeshStandardMaterial({
        color: 0x166982,
        bumpMap: textures.leatherBump,
        bumpScale: 0.0085,
        roughness: 0.42,
        metalness: 0.03,
      });
      const plinthBorder = new THREE.MeshStandardMaterial({
        color: 0x0f4c5c,
        bumpMap: textures.leatherBump,
        bumpScale: 0.006,
        roughness: 0.5,
        metalness: 0.05,
      });
      const plinthSeam = makeMat({ color: 0x0c3d4a, roughness: 0.58, metalness: 0.06 });
      const pillowMat = new THREE.MeshStandardMaterial({
        color: 0xeaf4f8,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.008,
        roughness: 0.62,
        metalness: 0.01,
      });
      const paperMat = new THREE.MeshStandardMaterial({
        color: 0xfbfdff,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.003,
        roughness: 0.76,
        metalness: 0.0,
      });
      const panelSlate = new THREE.MeshStandardMaterial({
        color: 0x2b3b4e,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.003,
        roughness: 0.38,
        metalness: 0.22,
      });
      const chromeMat = new THREE.MeshStandardMaterial({
        color: 0xd4dde8,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.002,
        roughness: 0.16,
        metalness: 0.88,
        envMapIntensity: 0.96,
      });

      // 1. Lower powder-coated steel H-base + 4 heavy-duty locking hospital casters
      for (const bz of [-0.26, 0.26]) {
        bevelBox(1.44, 0.046, 0.078, 0.016, 0.005, medicalSteel, 0, 0.122, bz);
      }
      for (const cxPos of [-0.66, 0.66]) {
        bevelBox(0.088, 0.052, 0.58, 0.018, 0.005, medicalSteel, cxPos, 0.125, 0);
        for (const czPos of [-0.29, 0.29]) {
          // Swivel fork housing + collar
          smoothCyl(0.022, 0.026, 0.036, chromeMat, cxPos, 0.088, czPos, 20);
          smoothCyl(0.028, 0.028, 0.012, panelSlate, cxPos, 0.104, czPos, 20);
          // Smooth rubber hospital caster wheel + brushed metallic hub cap
          const wheel = smoothCyl(0.048, 0.048, 0.034, blackRubber, cxPos, 0.048, czPos, 24);
          wheel.rotation.x = Math.PI / 2;
          const hub = smoothCyl(0.024, 0.024, 0.038, chromeMat, cxPos, 0.048, czPos, 20);
          hub.rotation.x = Math.PI / 2;
          hub.userData.noCastShadow = true;
          // Brake pedal tab (emerald/red lock toggle)
          const brake = bevelBox(
            0.036,
            0.012,
            0.018,
            0.004,
            0.002,
            cxPos > 0 ? emeraldAccent : redAccent,
            cxPos + (cxPos > 0 ? 0.045 : -0.045),
            0.088,
            czPos
          );
          brake.rotation.z = cxPos > 0 ? -0.25 : 0.25;
          brake.userData.noCastShadow = true;
        }
      }

      // 2. Twin telescoping electric hydraulic lift columns + X-scissor braces + side foot-control bar
      for (const colX of [-0.26, 0.28]) {
        bevelBox(0.18, 0.24, 0.22, 0.02, 0.006, panelSlate, colX, 0.245, 0);
        bevelBox(0.14, 0.14, 0.18, 0.016, 0.005, chromeMat, colX, 0.30, 0);
        // Column hydraulic seal ring
        bevelBox(0.19, 0.014, 0.23, 0.022, 0.003, medicalSteel, colX, 0.352, 0);
      }
      const scissorA = bevelBox(0.76, 0.036, 0.04, 0.012, 0.004, chromeMat, 0, 0.25, 0.14);
      scissorA.rotation.z = 0.34;
      const scissorB = bevelBox(0.76, 0.036, 0.04, 0.012, 0.004, chromeMat, 0, 0.25, -0.14);
      scissorB.rotation.z = -0.34;
      for (const pz of [-0.162, 0.162]) {
        const bolt = smoothCyl(0.014, 0.014, 0.014, panelSlate, 0, 0.25, pz, 16);
        bolt.rotation.x = Math.PI / 2;
      }

      // Side height-control foot pedal bars along front & rear base rails
      for (const pz of [-0.335, 0.335]) {
        bevelBox(0.44, 0.016, 0.032, 0.008, 0.003, chromeMat, 0, 0.116, pz).userData.noCastShadow = true;
        bevelBox(0.075, 0.014, 0.046, 0.008, 0.003, cyanAccent, -0.12, 0.122, pz).userData.noCastShadow = true;
        bevelBox(0.075, 0.014, 0.046, 0.008, 0.003, panelSlate, 0.12, 0.122, pz).userData.noCastShadow = true;
      }

      // 3. Upper perimeter chassis deck + 4 soft corner bumper rollers
      bevelBox(1.68, 0.044, 0.76, 0.036, 0.006, medicalSteel, 0, 0.394, 0);
      bevelBox(1.56, 0.022, 0.70, 0.03, 0.004, panelSlate, 0, 0.368, 0);
      for (const [rx, rz] of [
        [-0.85, -0.39],
        [-0.85, 0.39],
        [0.85, -0.39],
        [0.85, 0.39],
      ]) {
        const bumper = smoothCyl(0.042, 0.042, 0.026, panelSlate, rx, 0.396, rz, 24);
        bumper.userData.noCastShadow = true;
        const cap = smoothCyl(0.014, 0.014, 0.03, chromeMat, rx, 0.396, rz, 16);
        cap.userData.noCastShadow = true;
      }

      // 4. Molded hospital headboard (-X) & footboard (+X) with curved grab rails + chart pocket
      bevelBox(0.044, 0.39, 0.78, 0.014, 0.007, whiteBody, -0.86, 0.565, 0);
      bevelBox(0.048, 0.056, 0.80, 0.016, 0.008, cyanAccent, -0.86, 0.768, 0);
      bevelBox(0.026, 0.09, 0.28, 0.01, 0.004, panelSlate, -0.84, 0.69, 0).userData.receiveOnly = true;
      for (const gz of [-0.34, 0.34]) {
        smoothCyl(0.016, 0.016, 0.42, chromeMat, -0.86, 0.55, gz, 20);
      }

      bevelBox(0.044, 0.31, 0.78, 0.014, 0.007, whiteBody, 0.86, 0.525, 0);
      bevelBox(0.048, 0.052, 0.80, 0.016, 0.008, cyanAccent, 0.86, 0.692, 0);
      for (const gz of [-0.34, 0.34]) {
        smoothCyl(0.016, 0.016, 0.34, chromeMat, 0.86, 0.51, gz, 20);
      }
      // Footboard external clipboard / chart pocket + stainless top clip
      bevelBox(0.02, 0.17, 0.23, 0.006, 0.003, panelSlate, 0.892, 0.54, 0).userData.receiveOnly = true;
      bevelBox(0.008, 0.145, 0.19, 0.002, 0.001, paperMat, 0.903, 0.545, 0).userData.receiveOnly = true;
      bevelBox(0.01, 0.018, 0.08, 0.003, 0.002, chromeMat, 0.906, 0.614, 0).userData.receiveOnly = true;

      // 5. Telescoping split hospital safety rails (retracted smoothly below mattress top for easy transfer/sitting)
      for (const sz of [-0.408, 0.408]) {
        // Upper torso folded rail + pivot arms + teal release handle
        bevelBox(0.62, 0.024, 0.024, 0.008, 0.004, whiteBody, -0.34, 0.445, sz);
        const lowRailU = smoothCyl(0.01, 0.01, 0.62, chromeMat, -0.34, 0.355, sz, 16);
        lowRailU.rotation.z = Math.PI / 2;
        for (const px of [-0.56, -0.12]) {
          smoothCyl(0.012, 0.012, 0.12, chromeMat, px, 0.40, sz, 16).userData.noCastShadow = true;
        }
        bevelBox(0.09, 0.026, 0.028, 0.006, 0.004, cyanAccent, -0.34, 0.46, sz).userData.noCastShadow = true;

        // Lower leg folded rail segment
        bevelBox(0.56, 0.022, 0.024, 0.008, 0.004, whiteBody, 0.38, 0.44, sz);
        const lowRailL = smoothCyl(0.009, 0.009, 0.56, chromeMat, 0.38, 0.355, sz, 16);
        lowRailL.rotation.z = Math.PI / 2;
        for (const px of [0.18, 0.58]) {
          smoothCyl(0.012, 0.012, 0.11, chromeMat, px, 0.398, sz, 16).userData.noCastShadow = true;
        }
      }

      // 6. Antimicrobial medical vinyl multi-section mattress (main flat deck top strictly at y = 0.52)
      bevelBox(1.62, 0.024, 0.74, 0.036, 0.004, plinthBorder, -0.01, 0.428, 0);
      // Main torso & leg deck: center y=0.475, h=0.09 -> top = 0.520!
      bevelBox(1.06, 0.09, 0.72, 0.04, 0.014, plinthVinyl, 0.25, 0.475, 0);
      // Articulated knee-break seam crease + tailored piping seams & perimeter welt
      const kneeCrease = box(0.014, 0.088, 0.722, plinthSeam, 0.32, 0.475, 0);
      kneeCrease.userData.receiveOnly = true;
      const lumbarSeam = box(0.01, 0.091, 0.718, plinthSeam, -0.06, 0.475, 0);
      lumbarSeam.userData.receiveOnly = true;
      // Gently angled head/backrest cushion (+6.5° incline toward headboard) + stainless hinges & actuator
      const backrestDeck = bevelBox(0.54, 0.088, 0.72, 0.04, 0.014, plinthVinyl, -0.53, 0.492, 0);
      backrestDeck.rotation.z = -0.105;
      for (const hz of [-0.2, 0.2]) {
        const hinge = smoothCyl(0.014, 0.014, 0.046, chromeMat, -0.27, 0.432, hz, 16);
        hinge.rotation.x = Math.PI / 2;
        hinge.userData.noCastShadow = true;
      }
      const backActuator = smoothCyl(0.015, 0.018, 0.28, chromeMat, -0.32, 0.405, 0, 16);
      backActuator.rotation.z = 1.24;
      backActuator.userData.noCastShadow = true;
      bevelBox(0.11, 0.042, 0.064, 0.008, 0.003, panelSlate, -0.2, 0.39, 0).userData.noCastShadow = true;

      // Recessed breathing face-hole plug accent at upper head end
      const faceRing = smoothCyl(0.072, 0.072, 0.012, plinthBorder, -0.66, 0.538, 0, 24);
      faceRing.rotation.z = -0.105;
      faceRing.userData.receiveOnly = true;

      // Rounded plush side bolsters + smooth hemispherical caps along mattress edges
      for (const mz of [-0.358, 0.358]) {
        const edgeBolster = smoothCyl(0.024, 0.024, 1.54, plinthVinyl, 0, 0.502, mz, 20);
        edgeBolster.rotation.z = Math.PI / 2;
        edgeBolster.userData.receiveOnly = true;
        sphereCap(0.024, plinthVinyl, -0.77, 0.502, mz).userData.receiveOnly = true;
        sphereCap(0.024, plinthVinyl, 0.77, 0.502, mz).userData.receiveOnly = true;
      }

      // Contoured clinical headrest pillow at -X head end (receives patient head shadow)
      const pillow = bevelBox(0.24, 0.046, 0.44, 0.06, 0.016, pillowMat, -0.66, 0.556, 0);
      pillow.rotation.z = -0.09;
      pillow.userData.receiveOnly = true;

      // Neatly folded soft clinical therapy towel at foot corner (clear of seated & lying zones)
      const towelFoldA = bevelBox(0.22, 0.024, 0.28, 0.02, 0.008, pillowMat, 0.65, 0.532, -0.17);
      towelFoldA.userData.receiveOnly = true;
      const towelFoldB = bevelBox(0.19, 0.016, 0.24, 0.018, 0.006, plinthVinyl, 0.65, 0.55, -0.17);
      towelFoldB.userData.receiveOnly = true;

      // Corded handheld hi-lo electric pendant clipped neatly to the upper side frame
      bevelBox(0.036, 0.076, 0.022, 0.006, 0.003, panelSlate, -0.22, 0.435, 0.398).userData.noCastShadow = true;
      bevelBox(0.016, 0.018, 0.008, 0.003, 0.001, cyanAccent, -0.22, 0.445, 0.41).userData.noCastShadow = true;
      tube([[-0.22, 0.398, 0.398], [-0.18, 0.355, 0.382], [-0.12, 0.375, 0.35]], 0.0055, blackRubber, 8).userData.noCastShadow = true;

      // Sanitary paper roll bar under head + draped white exam paper sheet over center deck (top strictly y = 0.522)
      const paperRoll = smoothCyl(0.036, 0.036, 0.56, paperMat, -0.78, 0.455, 0, 24);
      paperRoll.rotation.x = Math.PI / 2;
      paperRoll.userData.receiveOnly = true;
      const rollCore = smoothCyl(0.014, 0.014, 0.58, chromeMat, -0.78, 0.455, 0, 16);
      rollCore.rotation.x = Math.PI / 2;
      rollCore.userData.noCastShadow = true;

      const sheetMain = bevelBox(0.76, 0.005, 0.56, 0.012, 0.0015, paperMat, 0.10, 0.522, 0);
      sheetMain.userData.receiveOnly = true;
      for (const sz of [-0.285, 0.285]) {
        const drape = bevelBox(0.74, 0.004, 0.028, 0.004, 0.001, paperMat, 0.10, 0.514, sz);
        drape.rotation.x = sz > 0 ? 1.15 : -1.15;
        drape.userData.receiveOnly = true;
      }
      break;
    }

    case 'reception_desk': {
      const deskFile = new THREE.Group();
      deskFile.position.set(RECEPTION_CHAIR_LOCAL_X - 0.42, 0.728, 0.10);
      deskFile.rotation.y = 0.16;
      const dfCover = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.016, 0.28),
        makeMat({ color: 0x0284c7, roughness: 0.48 })
      );
      dfCover.userData.noCastShadow = true;
      const dfSheets = new THREE.Mesh(
        new THREE.BoxGeometry(0.195, 0.01, 0.255),
        whiteBody
      );
      dfSheets.position.set(0.006, 0.009, 0.008);
      dfSheets.userData.noCastShadow = true;
      const dfTab = new THREE.Mesh(
        new THREE.BoxGeometry(0.066, 0.018, 0.032),
        makeMat({ color: 0xf59e0b, roughness: 0.45 })
      );
      dfTab.position.set(0.068, 0.003, -0.145);
      dfTab.userData.noCastShadow = true;
      deskFile.add(dfCover, dfSheets, dfTab);
      deskFile.visible = false;

      // Grand Sculpted Curved Walnut-Slat Reception Desk (no front logo plaque; 2.48m sweeping facade, 0.72m typing deck, 0.86m transaction ledge)
      const recNavyMat = makeMat({ color: 0x0b254a, roughness: 0.36, metalness: 0.18 });
      const recMarbleMat = makeMat({
        color: 0xf6f8fb,
        bumpMap: textures.stuccoBump,
        bumpScale: 0.0014,
        roughness: 0.14,
        metalness: 0.05,
        envMapIntensity: 0.88,
      });
      const recWalnutMat = makeMat({ color: 0x7a4b29, roughness: 0.48, metalness: 0.05 });
      const recWalnutAltMat = makeMat({ color: 0x8f5d35, roughness: 0.46, metalness: 0.04 });
      const recBrassMat = makeMat({ color: 0xd8aa52, roughness: 0.22, metalness: 0.85 });
      const recChromeMat = makeMat({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 });
      const recCyanLedMat = makeMat({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.92 });
      const recGlassMat = makeMat({
        color: 0xdff2fe,
        roughness: 0.07,
        metalness: 0.08,
        transparent: true,
        opacity: 0.24,
      });
      const recChairShellMat = makeMat({ color: 0x1e293b, roughness: 0.38, metalness: 0.30 });
      const recChairFabricMat = makeMat({
        color: 0x0e5a6f,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.008,
        roughness: 0.70,
        metalness: 0.04,
      });
      const recChairAccentMat = makeMat({
        color: 0x15768f,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.006,
        roughness: 0.66,
        metalness: 0.04,
      });

      const deskLen = 2.48;
      const deskBow = 0.17;
      const bowCurveZ = (u: number) => 0.455 + Math.cos(u * Math.PI) * deskBow;

      // Recessed royal-navy kickplate plinth + brushed brass floor trim + soft cyan cove glow
      bevelBox(deskLen - 0.12, 0.095, 0.54, 0.05, 0.01, recNavyMat, 0, 0.048, 0.23);
      for (let li = 0; li < 15; li++) {
        const u = li / 14 - 0.5;
        const cz = bowCurveZ(u);
        const ledSeg = box(0.18, 0.022, 0.022, recCyanLedMat, u * (deskLen - 0.2), 0.092, cz + 0.022);
        ledSeg.rotation.y = -u * 0.38;
        ledSeg.userData.noCastShadow = true;
        const brassKick = box(0.185, 0.018, 0.02, recBrassMat, u * (deskLen - 0.18), 0.012, cz + 0.01);
        brassKick.rotation.y = -u * 0.38;
        brassKick.userData.noCastShadow = true;
      }

      // Inner structural counter core with deep navy recessed reveal behind continuous wood slats
      bevelBox(deskLen - 0.08, 0.61, 0.52, 0.095, 0.012, recNavyMat, 0, 0.395, 0.22);

      // 44 continuous sculpted vertical fluted walnut slats wrapping cleanly across the entire facade (no logo plaque!)
      const slatCount = 44;
      for (let i = 0; i < slatCount; i++) {
        const u = i / (slatCount - 1) - 0.5;
        const sx = u * (deskLen - 0.14);
        const arcZ = bowCurveZ(u);
        const isBrassAccent = i === 10 || i === 21 || i === 22 || i === 33;
        const slatMat = isBrassAccent ? recBrassMat : i % 2 === 0 ? recWalnutMat : recWalnutAltMat;
        const slatW = isBrassAccent ? 0.018 : 0.036;
        const slatD = isBrassAccent ? 0.044 : 0.040;
        const slat = bevelBox(slatW, 0.585, slatD, 0.005, 0.004, slatMat, sx, 0.395, arcZ);
        slat.rotation.y = -u * 0.40;
      }
      // Upper architectural cove shadow-line + brass accent band across facade
      for (let bi = 0; bi < 15; bi++) {
        const u = bi / 14 - 0.5;
        const cz = bowCurveZ(u);
        const midBand = box(0.18, 0.014, 0.018, recBrassMat, u * (deskLen - 0.16), 0.688, cz + 0.022);
        midBand.rotation.y = -u * 0.36;
        midBand.userData.noCastShadow = true;
      }

      // Sculpted rounded walnut return end-caps with vertical brass accent strip
      for (const side of [-1, 1]) {
        const endCap = bevelBox(0.125, 0.64, 0.64, 0.052, 0.01, recWalnutMat, side * (deskLen * 0.5 - 0.06), 0.36, 0.16);
        endCap.rotation.y = side * 0.08;
        box(0.018, 0.59, 0.026, recBrassMat, side * (deskLen * 0.5 - 0.004), 0.36, 0.38).userData.noCastShadow = true;
        box(0.018, 0.59, 0.022, recBrassMat, side * (deskLen * 0.5 - 0.004), 0.36, -0.06).userData.noCastShadow = true;
      }

      // Chamfered sweeping white-marble inner typing deck strictly at y = 0.72m top surface
      bevelBox(deskLen + 0.06, 0.048, 0.76, 0.105, 0.012, recMarbleMat, 0, 0.696, 0.25);
      // Curved brushed-brass front edge inlay strip along marble countertop lip
      for (let bi = 0; bi < 15; bi++) {
        const u = bi / 14 - 0.5;
        const bSeg = box(0.18, 0.016, 0.018, recBrassMat, u * (deskLen - 0.16), 0.706, bowCurveZ(u) + 0.03);
        bSeg.rotation.y = -u * 0.36;
        bSeg.userData.noCastShadow = true;
      }

      // Elevated sculptural marble transaction ledge along the bowed front edge (patient sign-in counter)
      bevelBox(deskLen * 0.66, 0.115, 0.20, 0.045, 0.01, recNavyMat, 0, 0.778, 0.50);
      bevelBox(deskLen * 0.70, 0.036, 0.28, 0.055, 0.009, recMarbleMat, 0, 0.852, 0.50);
      box(deskLen * 0.64, 0.012, 0.018, recCyanLedMat, 0, 0.828, 0.618).userData.noCastShadow = true;

      // Elevated front transaction privacy glass screen with brushed aluminum clamp posts
      const screenZ = 0.49;
      const glassPane = box(1.16, 0.24, 0.012, recGlassMat, 0, 0.99, screenZ);
      glassPane.userData.noCastShadow = true;
      box(1.17, 0.016, 0.02, recChromeMat, 0, 1.112, screenZ).userData.noCastShadow = true;
      for (const gx of [-0.52, 0.52]) {
        cyl(0.015, 0.017, 0.09, recChromeMat, gx, 0.91, screenZ);
        box(0.034, 0.044, 0.028, recChromeMat, gx, 0.96, screenZ);
      }

      // Right-hand drawer pedestal with recessed horizontal brass pulls + left cable grommet
      bevelBox(0.50, 0.56, 0.48, 0.018, 0.008, recNavyMat, 0.78, 0.37, 0.14);
      for (const dy of [0.24, 0.42, 0.58]) {
        box(0.22, 0.018, 0.022, recBrassMat, 0.78, dy, -0.108).userData.noCastShadow = true;
      }
      cyl(0.03, 0.03, 0.008, recChairShellMat, -0.82, 0.721, 0.22).userData.noCastShadow = true;

      // Sleek ultra-thin aluminum monitor aligned directly with seated receptionist
      bevelBox(0.19, 0.014, 0.135, 0.012, 0.004, recChromeMat, RECEPTION_CHAIR_LOCAL_X, 0.727, 0.205);
      const monStem = box(0.034, 0.115, 0.022, recChromeMat, RECEPTION_CHAIR_LOCAL_X, 0.788, 0.225);
      monStem.rotation.x = 0.12;
      bevelBox(0.50, 0.285, 0.018, 0.014, 0.005, recChairShellMat, RECEPTION_CHAIR_LOCAL_X, 0.91, 0.20);
      box(0.46, 0.245, 0.008, receptionScreenMat, RECEPTION_CHAIR_LOCAL_X, 0.91, 0.19).userData.noCastShadow = true;

      // Slim backlit Keyboard + Mousepad + Wireless Mouse aligned directly with RECEPTION_CHAIR_LOCAL_X
      const kbGroup = new THREE.Group();
      kbGroup.position.set(RECEPTION_CHAIR_LOCAL_X + 0.01, 0.726, -0.01);
      kbGroup.rotation.x = 0.065;
      const kbChassisMat = makeMat({ color: 0x1e293b, roughness: 0.42, metalness: 0.35 });
      const kbKeyMat = makeMat({ color: 0xe2e8f0, roughness: 0.52 });
      const kbChassis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.012, 0.114), kbChassisMat);
      kbChassis.userData.noCastShadow = true;
      kbGroup.add(kbChassis);
      for (const rz of [0.03, 0.006, -0.018]) {
        const keyRow = new THREE.Mesh(new THREE.BoxGeometry(0.288, 0.006, 0.015), kbKeyMat);
        keyRow.position.set(0, 0.007, rz);
        keyRow.userData.noCastShadow = true;
        kbGroup.add(keyRow);
      }
      const spaceBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.006, 0.015), kbKeyMat);
      spaceBar.position.set(0.01, 0.007, -0.04);
      spaceBar.userData.noCastShadow = true;
      const kbLed = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.004, 0.005), recCyanLedMat);
      kbLed.position.set(-0.13, 0.007, 0.046);
      kbLed.userData.noCastShadow = true;
      kbGroup.add(spaceBar, kbLed);
      inner.add(kbGroup);

      const mousePad = box(
        0.12,
        0.004,
        0.14,
        makeMat({ color: 0x0f172a, roughness: 0.85 }),
        RECEPTION_CHAIR_LOCAL_X - 0.21,
        0.722,
        -0.01
      );
      mousePad.userData.noCastShadow = true;
      const mouseBody = bevelBox(
        0.046,
        0.02,
        0.074,
        0.012,
        0.004,
        makeMat({ color: 0x334155, roughness: 0.35, metalness: 0.25 }),
        RECEPTION_CHAIR_LOCAL_X - 0.21,
        0.732,
        -0.01
      );
      mouseBody.userData.noCastShadow = true;
      const mouseWheel = box(
        0.008,
        0.007,
        0.016,
        kbKeyMat,
        RECEPTION_CHAIR_LOCAL_X - 0.21,
        0.743,
        0.008
      );
      mouseWheel.userData.noCastShadow = true;

      // Desk Telephone + Brass Service Bell + Pen Holder + Brochure Stand + Card Reader
      bevelBox(0.15, 0.04, 0.135, 0.014, 0.005, recChairShellMat, -0.92, 0.74, 0.12);
      const handset = bevelBox(0.042, 0.03, 0.16, 0.014, 0.005, makeMat({ color: 0x0f172a, roughness: 0.38 }), -0.965, 0.768, 0.12);
      handset.userData.noCastShadow = true;
      box(0.068, 0.012, 0.056, recCyanLedMat, -0.88, 0.762, 0.125).userData.noCastShadow = true;

      // Brass service bell on elevated transaction counter
      cyl(0.044, 0.05, 0.01, recChairShellMat, 0.34, 0.875, 0.50);
      const bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), recBrassMat);
      bellDome.position.set(0.34, 0.88, 0.50);
      inner.add(bellDome);
      cyl(0.012, 0.012, 0.012, recChromeMat, 0.34, 0.922, 0.50);

      // Pen cup with colored pens + brochure holder on opposite side
      cyl(0.034, 0.03, 0.092, recBrassMat, -0.74, 0.766, 0.28);
      for (const [px, pz, pCol, tilt] of [
        [-0.748, 0.275, 0x0284c7, 0.18],
        [-0.734, 0.286, 0xdc2626, -0.14],
        [-0.742, 0.288, 0x0f172a, 0.08],
      ] as Array<[number, number, number, number]>) {
        const pen = cyl(0.0045, 0.0045, 0.125, makeMat({ color: pCol, roughness: 0.35 }), px, 0.794, pz);
        pen.rotation.z = tilt;
        pen.userData.noCastShadow = true;
      }
      bevelBox(0.12, 0.145, 0.078, 0.008, 0.003, recGlassMat, 0.96, 0.792, 0.25).userData.noCastShadow = true;
      for (let bi = 0; bi < 3; bi++) {
        const br = box(0.094, 0.15, 0.012, makeMat({ color: bi === 0 ? 0x1d63ed : bi === 1 ? 0x0284c7 : 0xf8fafc, roughness: 0.48 }), 0.96, 0.80, 0.232 + bi * 0.018);
        br.rotation.x = -0.16;
        br.userData.noCastShadow = true;
      }

      // Modern brushed-brass architectural dome desk lamp
      cyl(0.072, 0.078, 0.018, recBrassMat, 0.68, 0.729, 0.22);
      cyl(0.011, 0.013, 0.24, recBrassMat, 0.68, 0.85, 0.22);
      const lampShade = smoothCyl(0.052, 0.102, 0.09, recBrassMat, 0.652, 0.975, 0.22, 18);
      lampShade.rotation.z = 0.22;
      cyl(0.038, 0.038, 0.01, makeMat({ color: 0xfff8dc, emissive: 0xfde68a, emissiveIntensity: 1.0 }), 0.644, 0.935, 0.22);

      // Ceramic fluted desktop planter with multi-leaf succulent
      cyl(0.058, 0.046, 0.084, whiteBody, 0.42, 0.762, 0.28);
      cyl(0.05, 0.05, 0.008, makeMat({ color: 0x4b3522, roughness: 0.9 }), 0.42, 0.802, 0.28).userData.noCastShadow = true;
      for (let li = 0; li < 6; li++) {
        const ang = (li / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.028, 1), leafGreen);
        leaf.position.set(0.42 + Math.cos(ang) * 0.025, 0.826, 0.28 + Math.sin(ang) * 0.025);
        leaf.scale.set(1.2, 0.55, 0.8);
        leaf.rotation.y = -ang;
        leaf.rotation.z = 0.35;
        inner.add(leaf);
      }

      inner.add(deskFile);

      // BESPOKE MODERN ERGONOMIC EXECUTIVE RECEPTION SWIVEL CHAIR
      // Exact seat cushion top y = 0.49m (matches RECEPTION_CHAIR_SEAT_HEIGHT!) with generous abaya clearance
      const chairGroup = new THREE.Group();
      chairGroup.position.set(RECEPTION_CHAIR_LOCAL_X, 0, RECEPTION_CHAIR_LOCAL_Z);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.055, 14), recChromeMat);
      hub.position.y = 0.078;
      chairGroup.add(hub);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + 0.15;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.25), recChromeMat);
        arm.position.set(Math.sin(ang) * 0.128, 0.064, Math.cos(ang) * 0.128);
        arm.rotation.y = ang;
        arm.rotation.x = 0.11;
        chairGroup.add(arm);

        const casterPin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.026, 8), recChairShellMat);
        casterPin.position.set(Math.sin(ang) * 0.242, 0.042, Math.cos(ang) * 0.242);
        const casterWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.032, 12), blackRubber);
        casterWheel.rotation.z = Math.PI / 2;
        casterWheel.rotation.y = ang + 0.4;
        casterWheel.position.set(Math.sin(ang) * 0.242, 0.024, Math.cos(ang) * 0.242);
        chairGroup.add(casterPin, casterWheel);
      }

      const liftOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.032, 0.19, 14), recChairShellMat);
      liftOuter.position.y = 0.185;
      const liftInner = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.17, 14), recChromeMat);
      liftInner.position.y = 0.315;
      const tiltPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.19), recChairShellMat);
      tiltPlate.position.set(0, 0.39, -0.01);
      const heightLever = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.024), recChromeMat);
      heightLever.position.set(0.13, 0.382, 0.02);
      heightLever.rotation.z = -0.14;
      chairGroup.add(liftOuter, liftInner, tiltPlate, heightLever);

      const seatGroup = new THREE.Group();
      const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.028, 0.44), recChairShellMat);
      seatPan.position.set(0, 0.415, 0.015);
      const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.068, 0.45), recChairFabricMat);
      seatCushion.position.set(0, 0.456, 0.022); // top = 0.49m!
      const seatFrontRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.52, 14), recChairFabricMat);
      seatFrontRoll.rotation.z = Math.PI / 2;
      seatFrontRoll.position.set(0, 0.456, 0.246);
      seatGroup.add(seatPan, seatCushion, seatFrontRoll);
      chairGroup.add(seatGroup);

      const spineStem = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.15), recChromeMat);
      spineStem.position.set(0, 0.415, -0.205);
      const spineUp = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.39, 0.03), recChromeMat);
      spineUp.position.set(0, 0.625, -0.265);
      spineUp.rotation.x = -0.12;
      chairGroup.add(spineStem, spineUp);

      const backLower = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.058), recChairFabricMat);
      backLower.position.set(0, 0.59, -0.228);
      backLower.rotation.x = -0.08;
      const backUpper = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.25, 0.056), recChairAccentMat);
      backUpper.position.set(0, 0.785, -0.248);
      backUpper.rotation.x = -0.15;
      const backShell = new THREE.Mesh(new THREE.BoxGeometry(0.455, 0.46, 0.024), recChairShellMat);
      backShell.position.set(0, 0.688, -0.264);
      backShell.rotation.x = -0.115;
      const headStem = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.09, 0.024), recChromeMat);
      headStem.position.set(0, 0.915, -0.278);
      const headRest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.115, 0.056), recChairFabricMat);
      headRest.position.set(0, 0.975, -0.26);
      headRest.rotation.x = 0.06;
      chairGroup.add(backLower, backUpper, backShell, headStem, headRest);

      // Extra-wide armrests frame modest abaya cleanly with zero fabric clipping
      for (const side of [-1, 1]) {
        const armStem = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.205, 0.032), recChairShellMat);
        armStem.position.set(side * 0.315, 0.52, 0.01);
        const armHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.032), recChairShellMat);
        armHoriz.position.set(side * 0.275, 0.422, 0.01);
        const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.026, 0.25), blackRubber);
        armPad.position.set(side * 0.315, 0.625, 0.025);
        chairGroup.add(armStem, armHoriz, armPad);
      }

      inner.add(chairGroup);
      outer.userData.receptionDesk = { deskFile } satisfies ReceptionDeskRigMeta;
      break;
    }

    case 'waiting_chairs': {
      // Upgraded 3-seat sculpted tandem hospital waiting bench with contoured upholstered cushions,
      // brushed-aluminum boomerang armrests, lumbar shell ribs & leveling glides (0.62m per seat)
      const chromeMat = makeMat({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.90 });
      const seatShellMat = makeMat({ color: 0x1e3a5f, roughness: 0.44, metalness: 0.12 });
      const cushionMat = makeMat({
        color: 0x1d638e,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.008,
        roughness: 0.58,
        metalness: 0.04,
      });
      const seamMat = makeMat({ color: 0x134e6f, roughness: 0.72 });

      // Heavy-duty brushed steel triangular support beam + end caps
      bevelBox(1.94, 0.062, 0.088, 0.016, 0.006, darkSlate, 0, 0.25, -0.04);
      for (const ex of [-0.97, 0.97]) {
        cyl(0.038, 0.038, 0.016, chromeMat, ex, 0.25, -0.04).rotation.z = Math.PI / 2;
      }
      // Twin die-cast aluminum inverted-T arch legs with rubber leveling glides
      for (const lx of [-0.76, 0.76]) {
        cyl(0.03, 0.036, 0.24, chromeMat, lx, 0.13, -0.04);
        bevelBox(0.068, 0.042, 0.50, 0.02, 0.006, chromeMat, lx, 0.038, 0.015);
        for (const fz of [-0.21, 0.24]) {
          const pad = cyl(0.028, 0.03, 0.022, blackRubber, lx, 0.011, fz);
          pad.userData.noCastShadow = true;
        }
      }

      // 3 well-spaced ergonomic clinic seats (-0.62, 0, +0.62) keeping exact seat top y = 0.375m
      for (const sx of [-0.62, 0, 0.62]) {
        box(0.42, 0.028, 0.34, chromeMat, sx, 0.292, 0.03);
        bevelBox(0.50, 0.044, 0.44, 0.032, 0.008, seatShellMat, sx, 0.326, 0.04);
        bevelBox(0.46, 0.038, 0.40, 0.026, 0.008, cushionMat, sx, 0.356, 0.05);
        // Subtle stitched upholstery seam groove
        box(0.42, 0.008, 0.012, seamMat, sx, 0.376, 0.04).userData.noCastShadow = true;
        const lip = cyl(0.021, 0.021, 0.45, cushionMat, sx, 0.352, 0.245);
        lip.rotation.z = Math.PI / 2;
        lip.userData.noCastShadow = true;

        // Curved twin-rib chrome spine leaving realistic lumbar breathability gap
        for (const rx of [-0.075, 0.075]) {
          box(0.024, 0.245, 0.028, chromeMat, sx + rx, 0.425, -0.18);
        }
        const backShell = bevelBox(0.49, 0.36, 0.042, 0.034, 0.008, seatShellMat, sx, 0.625, -0.202);
        backShell.rotation.x = -0.12;
        const backPad = bevelBox(0.44, 0.31, 0.034, 0.026, 0.008, cushionMat, sx, 0.625, -0.18);
        backPad.rotation.x = -0.12;
        backPad.userData.noCastShadow = true;
        const lumbarSeam = box(0.39, 0.01, 0.012, seamMat, sx, 0.56, -0.16);
        lumbarSeam.rotation.x = -0.12;
        lumbarSeam.userData.noCastShadow = true;
      }

      // 4 sculpted brushed-chrome boomerang armrests with beveled soft-touch pads
      for (const ax of [-0.91, -0.31, 0.31, 0.91]) {
        const stemRear = box(0.026, 0.22, 0.038, chromeMat, ax, 0.365, -0.08);
        stemRear.rotation.x = 0.14;
        const stemFront = box(0.026, 0.16, 0.032, chromeMat, ax, 0.39, 0.10);
        stemFront.rotation.x = -0.16;
        bevelBox(0.048, 0.028, 0.38, 0.016, 0.006, darkSlate, ax, 0.478, 0.02);
      }
      break;
    }

    case 'luxury_chair': {
      // Plush tufted luxury executive lounge chair ("كرسي جلوس") facing +Z at rot=0
      const brassMat = makeMat({ color: 0xd4a94f, roughness: 0.26, metalness: 0.85 });
      const walnutMat = makeMat({ color: 0x4e3222, roughness: 0.48, metalness: 0.05 });
      const velvetMat = new THREE.MeshStandardMaterial({
        color: 0x1d405f,
        roughness: 0.62,
        metalness: 0.04,
      });
      const velvetDarkMat = new THREE.MeshStandardMaterial({
        color: 0x152f47,
        roughness: 0.66,
        metalness: 0.04,
      });
      const camelPillowMat = new THREE.MeshStandardMaterial({
        color: 0xc2854c,
        roughness: 0.56,
        metalness: 0.02,
      });

      // Tapered walnut legs with brushed brass ferrules
      for (const lx of [-0.28, 0.28]) {
        for (const lz of [-0.26, 0.26]) {
          const leg = cyl(0.028, 0.017, 0.2, walnutMat, lx, 0.13, lz);
          leg.rotation.z = lx > 0 ? -0.1 : 0.1;
          leg.rotation.x = lz > 0 ? 0.08 : -0.08;
          const ferrule = cyl(0.018, 0.015, 0.055, brassMat, lx * 1.03, 0.032, lz * 1.03);
          ferrule.rotation.z = leg.rotation.z;
          ferrule.rotation.x = leg.rotation.x;
          ferrule.userData.noCastShadow = true;
        }
      }

      // Rich walnut perimeter plinth apron + brass piping accent
      box(0.68, 0.07, 0.64, walnutMat, 0, 0.24, 0);
      const trim = box(0.7, 0.018, 0.66, brassMat, 0, 0.275, 0);
      trim.userData.noCastShadow = true;

      // Deep sculpted club-chair seat deck + plush thick beveled cushion
      box(0.66, 0.1, 0.6, velvetDarkMat, 0, 0.31, 0);
      box(0.54, 0.13, 0.54, velvetMat, 0, 0.38, 0.04);
      const frontRoll = cyl(0.06, 0.06, 0.53, velvetMat, 0, 0.375, 0.28);
      frontRoll.rotation.z = Math.PI / 2;
      frontRoll.userData.noCastShadow = true;

      // High wraparound wing/club backrest with vertical channel-tufted pleats
      const backOuter = box(0.68, 0.52, 0.14, velvetDarkMat, 0, 0.61, -0.24);
      backOuter.rotation.x = -0.12;
      for (let pi = -2; pi <= 2; pi++) {
        const pleat = cyl(0.055, 0.055, 0.44, velvetMat, pi * 0.105, 0.62, -0.175);
        pleat.rotation.x = -0.12;
        pleat.userData.noCastShadow = true;
      }

      // Plush rolled-top upholstered armrests
      for (const ax of [-0.31, 0.31]) {
        box(0.11, 0.28, 0.58, velvetDarkMat, ax, 0.47, -0.02);
        const armRoll = cyl(0.062, 0.062, 0.56, velvetMat, ax, 0.61, -0.01);
        armRoll.rotation.x = Math.PI / 2;
      }

      // Warm camel-tan tufted lumbar throw pillow
      const lumbar = box(0.38, 0.19, 0.09, camelPillowMat, 0, 0.5, -0.08);
      lumbar.rotation.x = -0.18;
      inner.scale.setScalar(0.89);
      break;
    }

    case 'ac_nesma': {
      // Upgraded Evaporative Water Air Cooler ("مكيف نسمة"): beveled architectural wall unit,
      // curved multi-blade louvers, wet honeycomb celdek pad, water-level sight glass & cool status LED bar
      const frameMat = makeMat({ color: 0xeef2f6, roughness: 0.34, metalness: 0.14 });
      const brushedMat = makeMat({ color: 0xd6dee8, roughness: 0.24, metalness: 0.72 });
      const ductInnerMat = makeMat({ color: 0x0f172a, roughness: 0.88, metalness: 0.05 });
      const padMat = makeMat({ map: textures.nesmaPad, roughness: 0.85, metalness: 0.02 });
      const louverMat = makeMat({ color: 0xf8fafc, roughness: 0.28, metalness: 0.16 });
      const badgeMat = makeMat({
        map: textures.nesmaBadge,
        emissiveMap: textures.nesmaBadge,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.34,
        roughness: 0.25,
      });
      const ledBarMat = makeMat({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9 });

      const cy = 1.34;
      // Deep beveled housing flange flush against wall
      bevelBox(0.20, 0.64, 0.96, 0.026, 0.01, frameMat, -0.30, cy, 0);
      // Brushed-aluminum chamfered bezel trim framing the air outlet opening
      bevelBox(0.055, 0.06, 0.98, 0.016, 0.006, brushedMat, -0.198, cy + 0.305, 0);
      bevelBox(0.055, 0.06, 0.98, 0.016, 0.006, brushedMat, -0.198, cy - 0.305, 0);
      bevelBox(0.055, 0.59, 0.06, 0.016, 0.006, brushedMat, -0.198, cy, -0.46);
      bevelBox(0.055, 0.59, 0.18, 0.016, 0.006, brushedMat, -0.198, cy, 0.40);
      // Subtle molded drip lip along bottom edge
      bevelBox(0.045, 0.022, 0.78, 0.008, 0.004, frameMat, -0.185, cy - 0.325, -0.06);

      // Deep dark air cavity + visible wet honeycomb celdek cooling pad
      box(0.04, 0.53, 0.74, ductInnerMat, -0.236, cy, -0.06).userData.noCastShadow = true;
      box(0.022, 0.51, 0.72, padMat, -0.214, cy, -0.06).userData.noCastShadow = true;

      // 7 Curved aerodynamic horizontal louvers + 5 vertical oscillating vanes
      for (let hi = -3; hi <= 3; hi++) {
        const blade = bevelBox(0.036, 0.014, 0.71, 0.006, 0.003, louverMat, -0.182, cy + hi * 0.068, -0.06);
        blade.rotation.z = -0.28;
        blade.userData.noCastShadow = true;
      }
      for (let vi = -2; vi <= 2; vi++) {
        box(0.022, 0.49, 0.012, brushedMat, -0.198, cy, -0.06 + vi * 0.135).userData.noCastShadow = true;
      }

      // Control panel: NESMA nameplate, digital temp bar, rotary speed/pump dials & water-level glass gauge
      box(0.022, 0.15, 0.145, badgeMat, -0.17, cy + 0.17, 0.40).userData.noCastShadow = true;
      box(0.018, 0.012, 0.11, ledBarMat, -0.168, cy + 0.065, 0.40).userData.noCastShadow = true;
      for (const dy of [-0.01, -0.115]) {
        const knob = cyl(0.026, 0.028, 0.026, darkSlate, -0.166, cy + dy, 0.40);
        knob.rotation.z = Math.PI / 2;
        knob.userData.noCastShadow = true;
        const cap = cyl(0.014, 0.014, 0.028, brushedMat, -0.162, cy + dy, 0.40);
        cap.rotation.z = Math.PI / 2;
        cap.userData.noCastShadow = true;
      }
      // Mini water-level sight glass bar
      box(0.018, 0.078, 0.022, makeMat({ color: 0x0f172a, roughness: 0.3 }), -0.168, cy - 0.215, 0.40).userData.noCastShadow = true;
      box(0.02, 0.056, 0.014, ledBarMat, -0.164, cy - 0.222, 0.40).userData.noCastShadow = true;
      break;
    }

    case 'ac_lg': {
      // Upgraded Modern LG Dual Inverter Gas Split AC ("مكيف LG"): sculptural beveled housing,
      // glossy mirror display fascia, dual motorized swing vanes with chrome center hinge, crisp LED bar & clean conduit
      const glossyWhite = new THREE.MeshStandardMaterial({
        color: 0xf6f8fc,
        roughness: 0.16,
        metalness: 0.06,
      });
      const brushedTrim = makeMat({ color: 0xdbe3ec, roughness: 0.2, metalness: 0.85 });
      const fasciaMat = makeMat({
        map: textures.lgAcFront,
        emissiveMap: textures.lgAcFront,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.42,
        roughness: 0.14,
        metalness: 0.2,
      });
      const statusBlue = makeMat({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.88 });

      const cy = 1.48;
      // Sculpted aerodynamic side profile extruded along Z (1.02m wide commercial split unit!)
      const acShape = new THREE.Shape();
      acShape.moveTo(0, -0.145);
      acShape.lineTo(0.165, -0.145);
      acShape.quadraticCurveTo(0.242, -0.118, 0.246, 0.02);
      acShape.quadraticCurveTo(0.232, 0.145, 0.145, 0.156);
      acShape.lineTo(0, 0.156);
      acShape.closePath();

      const bodyGeom = new THREE.ExtrudeGeometry(acShape, {
        depth: 1.00,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.013,
        bevelThickness: 0.013,
      });
      bodyGeom.translate(0, 0, -0.50);
      const bodyMesh = new THREE.Mesh(bodyGeom, glossyWhite);
      bodyMesh.position.set(-0.4, cy, 0);
      inner.add(bodyMesh);

      // Wall mounting cleat plate & recessed side contour seams
      box(0.022, 0.24, 0.92, darkSlate, -0.39, cy, 0);
      box(0.024, 0.016, 0.96, brushedTrim, -0.152, cy - 0.068, 0).userData.noCastShadow = true;
      box(0.024, 0.014, 0.96, brushedTrim, -0.154, cy + 0.105, 0).userData.noCastShadow = true;

      // Sleek mirrored LG Dual Inverter + crisp LED temperature display fascia
      box(0.024, 0.16, 0.92, fasciaMat, -0.158, cy + 0.024, 0).userData.noCastShadow = true;
      box(0.012, 0.009, 0.11, statusBlue, -0.145, cy - 0.088, 0.34).userData.noCastShadow = true;

      // Top high-density air-intake grill ribs
      for (let ti = -4; ti <= 4; ti++) {
        const rib = box(0.01, 0.012, 0.90, brushedTrim, -0.35 + (ti + 4) * 0.018, cy + 0.166, 0);
        rib.userData.noCastShadow = true;
      }

      // Recessed dark air-outlet throat + dual motorized discharge swing vanes & center chrome hinge
      box(0.065, 0.042, 0.88, darkSlate, -0.21, cy - 0.136, 0).userData.noCastShadow = true;
      const vaneMain = bevelBox(0.048, 0.013, 0.87, 0.006, 0.003, glossyWhite, -0.172, cy - 0.132, 0);
      vaneMain.rotation.z = -0.46;
      vaneMain.userData.noCastShadow = true;
      const vaneSub = box(0.026, 0.009, 0.85, brushedTrim, -0.195, cy - 0.118, 0);
      vaneSub.rotation.z = -0.25;
      vaneSub.userData.noCastShadow = true;
      box(0.032, 0.022, 0.026, brushedTrim, -0.18, cy - 0.134, 0).userData.noCastShadow = true;

      // Neat concealed refrigerant trunking conduit + wall collar grommet
      bevelBox(0.044, 0.32, 0.062, 0.01, 0.004, glossyWhite, -0.378, cy - 0.24, -0.43).userData.noCastShadow = true;
      bevelBox(0.056, 0.032, 0.078, 0.01, 0.004, brushedTrim, -0.378, cy - 0.38, -0.43).userData.noCastShadow = true;
      break;
    }

    case 'lounge_chair': {
      // Upgraded plush sculpted patient lounge armchair with walnut frame, brass ferrules & stitched lumbar pillow
      const brassMat = makeMat({ color: 0xd4a94f, roughness: 0.24, metalness: 0.84 });
      const loungeFabMat = makeMat({
        color: 0x1a567a,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.009,
        roughness: 0.64,
        metalness: 0.04,
      });
      const loungeDarkMat = makeMat({
        color: 0x123e59,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.008,
        roughness: 0.68,
        metalness: 0.04,
      });
      const pillowMat = makeMat({
        color: 0xc28b52,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.007,
        roughness: 0.62,
      });
      for (const lx of [-0.26, 0.26]) {
        for (const lz of [-0.24, 0.24]) {
          const leg = cyl(0.026, 0.018, 0.24, warmTimber, lx, 0.13, lz);
          leg.rotation.z = lx > 0 ? -0.09 : 0.09;
          leg.rotation.x = lz > 0 ? 0.06 : -0.06;
          const cap = cyl(0.019, 0.016, 0.045, brassMat, lx * 1.03, 0.028, lz * 1.02);
          cap.rotation.z = leg.rotation.z;
          cap.rotation.x = leg.rotation.x;
          cap.userData.noCastShadow = true;
        }
      }
      bevelBox(0.64, 0.068, 0.60, 0.024, 0.008, warmTimber, 0, 0.26, -0.01);
      box(0.66, 0.014, 0.62, brassMat, 0, 0.292, -0.01).userData.noCastShadow = true;
      bevelBox(0.55, 0.118, 0.53, 0.038, 0.012, loungeFabMat, 0, 0.352, 0.03);
      const back = bevelBox(0.58, 0.48, 0.13, 0.044, 0.014, loungeDarkMat, 0, 0.60, -0.22);
      back.rotation.x = -0.14;
      for (let pi = -1; pi <= 1; pi++) {
        const tuft = cyl(0.078, 0.078, 0.40, loungeFabMat, pi * 0.145, 0.60, -0.165);
        tuft.rotation.x = -0.14;
        tuft.userData.noCastShadow = true;
      }
      const pillow = bevelBox(0.38, 0.17, 0.088, 0.034, 0.012, pillowMat, 0, 0.49, -0.105);
      pillow.rotation.x = -0.18;
      for (const ax of [-0.305, 0.305]) {
        bevelBox(0.095, 0.22, 0.54, 0.024, 0.008, loungeDarkMat, ax, 0.46, -0.01);
        bevelBox(0.078, 0.032, 0.49, 0.014, 0.006, warmTimber, ax, 0.58, -0.01);
      }
      inner.scale.setScalar(0.92);
      break;
    }

    case 'coffee_table': {
      const glbTable = glbRegistry.cloneNormalized('furn_coffee_table', {
        maxFootprint: { w: 0.72, d: 0.62 },
        targetHeight: 0.35,
      });
      if (glbTable) {
        inner.add(glbTable);
      } else {
        outer.userData.usesFallbackGlb = true;
        bevelBox(0.68, 0.042, 0.56, 0.04, 0.008, woodMat, 0, 0.33, 0);
        box(0.54, 0.02, 0.42, frostGlassMat, 0, 0.14, 0).userData.noCastShadow = true;
        for (const lx of [-0.27, 0.27]) {
          for (const lz of [-0.21, 0.21]) {
            cyl(0.022, 0.016, 0.32, darkSlate, lx, 0.16, lz);
          }
        }
      }
      break;
    }

    case 'water_cooler': {
      // Upgraded modern beveled commercial hot/cold water dispenser with brushed stainless front fascia,
      // illuminated blue alcove night-light, realistic spigot levers, ribbed 5-gal jug, cup sleeve & return basket
      const bodyWhiteMat = makeMat({ color: 0xf4f7fb, roughness: 0.28, metalness: 0.06 });
      const bodySlateMat = makeMat({ color: 0x334155, roughness: 0.36, metalness: 0.38 });
      const stainlessMat = makeMat({ color: 0xdbe3ec, roughness: 0.20, metalness: 0.86 });
      const recessMat = makeMat({ color: 0x162030, roughness: 0.48, metalness: 0.24 });
      const coldTapMat = makeMat({ color: 0x0284c7, roughness: 0.24 });
      const hotTapMat = makeMat({ color: 0xdc2626, roughness: 0.24 });
      const cupMat = makeMat({ color: 0xf8fafc, roughness: 0.44 });
      const cupRimMat = makeMat({ color: 0x1d63ed, roughness: 0.32 });
      const capBlueMat = makeMat({ color: 0x0b3d91, roughness: 0.30, metalness: 0.08 });
      const alcoveLedMat = makeMat({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.82 });
      const clearTubeMat = makeMat({
        color: 0xe0f2fe,
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0.34,
      });
      const jugGlassMat = makeMat({
        color: 0xb7e4fc,
        roughness: 0.08,
        metalness: 0.09,
        transparent: true,
        opacity: 0.46,
      });
      const innerWaterMat = makeMat({
        color: 0x38bdf8,
        roughness: 0.12,
        transparent: true,
        opacity: 0.74,
      });

      // Rubber leveling feet + beveled dark plinth base
      for (const fx of [-0.155, 0.155]) {
        for (const fz of [-0.145, 0.145]) {
          cyl(0.032, 0.038, 0.032, blackRubber, fx, 0.016, fz);
        }
      }
      bevelBox(0.43, 0.044, 0.41, 0.025, 0.008, bodySlateMat, 0, 0.044, 0);

      // Lower mini-cabinet with beveled glossy white housing, recessed seam & brushed chrome bar handle
      bevelBox(0.42, 0.385, 0.39, 0.032, 0.012, bodyWhiteMat, 0, 0.252, -0.005);
      bevelBox(0.36, 0.32, 0.028, 0.022, 0.008, stainlessMat, 0, 0.252, 0.188);
      box(0.022, 0.125, 0.022, bodySlateMat, 0.125, 0.275, 0.206);
      // Lower vent slots along side skirts
      for (const side of [-1, 1]) {
        for (let vi = 0; vi < 4; vi++) {
          box(0.01, 0.012, 0.18, bodySlateMat, side * 0.212, 0.13 + vi * 0.032, -0.05).userData.noCastShadow = true;
        }
      }

      // Upper contoured dispenser housing + dark slate alcove + stainless steel front fascia trim
      bevelBox(0.42, 0.455, 0.29, 0.036, 0.012, bodyWhiteMat, 0, 0.655, -0.05);
      bevelBox(0.088, 0.455, 0.11, 0.02, 0.008, bodyWhiteMat, -0.168, 0.655, 0.122);
      bevelBox(0.088, 0.455, 0.11, 0.02, 0.008, bodyWhiteMat, 0.168, 0.655, 0.122);
      bevelBox(0.424, 0.125, 0.12, 0.028, 0.01, bodyWhiteMat, 0, 0.822, 0.128);
      // Brushed stainless header panel
      bevelBox(0.365, 0.072, 0.018, 0.014, 0.004, stainlessMat, 0, 0.822, 0.188);
      // Recessed dark slate dispensing alcove + subtle blue down-light bar
      box(0.265, 0.29, 0.105, recessMat, 0, 0.625, 0.118);
      box(0.20, 0.012, 0.024, alcoveLedMat, 0, 0.752, 0.145).userData.noCastShadow = true;
      // Stainless steel wrap-around drip tray + removable slotted grate
      bevelBox(0.32, 0.032, 0.165, 0.018, 0.006, stainlessMat, 0, 0.464, 0.148);
      for (let gx = -0.11; gx <= 0.11; gx += 0.036) {
        box(0.015, 0.009, 0.12, bodySlateMat, gx, 0.482, 0.155).userData.noCastShadow = true;
      }

      // Ergonomic cold (left) & hot (right) paddle levers + chrome nozzle guards + hot safety latch
      bevelBox(0.038, 0.056, 0.034, 0.008, 0.003, coldTapMat, -0.065, 0.706, 0.156);
      bevelBox(0.038, 0.056, 0.034, 0.008, 0.003, hotTapMat, 0.065, 0.706, 0.156);
      box(0.022, 0.014, 0.016, bodySlateMat, 0.065, 0.738, 0.172).userData.noCastShadow = true; // child-safety tab
      cyl(0.014, 0.01, 0.032, stainlessMat, -0.065, 0.662, 0.155);
      cyl(0.014, 0.01, 0.032, stainlessMat, 0.065, 0.662, 0.155);

      // Subtle indicator jewels on brushed steel fascia
      const ledCold = cyl(0.009, 0.009, 0.012, makeMat({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.75 }), -0.075, 0.822, 0.197);
      ledCold.rotation.x = Math.PI / 2;
      const ledPow = cyl(0.009, 0.009, 0.012, makeMat({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.7 }), 0, 0.822, 0.197);
      ledPow.rotation.x = Math.PI / 2;
      const ledHot = cyl(0.009, 0.009, 0.012, makeMat({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.65 }), 0.075, 0.822, 0.197);
      ledHot.rotation.x = Math.PI / 2;
      for (const l of [ledCold, ledPow, ledHot]) l.userData.noCastShadow = true;

      // Right Side: Chrome brackets + Clear cylindrical cup dispenser loaded with blue-rimmed cups
      box(0.055, 0.022, 0.064, stainlessMat, 0.215, 0.755, 0.02);
      box(0.055, 0.022, 0.064, stainlessMat, 0.215, 0.515, 0.02);
      cyl(0.046, 0.046, 0.31, clearTubeMat, 0.248, 0.642, 0.02);
      cyl(0.05, 0.05, 0.026, capBlueMat, 0.248, 0.802, 0.02);
      cyl(0.049, 0.042, 0.036, stainlessMat, 0.248, 0.482, 0.02);
      for (let ci = 0; ci < 5; ci++) {
        cyl(0.032, 0.024, 0.04, cupMat, 0.248, 0.54 + ci * 0.048, 0.02);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0032, 6, 14), cupRimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(0.248, 0.56 + ci * 0.048, 0.02);
        inner.add(rim);
      }

      // Left Side: Brushed Stainless & Slate Used-Cup Return Basket
      box(0.045, 0.02, 0.08, stainlessMat, -0.215, 0.5, 0.04);
      cyl(0.048, 0.043, 0.095, bodySlateMat, -0.248, 0.462, 0.04);
      const returnRim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 8, 16), stainlessMat);
      returnRim.rotation.x = Math.PI / 2;
      returnRim.position.set(-0.248, 0.51, 0.04);
      inner.add(returnRim);

      // Spill-free bottle guard collar + glossy ribbed 5-Gallon polycarbonate jug
      cyl(0.162, 0.18, 0.052, bodyWhiteMat, 0, 0.896, -0.02);
      cyl(0.145, 0.158, 0.022, capBlueMat, 0, 0.926, -0.02);
      cyl(0.068, 0.135, 0.082, capBlueMat, 0, 0.955, -0.02);
      cyl(0.148, 0.148, 0.255, innerWaterMat, 0, 1.105, -0.02);
      cyl(0.168, 0.168, 0.39, jugGlassMat, 0, 1.155, -0.02);
      // Meniscus ring + molded structural ribs
      const meniscus = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.005, 6, 20), makeMat({ color: 0xe0f2fe, roughness: 0.08, transparent: true, opacity: 0.72 }));
      meniscus.rotation.x = Math.PI / 2;
      meniscus.position.set(0, 1.233, -0.02);
      inner.add(meniscus);
      for (const ry of [1.045, 1.145, 1.245]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.171, 0.0085, 8, 22), jugGlassMat);
        rib.rotation.x = Math.PI / 2;
        rib.position.set(0, ry, -0.02);
        inner.add(rib);
      }
      cyl(0.088, 0.16, 0.072, jugGlassMat, 0, 1.38, -0.02);
      cyl(0.054, 0.054, 0.044, capBlueMat, 0, 1.428, -0.02);

      // Animated rising air bubble inside the 5-gallon jug when dispensing
      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.016, 8, 6),
        makeMat({ color: 0xe0f2fe, roughness: 0.1, transparent: true, opacity: 0.85 })
      );
      bubble.position.set(0.02, 1.0, -0.02);
      bubble.visible = false;
      bubble.userData.noCastShadow = true;
      inner.add(bubble);

      // Interactive Alcove Cup (sits on drip tray under cold spout while filling)
      const alcoveCup = new THREE.Group();
      alcoveCup.position.set(-0.065, 0.486, 0.155);
      const aCupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.078, 12), cupMat);
      aCupMesh.position.y = 0.039;
      const aCupRim = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.004, 6, 14), cupRimMat);
      aCupRim.rotation.x = Math.PI / 2;
      aCupRim.position.y = 0.078;
      const alcoveWater = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.021, 0.062, 12),
        makeMat({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.22, roughness: 0.18 })
      );
      alcoveWater.position.y = 0.036;
      alcoveWater.userData.noCastShadow = true;
      alcoveCup.add(aCupMesh, aCupRim, alcoveWater);
      alcoveCup.visible = false;
      inner.add(alcoveCup);

      // Thin animated water stream pouring from cold tap into alcove cup
      const stream = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0055, 0.14, 8),
        makeMat({
          color: 0x7dd3fc,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: 0.84,
        })
      );
      stream.position.set(-0.065, 0.588, 0.155);
      stream.visible = false;
      stream.userData.noCastShadow = true;
      inner.add(stream);

      // Returned Cup sitting neatly in the left-side return tray after drinking
      const returnedCup = new THREE.Group();
      returnedCup.position.set(-0.248, 0.528, 0.04);
      const rCupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.074, 12), cupMat);
      const rCupRim = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.004, 6, 14), cupRimMat);
      rCupRim.rotation.x = Math.PI / 2;
      rCupRim.position.y = -0.036;
      returnedCup.add(rCupMesh, rCupRim);
      returnedCup.visible = false;
      inner.add(returnedCup);

      outer.userData.waterCooler = {
        alcoveCup,
        alcoveWater,
        stream,
        returnedCup,
        bubble,
      } as WaterCoolerRigMeta;
      // True adult-proportional commercial floor water dispenser height (~0.93m cabinet, ~1.51m top of 5-gal jug!)
      inner.scale.setScalar(1.04);
      break;
    }

    case 'med_cabinet': {
      const glbMedCab = glbRegistry.cloneNormalized('furn_med_cabinet', {
        maxFootprint: { w: 0.74, d: 0.5 },
        targetHeight: 1.42,
      });
      if (glbMedCab) {
        inner.add(glbMedCab);
      } else {
        outer.userData.usesFallbackGlb = true;
        // Procedural composite glass-door medical supply cabinet
        box(0.7, 0.08, 0.42, darkSlate, 0, 0.04, 0);
        box(0.72, 1.32, 0.44, whiteBody, 0, 0.74, -0.01);
        box(0.66, 0.04, 0.4, silverMetal, 0, 1.41, -0.01);
        for (const sy of [0.46, 0.78, 1.08]) {
          box(0.64, 0.02, 0.34, silverMetal, 0, sy, 0.01);
        }
        for (const dx of [-0.165, 0.165]) {
          box(0.31, 0.88, 0.026, frostGlassMat, dx, 0.92, 0.215).userData.noCastShadow = true;
          box(0.018, 0.14, 0.024, silverMetal, dx > 0 ? dx - 0.1 : dx + 0.1, 0.92, 0.235);
        }
        // Subtle teal medical cross emblem
        box(0.09, 0.026, 0.014, cyanAccent, 0, 1.24, 0.22);
        box(0.026, 0.09, 0.014, cyanAccent, 0, 1.24, 0.22);
      }
      break;
    }

    case 'file_cabinet': {
      // Full adult-proportional tall clinical archive cabinet (1.82m tall!) with dense medical binders & archival boxes
      const targetCabH = 1.82;
      const glbScaleY = targetCabH / 1.24;
      const glbShelf = glbRegistry.cloneNormalized('furn_bookshelf', {
        maxFootprint: { w: 0.94, d: 0.62 },
        targetHeight: targetCabH,
      });
      const binderPalette = [
        0x0284c7, // clinical cyan
        0x0d9488, // medical teal
        0x2563eb, // royal blue
        0xd97706, // manila amber
        0x475569, // archival slate
        0xdc2626, // urgent triage red
        0x059669, // emerald chart
      ];
      const binderMats = binderPalette.map((col) => makeMat({ color: col, roughness: 0.44 }));
      const manilaMat = makeMat({ color: 0xe7d2a8, roughness: 0.62 });
      const labelMat = makeMat({ color: 0xf8fafc, roughness: 0.3 });

      const populateShelfRow = (yBase: number, rowIdx: number, maxW = 0.78, depth = 0.23) => {
        if (rowIdx === 0) {
          // Bottom shelf: large archival storage boxes with recessed pull handles
          const boxColors = [0x0b3d91, 0x334155, 0x0284c7];
          for (let bx = 0; bx < 3; bx++) {
            const boxX = -0.245 + bx * 0.245;
            const bMat = makeMat({ color: boxColors[bx], roughness: 0.54 });
            bevelBox(0.22, 0.195, depth * 0.94, 0.01, 0.005, bMat, boxX, yBase + 0.098, 0.005);
            box(0.23, 0.036, depth * 0.98, makeMat({ color: 0xe2e8f0, roughness: 0.46 }), boxX, yBase + 0.186, 0.005).userData.noCastShadow = true;
            box(0.08, 0.032, 0.01, labelMat, boxX, yBase + 0.13, depth * 0.49).userData.noCastShadow = true;
            box(0.044, 0.016, 0.012, darkSlate, boxX, yBase + 0.078, depth * 0.49).userData.noCastShadow = true;
          }
          return;
        }
        // Vertical ring binders with metallic spine pull rings + horizontal chart stacks
        let cursorX = -maxW * 0.5 + 0.042;
        const binderCount = rowIdx % 2 === 0 ? 8 : 7;
        for (let bi = 0; bi < binderCount; bi++) {
          const bw = 0.052 + ((bi + rowIdx) % 3) * 0.01;
          const bh = 0.19 + ((bi * 3 + rowIdx) % 4) * 0.011;
          if (cursorX + bw * 0.5 > maxW * 0.24) break;
          const mat = binderMats[(bi + rowIdx * 2) % binderMats.length];
          const b = bevelBox(bw, bh, depth, 0.005, 0.002, mat, cursorX, yBase + bh * 0.5, 0.005);
          const labelF = box(bw * 0.68, 0.04, 0.006, labelMat, cursorX, yBase + bh * 0.68, depth * 0.5 + 0.006);
          labelF.userData.noCastShadow = true;
          const labelB = box(bw * 0.68, 0.04, 0.006, labelMat, cursorX, yBase + bh * 0.68, -depth * 0.5 - 0.001);
          labelB.userData.noCastShadow = true;
          const ring = cyl(0.009, 0.009, 0.007, silverMetal, cursorX, yBase + bh * 0.24, depth * 0.5 + 0.006);
          ring.rotation.x = Math.PI / 2;
          ring.userData.noCastShadow = true;
          const pages = box(bw * 0.72, 0.01, depth * 0.86, labelMat, cursorX, yBase + bh + 0.001, 0.005);
          pages.userData.noCastShadow = true;
          b.castShadow = false;
          cursorX += bw + 0.01;
        }

        // Right-hand horizontal stack of flat patient chart folders with stepped index tabs
        const stackCount = 3 + (rowIdx % 2);
        const stackX = maxW * 0.34;
        for (let si = 0; si < stackCount; si++) {
          const fy = yBase + 0.016 + si * 0.032;
          const fMat = si % 2 === 0 ? manilaMat : binderMats[(rowIdx + si) % binderMats.length];
          const folder = box(0.21, 0.024, depth * 0.92, fMat, stackX, fy, 0.005);
          folder.rotation.y = (si % 2 === 0 ? 1 : -1) * 0.05;
          folder.castShadow = false;
          const sheet = box(0.195, 0.008, depth * 0.86, labelMat, stackX, fy + 0.012, 0.005);
          sheet.rotation.y = folder.rotation.y;
          sheet.userData.noCastShadow = true;
        }
      };

      const glbShelfYs = [0.186, 0.361, 0.536, 0.712, 0.887, 1.062].map((y) => y * glbScaleY);
      if (glbShelf) {
        inner.add(glbShelf);
      } else {
        outer.userData.usesFallbackGlb = true;
        const shelfFrameMat = makeMat({ color: 0x334155, roughness: 0.36, metalness: 0.44 });
        const shelfPlankMat = makeMat({ color: 0xe6edf5, roughness: 0.42, metalness: 0.12 });
        bevelBox(0.90, 0.085, 0.34, 0.014, 0.006, darkSlate, 0, 0.042, 0);
        for (const sx of [-0.43, 0.43]) {
          bevelBox(0.042, 1.80, 0.34, 0.01, 0.005, shelfFrameMat, sx, 0.90, 0);
          box(0.015, 1.78, 0.016, silverMetal, sx, 0.90, 0.17).userData.noCastShadow = true;
        }
        box(0.88, 1.78, 0.022, shelfFrameMat, 0, 0.90, -0.158);
        for (const sy of glbShelfYs) {
          box(0.83, 0.024, 0.32, shelfPlankMat, 0, sy - 0.012, 0);
          box(0.83, 0.014, 0.012, silverMetal, 0, sy - 0.012, 0.162).userData.noCastShadow = true;
        }
        bevelBox(0.94, 0.036, 0.36, 0.012, 0.006, shelfFrameMat, 0, 1.812, 0);
        box(0.32, 0.026, 0.016, makeMat({ color: 0x1d63ed, roughness: 0.32 }), -0.20, 1.814, 0.178).userData.noCastShadow = true;
      }

      glbShelfYs.forEach((sy, idx) => populateShelfRow(sy, idx, 0.76, 0.22));
      // Top active dual-tier archive inbox + clipboard
      bevelBox(0.30, 0.056, 0.22, 0.01, 0.004, darkSlate, 0.20, targetCabH + 0.028, 0);
      box(0.26, 0.03, 0.19, binderMats[0], 0.20, targetCabH + 0.058, 0);
      box(0.24, 0.016, 0.17, labelMat, 0.20, targetCabH + 0.075, 0).userData.noCastShadow = true;
      const topBoard = box(0.21, 0.016, 0.16, makeMat({ color: 0x926139, roughness: 0.58 }), -0.20, targetCabH + 0.012, 0.01);
      topBoard.rotation.y = 0.22;
      box(0.18, 0.008, 0.13, labelMat, -0.20, targetCabH + 0.022, 0.01).userData.noCastShadow = true;
      break;
    }

    case 'wheelchair_bay': {
      const glbChair = glbRegistry.cloneNormalized('furn_wheelchair', {
        maxFootprint: { w: 0.66, d: 0.66 },
        targetHeight: 0.75,
      });
      if (glbChair) {
        inner.add(glbChair);
      } else {
        outer.userData.usesFallbackGlb = true;
        // Procedural composite clinical transport wheelchair
        for (const wx of [-0.26, 0.26]) {
          const bigWheel = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 8, 20), blackRubber);
          bigWheel.userData.sharedGlbMat = true;
          bigWheel.rotation.y = Math.PI / 2;
          bigWheel.position.set(wx, 0.22, -0.06);
          inner.add(bigWheel);
          const pushRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.008, 6, 16), silverMetal);
          pushRim.userData.sharedGlbMat = true;
          pushRim.rotation.y = Math.PI / 2;
          pushRim.position.set(wx > 0 ? wx + 0.022 : wx - 0.022, 0.22, -0.06);
          inner.add(pushRim);
          const caster = cyl(0.055, 0.055, 0.024, blackRubber, wx * 0.85, 0.056, 0.24);
          caster.rotation.z = Math.PI / 2;
          // Vertical push handles + armrest frame
          cyl(0.016, 0.016, 0.52, silverMetal, wx * 0.85, 0.48, -0.2);
          cyl(0.02, 0.02, 0.09, blackRubber, wx * 0.85, 0.74, -0.24);
          box(0.036, 0.036, 0.36, darkSlate, wx * 0.88, 0.54, -0.02);
          box(0.026, 0.016, 0.14, silverMetal, wx * 0.72, 0.14, 0.26);
        }
        box(0.42, 0.045, 0.38, blueUpholstery, 0, 0.36, 0.0);
        box(0.42, 0.34, 0.045, blueUpholstery, 0, 0.56, -0.18);
      }
      break;
    }

    case 'doctor_stool': {
      // Upgraded clinical ergonomic swivel stool: chrome footrest ring, gas-lift lever, twin-wheel casters & contoured cushion
      const chromeMat = makeMat({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 });
      const stoolFabMat = makeMat({
        color: 0x0c5b82,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.007,
        roughness: 0.48,
        metalness: 0.05,
      });
      cyl(0.042, 0.046, 0.048, chromeMat, 0, 0.075, 0);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const arm = bevelBox(0.032, 0.024, 0.23, 0.008, 0.004, chromeMat, Math.sin(ang) * 0.12, 0.068, Math.cos(ang) * 0.12);
        arm.rotation.y = ang;
        cyl(0.01, 0.01, 0.024, darkSlate, Math.sin(ang) * 0.22, 0.042, Math.cos(ang) * 0.22);
        const wheel = cyl(0.024, 0.024, 0.03, blackRubber, Math.sin(ang) * 0.22, 0.024, Math.cos(ang) * 0.22);
        wheel.rotation.z = Math.PI / 2;
        wheel.rotation.y = ang;
      }
      // Chrome circular footrest ring + 3 radial struts
      const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.011, 8, 24), chromeMat);
      footRing.rotation.x = Math.PI / 2;
      footRing.position.y = 0.19;
      inner.add(footRing);
      for (let si = 0; si < 3; si++) {
        const sa = (si / 3) * Math.PI * 2;
        const spoke = box(0.016, 0.014, 0.185, chromeMat, Math.sin(sa) * 0.09, 0.19, Math.cos(sa) * 0.09);
        spoke.rotation.y = sa;
      }
      cyl(0.03, 0.036, 0.22, darkSlate, 0, 0.19, 0);
      cyl(0.022, 0.022, 0.20, chromeMat, 0, 0.36, 0);
      // Pneumatic height lever under seat
      box(0.11, 0.012, 0.022, darkSlate, 0.12, 0.435, 0.02).rotation.z = -0.14;
      cyl(0.205, 0.205, 0.026, darkSlate, 0, 0.448, 0);
      cyl(0.198, 0.192, 0.088, stoolFabMat, 0, 0.492, 0);
      const seatTop = new THREE.Mesh(new THREE.SphereGeometry(0.198, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.35), stoolFabMat);
      seatTop.scale.set(1, 0.18, 1);
      seatTop.position.y = 0.516;
      inner.add(seatTop);
      // Contoured lumbar backrest bar + curved cushion
      box(0.038, 0.27, 0.024, chromeMat, 0, 0.585, -0.20);
      bevelBox(0.32, 0.145, 0.056, 0.03, 0.01, stoolFabMat, 0, 0.725, -0.185);
      inner.scale.setScalar(0.92);
      break;
    }

    case 'corner_desk': {
      // Raise corner desk to ergonomic 0.74m desk height (was 0.64m!)
      const glbCorner = glbRegistry.cloneNormalized('furn_desk_corner', {
        maxFootprint: { w: 1.76, d: 0.88 },
        targetHeight: 0.74,
      });
      if (glbCorner) {
        inner.add(glbCorner);
      } else {
        outer.userData.usesFallbackGlb = true;
        bevelBox(1.70, 0.045, 0.60, 0.02, 0.008, woodMat, 0, 0.715, -0.1);
        bevelBox(0.58, 0.045, 0.84, 0.02, 0.008, woodMat, -0.55, 0.715, 0.01);
        for (const [lx, lz] of [[-0.80, -0.35], [0.80, -0.35], [-0.80, 0.37], [0.80, 0.17]]) {
          cyl(0.024, 0.02, 0.70, silverMetal, lx, 0.35, lz);
        }
        bevelBox(0.40, 0.58, 0.46, 0.014, 0.006, darkSlate, 0.56, 0.35, -0.1);
      }
      const mon = glbRegistry.cloneNormalized('furn_monitor', {
        targetHeight: 0.31,
        rotY: Math.PI,
      });
      if (mon) {
        mon.position.set(0.22, 0.725, -0.15);
        inner.add(mon);
      } else {
        outer.userData.usesFallbackGlb = true;
        box(0.16, 0.016, 0.12, darkSlate, 0.22, 0.74, -0.15);
        box(0.032, 0.08, 0.026, silverMetal, 0.22, 0.78, -0.15);
        box(0.38, 0.23, 0.022, darkSlate, 0.22, 0.89, -0.15);
        box(0.35, 0.195, 0.01, receptionScreenMat, 0.22, 0.89, -0.138).userData.noCastShadow = true;
      }
      break;
    }

    // ================ CLINICAL EQUIPMENT (REALISTIC MULTI-PART MODELS) ================

    case 'tens_unit': {
      // Clinical 4-Channel TENS / IFC Combo Cart with twin chrome rails, coiled lead cables & adhesive pads
      for (const lx of [-0.19, 0.19]) {
        for (const lz of [-0.18, 0.18]) {
          cyl(0.036, 0.036, 0.055, blackRubber, lx, 0.028, lz);
          box(0.032, 0.035, 0.045, silverMetal, lx, 0.055, lz);
        }
      }
      box(0.46, 0.05, 0.44, silverMetal, 0, 0.08, 0);
      // Twin brushed-chrome side uprights + mid wire electrode basket + rear push handle
      cyl(0.02, 0.02, 0.78, silverMetal, -0.18, 0.47, -0.09);
      cyl(0.02, 0.02, 0.78, silverMetal, 0.18, 0.47, -0.09);
      box(0.36, 0.04, 0.28, silverMetal, 0, 0.4, 0.02);
      box(0.32, 0.06, 0.22, blueUpholstery, 0, 0.45, 0.02);
      cyl(0.014, 0.014, 0.38, darkSlate, 0, 0.85, -0.22).rotation.z = Math.PI / 2;
      // Top medical TENS/IFC generator console deck + sloped housing + glowing multi-channel waveform LCD
      box(0.45, 0.055, 0.42, whiteBody, 0, 0.84, 0);
      const body = box(0.39, 0.17, 0.31, whiteBody, 0, 0.94, 0);
      body.rotation.x = 0.24;
      const scrMat = makeMat({
        map: textures.ecgScreen,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.48,
        roughness: 0.2,
      });
      const lcd = box(0.29, 0.12, 0.02, scrMat, 0, 1.0, 0.08);
      lcd.rotation.x = -0.58;
      lcd.userData.noCastShadow = true;
      // 4 Channel intensity encoders + red/black output banana jacks
      for (let ki = 0; ki < 4; ki++) {
        const kx = -0.11 + ki * 0.074;
        cyl(0.023, 0.025, 0.032, cyanAccent, kx, 0.92, 0.14);
        cyl(0.011, 0.011, 0.025, ki % 2 === 0 ? redAccent : blackRubber, kx, 0.87, 0.185).rotation.x = Math.PI / 2;
      }
      // Side cable tree + realistic curved dual-channel lead cables + 4 hydrogel electrode pads
      box(0.05, 0.025, 0.18, silverMetal, 0.23, 0.84, 0);
      tube([[0.12, 0.87, 0.18], [0.24, 0.78, 0.12], [0.25, 0.58, 0.04], [0.22, 0.72, -0.04]], 0.009, blackRubber);
      tube([[-0.11, 0.87, 0.18], [-0.23, 0.78, 0.1], [-0.24, 0.62, 0.02], [-0.21, 0.74, -0.05]], 0.009, redAccent);
      box(0.02, 0.09, 0.075, whiteBody, -0.23, 0.75, 0.06);
      box(0.02, 0.09, 0.075, cyanAccent, -0.23, 0.75, -0.05);
      inner.scale.setScalar(0.8);
      break;
    }

    case 'ultrasound_unit': {
      // Sculpted Diagnostic/Therapeutic Ultrasound Workstation with Dual Transducer Wands & Aquasonic Gel Bottle
      for (const lx of [-0.21, 0.21]) {
        for (const lz of [-0.2, 0.2]) {
          cyl(0.038, 0.038, 0.06, blackRubber, lx, 0.03, lz);
        }
      }
      box(0.5, 0.055, 0.48, darkSlate, 0, 0.085, 0);
      box(0.4, 0.68, 0.36, whiteBody, 0, 0.44, -0.01);
      // Lower supply drawers + brushed aluminum pull handles + ventilation grille
      box(0.34, 0.18, 0.03, cyanAccent, 0, 0.31, 0.175);
      box(0.34, 0.14, 0.03, makeMat({ color: 0xe2e8f0, roughness: 0.42 }), 0, 0.51, 0.175);
      box(0.13, 0.02, 0.025, silverMetal, 0, 0.33, 0.195);
      box(0.13, 0.02, 0.025, silverMetal, 0, 0.53, 0.195);
      box(0.45, 0.055, 0.42, silverMetal, 0, 0.8, 0);
      // Angled 1/3 MHz Ultrasound Console Head + crisp waveform screen + start/intensity dial
      const head = box(0.41, 0.27, 0.16, darkSlate, 0, 0.96, -0.04);
      head.rotation.x = -0.34;
      const scrMat = makeMat({
        map: textures.ecgScreen,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.48,
        roughness: 0.2,
      });
      const scr = box(0.33, 0.18, 0.02, scrMat, 0, 0.98, 0.035);
      scr.rotation.x = -0.34;
      scr.userData.noCastShadow = true;
      cyl(0.026, 0.028, 0.03, silverMetal, 0.13, 0.85, 0.14);
      cyl(0.018, 0.018, 0.024, emeraldAccent, -0.12, 0.85, 0.14);
      // Right gel warmer holster + iconic translucent-blue Aquasonic gel bottle
      box(0.09, 0.08, 0.1, silverMetal, 0.24, 0.78, 0.04);
      cyl(0.042, 0.042, 0.18, makeMat({ color: 0x0284c7, roughness: 0.26 }), 0.24, 0.89, 0.04);
      cyl(0.008, 0.025, 0.055, whiteBody, 0.24, 1.0, 0.04);
      // Left probe cradle + curved ergonomic 5cm² stainless transducer wand + coiled probe cable
      box(0.08, 0.06, 0.09, darkSlate, -0.23, 0.81, 0.04);
      const handle = cyl(0.018, 0.022, 0.19, whiteBody, -0.23, 0.92, 0.04);
      handle.rotation.z = 0.22;
      const headDisc = cyl(0.044, 0.036, 0.036, silverMetal, -0.26, 1.01, 0.05);
      headDisc.rotation.z = Math.PI / 2 - 0.35;
      tube([[-0.22, 0.83, 0.04], [-0.27, 0.65, 0.06], [-0.25, 0.52, -0.02], [-0.18, 0.72, -0.04]], 0.011, darkSlate);
      inner.scale.setScalar(0.8);
      break;
    }

    case 'laser_hilt': {
      // High-Intensity Class IV Laser Therapy (HILT) Tower with optical fiber cable, handpiece & laser goggles
      for (const lx of [-0.21, 0.21]) {
        for (const lz of [-0.21, 0.21]) {
          cyl(0.04, 0.04, 0.06, blackRubber, lx, 0.03, lz);
        }
      }
      box(0.5, 0.06, 0.5, darkSlate, 0, 0.085, 0);
      box(0.42, 0.72, 0.38, whiteBody, 0, 0.47, 0);
      box(0.44, 0.055, 0.4, amberAccent, 0, 0.79, 0);
      box(0.08, 0.62, 0.4, cyanAccent, 0, 0.45, 0.01);
      // Side cooling louvers
      for (let vy = 0.22; vy <= 0.44; vy += 0.065) {
        box(0.44, 0.018, 0.24, darkSlate, 0, vy, -0.02);
      }
      // Wide touchscreen clinical protocol interface
      const panel = box(0.42, 0.32, 0.12, darkSlate, 0, 0.98, 0.02);
      panel.rotation.x = -0.45;
      const scrMat = makeMat({
        map: textures.ecgScreen,
        emissive: 0xef4444,
        emissiveIntensity: 0.4,
        roughness: 0.2,
      });
      const scr = box(0.35, 0.22, 0.02, scrMat, 0, 1.0, 0.075);
      scr.rotation.x = -0.45;
      scr.userData.noCastShadow = true;
      // Red E-stop mushroom switch + key lock + flexible armored optical fiber conduit
      cyl(0.028, 0.028, 0.028, redAccent, 0.14, 0.85, 0.14);
      cyl(0.015, 0.015, 0.035, silverMetal, 0.06, 0.85, 0.15);
      cyl(0.014, 0.016, 0.54, silverMetal, -0.17, 1.08, -0.06);
      tube([[-0.17, 1.33, -0.06], [-0.08, 1.44, -0.01], [0.04, 1.35, 0.05], [0.09, 1.24, 0.06]], 0.013, blackRubber);
      const laserWand = cyl(0.022, 0.016, 0.22, silverMetal, 0.09, 1.18, 0.06);
      laserWand.rotation.z = 0.48;
      // Glowing red aiming beam lens tip + pair of green Class-IV laser safety eyewear
      const tipGlow = cyl(0.012, 0.012, 0.02, makeMat({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 }), 0.14, 1.09, 0.06);
      tipGlow.userData.noCastShadow = true;
      box(0.14, 0.045, 0.06, emeraldAccent, -0.16, 0.84, 0.13);
      inner.scale.setScalar(0.79);
      break;
    }

    case 'swd_unit': {
      // Shortwave Diathermy (27.12 MHz SWD) Mobile Generator + Twin Articulated Coaxial Arm & Drum Electrode
      for (const lx of [-0.21, 0.21]) {
        for (const lz of [-0.2, 0.2]) {
          cyl(0.038, 0.038, 0.06, blackRubber, lx, 0.03, lz);
        }
      }
      box(0.5, 0.06, 0.48, silverMetal, 0, 0.085, 0);
      box(0.42, 0.72, 0.4, whiteBody, 0, 0.47, 0);
      box(0.34, 0.24, 0.025, makeMat({ color: 0xcbd5e1, roughness: 0.46 }), 0, 0.36, 0.2);
      const fascia = box(0.4, 0.22, 0.34, darkSlate, 0, 0.88, 0.02);
      fascia.rotation.x = 0.28;
      const meter = box(
        0.26,
        0.1,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.45 }),
        0,
        0.95,
        0.1
      );
      meter.rotation.x = -0.5;
      meter.userData.noCastShadow = true;
      cyl(0.028, 0.03, 0.032, cyanAccent, -0.11, 0.9, 0.14);
      cyl(0.028, 0.03, 0.032, cyanAccent, 0.11, 0.9, 0.14);
      // Articulated spring-balanced boom + heavy coaxial RF cables + large circular SWD drum cap
      cyl(0.022, 0.026, 0.56, silverMetal, -0.14, 1.18, -0.1);
      cyl(0.038, 0.038, 0.05, darkSlate, -0.14, 1.44, -0.09);
      const boom = box(0.46, 0.035, 0.035, silverMetal, 0.04, 1.44, -0.02);
      boom.rotation.z = 0.15;
      cyl(0.02, 0.02, 0.18, darkSlate, 0.24, 1.38, 0.04);
      tube([[-0.08, 0.84, -0.14], [-0.18, 1.12, -0.16], [0.02, 1.42, -0.08], [0.22, 1.32, 0.02]], 0.013, blackRubber);
      cyl(0.17, 0.17, 0.075, whiteBody, 0.24, 1.26, 0.04);
      cyl(0.15, 0.15, 0.022, blueUpholstery, 0.24, 1.22, 0.04);
      inner.scale.setScalar(0.81);
      break;
    }

    case 'shockwave_eswt': {
      // Radial Shockwave Therapy (ESWT) Compressor Cart + Ballistic Pistol Applicator & Titanium Tips Rack
      for (const lx of [-0.21, 0.21]) {
        for (const lz of [-0.2, 0.2]) {
          cyl(0.038, 0.038, 0.06, blackRubber, lx, 0.03, lz);
        }
      }
      box(0.5, 0.06, 0.48, silverMetal, 0, 0.085, 0);
      box(0.42, 0.7, 0.4, whiteBody, 0, 0.46, 0);
      for (let vy = 0.18; vy <= 0.38; vy += 0.06) {
        box(0.32, 0.02, 0.03, darkSlate, 0, vy, 0.2);
      }
      // Integrated water-trap pressure gauge on rear/side
      cyl(0.038, 0.038, 0.025, silverMetal, -0.14, 0.56, 0.205).rotation.x = Math.PI / 2;
      const scrFrame = box(0.4, 0.26, 0.12, darkSlate, 0, 0.96, 0.02);
      scrFrame.rotation.x = -0.4;
      const scr = box(
        0.34,
        0.19,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0x0ea5e9, emissiveIntensity: 0.48 }),
        0,
        0.97,
        0.07
      );
      scr.rotation.x = -0.4;
      scr.userData.noCastShadow = true;
      // Silver transmitter head tray (6mm, 15mm, 20mm D-Actor tips)
      box(0.28, 0.03, 0.14, silverMetal, -0.02, 0.82, -0.11);
      for (const tx of [-0.08, 0, 0.08]) {
        cyl(0.02, 0.018, 0.05, silverMetal, tx, 0.85, -0.11);
      }
      // Ballistic pistol handpiece holstered + continuous braided pneumatic hose connecting chassis -> grip
      box(0.08, 0.1, 0.09, darkSlate, 0.24, 0.78, 0.05);
      const barrel = cyl(0.028, 0.022, 0.28, silverMetal, 0.26, 0.9, 0.08);
      barrel.rotation.x = 0.8;
      cyl(0.032, 0.032, 0.04, blueUpholstery, 0.26, 0.99, 0.17).rotation.x = 0.8;
      const grip = box(0.04, 0.15, 0.06, darkSlate, 0.26, 0.8, 0.04);
      grip.rotation.x = -0.25;
      tube([[0.18, 0.52, 0.08], [0.29, 0.44, 0.06], [0.3, 0.6, 0.02], [0.26, 0.74, 0.03]], 0.015, blackRubber);
      inner.scale.setScalar(0.81);
      break;
    }

    case 'traction_table': {
      // Split-Section Spinal Decompression Plinth + Motorized Head/Lumbar Traction Tower (top strictly y = 0.520)
      const trSteel = new THREE.MeshStandardMaterial({
        color: 0xe6ecf2,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.0025,
        roughness: 0.28,
        metalness: 0.24,
      });
      const trSlate = new THREE.MeshStandardMaterial({
        color: 0x263547,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.003,
        roughness: 0.38,
        metalness: 0.24,
      });
      const trChrome = new THREE.MeshStandardMaterial({
        color: 0xd4dde8,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.002,
        roughness: 0.16,
        metalness: 0.88,
        envMapIntensity: 0.96,
      });
      const trVinyl = new THREE.MeshStandardMaterial({
        color: 0x165e7a,
        bumpMap: textures.leatherBump,
        bumpScale: 0.0085,
        roughness: 0.40,
        metalness: 0.03,
      });
      const trBorder = new THREE.MeshStandardMaterial({
        color: 0x0e4459,
        bumpMap: textures.leatherBump,
        bumpScale: 0.006,
        roughness: 0.52,
        metalness: 0.05,
      });
      const trPillow = new THREE.MeshStandardMaterial({
        color: 0xeaf4f8,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.007,
        roughness: 0.62,
      });

      // 1. Heavy steel H-frame base + 4 locking clinical casters
      for (const bz of [-0.25, 0.25]) {
        bevelBox(1.44, 0.044, 0.074, 0.016, 0.005, trSteel, -0.04, 0.115, bz);
      }
      for (const cxPos of [-0.66, 0.60]) {
        bevelBox(0.084, 0.05, 0.56, 0.018, 0.005, trSteel, cxPos, 0.118, 0);
        for (const czPos of [-0.28, 0.28]) {
          smoothCyl(0.02, 0.024, 0.034, trChrome, cxPos, 0.084, czPos, 18);
          const wheel = smoothCyl(0.044, 0.044, 0.032, blackRubber, cxPos, 0.044, czPos, 22);
          wheel.rotation.x = Math.PI / 2;
          const hub = smoothCyl(0.022, 0.022, 0.035, trChrome, cxPos, 0.044, czPos, 18);
          hub.rotation.x = Math.PI / 2;
          hub.userData.noCastShadow = true;
          const brake = bevelBox(
            0.032,
            0.012,
            0.016,
            0.004,
            0.002,
            cxPos > 0 ? emeraldAccent : redAccent,
            cxPos + (cxPos > 0 ? 0.04 : -0.04),
            0.084,
            czPos
          );
          brake.rotation.z = cxPos > 0 ? -0.25 : 0.25;
          brake.userData.noCastShadow = true;
        }
      }

      // 2. X-scissor elevation arms + central hydraulic actuator piston
      for (const sz of [-0.15, 0.15]) {
        const s1 = bevelBox(0.74, 0.038, 0.038, 0.012, 0.004, trSlate, -0.04, 0.248, sz);
        s1.rotation.z = 0.34;
        const s2 = bevelBox(0.74, 0.038, 0.038, 0.012, 0.004, trChrome, -0.04, 0.248, sz);
        s2.rotation.z = -0.34;
      }
      const trActuator = smoothCyl(0.026, 0.03, 0.22, trSlate, -0.14, 0.23, 0, 18);
      trActuator.rotation.z = -0.65;
      const trPiston = smoothCyl(0.016, 0.016, 0.24, trChrome, 0.02, 0.29, 0, 16);
      trPiston.rotation.z = -0.65;

      // 3. Upper perimeter steel carriage & stainless friction-free rolling decompression rails
      bevelBox(1.56, 0.044, 0.72, 0.032, 0.006, trSteel, -0.03, 0.394, 0);
      bevelBox(1.46, 0.022, 0.66, 0.026, 0.004, trSlate, -0.03, 0.368, 0);
      for (const rz of [-0.24, 0.24]) {
        const glideRail = smoothCyl(0.013, 0.013, 0.76, trChrome, 0.18, 0.422, rz, 18);
        glideRail.rotation.z = Math.PI / 2;
        glideRail.userData.noCastShadow = true;
      }

      // 4. Rolling Split-Section Antimicrobial Vinyl Plinth (top strictly y = 0.520)
      bevelBox(1.36, 0.022, 0.70, 0.03, 0.004, trBorder, -0.08, 0.428, 0);
      // Thoracic/head deck (-X): x = -0.43, w = 0.64 -> ends at -0.11; top = 0.475 + 0.045 = 0.520
      bevelBox(0.64, 0.09, 0.68, 0.038, 0.014, trVinyl, -0.43, 0.475, 0);
      // Edge bolsters along fixed thoracic section
      for (const mz of [-0.336, 0.336]) {
        const bThor = smoothCyl(0.022, 0.022, 0.60, trVinyl, -0.43, 0.502, mz, 18);
        bThor.rotation.z = Math.PI / 2;
        bThor.userData.receiveOnly = true;
      }
      for (const cz of [-0.36, 0.36]) {
        bevelBox(0.18, 0.024, 0.024, 0.006, 0.003, trChrome, -0.08, 0.42, cz).userData.noCastShadow = true;
      }

      // Moving lumbar decompression carriage (+X): grouped so lumbar split slides outward under spinal traction!
      const trLumbarSlide = new THREE.Group();
      inner.add(trLumbarSlide);
      const lumbDeck = bevelBox(0.62, 0.09, 0.68, 0.038, 0.014, trVinyl, 0.23, 0.475, 0);
      trLumbarSlide.add(lumbDeck);
      for (const mz of [-0.336, 0.336]) {
        const bLumb = smoothCyl(0.022, 0.022, 0.58, trVinyl, 0.23, 0.502, mz, 18);
        bLumb.rotation.z = Math.PI / 2;
        bLumb.userData.receiveOnly = true;
        const cleat = bevelBox(0.08, 0.022, 0.028, 0.005, 0.003, cyanAccent, 0.22, 0.42, mz > 0 ? 0.36 : -0.36);
        cleat.userData.noCastShadow = true;
        trLumbarSlide.add(bLumb, cleat);
      }

      // Contoured cervical pillow at -X (-0.61) & half-moon orthopedic knee bolster inside sliding lumbar deck
      const tPillow = bevelBox(0.22, 0.044, 0.42, 0.05, 0.014, trPillow, -0.61, 0.544, 0);
      tPillow.userData.receiveOnly = true;
      const bolster = smoothCyl(0.06, 0.06, 0.48, cyanAccent, 0.44, 0.548, 0, 24);
      bolster.rotation.x = Math.PI / 2;
      bolster.userData.receiveOnly = true;
      trLumbarSlide.add(bolster);

      // 5. Motorized Foot Traction Console Tower (+0.74) with Digital Screen, Winch, Cables & Spreader Bar
      bevelBox(0.22, 0.78, 0.44, 0.024, 0.007, whiteBody, 0.74, 0.78, 0);
      bevelBox(0.06, 0.74, 0.38, 0.016, 0.005, trSlate, 0.83, 0.78, 0);
      bevelBox(0.24, 0.046, 0.46, 0.02, 0.006, cyanAccent, 0.74, 1.18, 0);

      const trLedMat = makeMat({
        map: textures.ecgScreen,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.48,
      });
      const consoleHead = bevelBox(0.14, 0.24, 0.36, 0.018, 0.005, trSlate, 0.65, 1.04, 0);
      consoleHead.rotation.z = 0.22;
      consoleHead.userData.isTractionConsole = true;
      consoleHead.userData.isDeviceScreen = true;
      const fScreen = box(0.02, 0.18, 0.29, trLedMat, 0.59, 1.05, 0);
      fScreen.rotation.z = 0.22;
      fScreen.userData.noCastShadow = true;
      fScreen.userData.isTractionConsole = true;
      fScreen.userData.isDeviceScreen = true;
      const trHitProxy = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.42, 0.42),
        new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
      );
      trHitProxy.position.set(0.66, 1.0, 0);
      trHitProxy.userData.noCastShadow = true;
      trHitProxy.userData.isTractionConsole = true;
      trHitProxy.userData.isDeviceScreen = true;
      inner.add(trHitProxy);

      // Rotary tension knob + E-stop button on tower front
      smoothCyl(0.022, 0.024, 0.024, trChrome, 0.62, 0.88, -0.09, 16).rotation.z = Math.PI / 2;
      smoothCyl(0.02, 0.02, 0.022, redAccent, 0.62, 0.88, 0.09, 16).rotation.z = Math.PI / 2;

      // Motorized winch spool + twin braided steel cables + sculpted spreader bar
      const winchDrum = smoothCyl(0.048, 0.048, 0.14, trChrome, 0.61, 0.72, 0, 20);
      winchDrum.rotation.z = Math.PI / 2;
      bevelBox(0.04, 0.04, 0.34, 0.012, 0.004, trSlate, 0.49, 0.63, 0);
      for (const cz of [-0.08, 0.08]) {
        tube([[0.61, 0.72, cz * 0.4], [0.55, 0.67, cz * 0.8], [0.49, 0.63, cz]], 0.006, blackRubber, 6);
      }

      // Tethered patient safety release switch clipped neatly to tower side
      tube([[0.70, 0.68, 0.22], [0.64, 0.50, 0.34], [0.56, 0.56, 0.34]], 0.007, blackRubber, 8);
      bevelBox(0.075, 0.036, 0.036, 0.008, 0.004, trSlate, 0.55, 0.56, 0.34);
      smoothCyl(0.012, 0.012, 0.018, redAccent, 0.55, 0.582, 0.34, 14).userData.noCastShadow = true;

      outer.userData.tractionRig = {
        lumbarSlideGroup: trLumbarSlide,
        winchDrum,
        ledMat: trLedMat,
        consoleAnchor: consoleHead,
        currentSlideX: 0,
      } as TractionTableRigMeta;
      break;
    }

    case 'cpm_device': {
      // Continuous Passive Motion (CPM) Knee Sled with actuator screw, thigh/calf troughs & tethered pendant
      box(0.86, 0.06, 0.42, whiteBody, 0, 0.04, 0);
      for (const rz of [-0.14, 0.14]) {
        const rail = cyl(0.016, 0.016, 0.78, silverMetal, 0, 0.11, rz);
        rail.rotation.z = Math.PI / 2;
      }
      cyl(0.012, 0.012, 0.72, darkSlate, 0, 0.11, 0).rotation.z = Math.PI / 2;
      box(0.22, 0.24, 0.36, darkSlate, 0.32, 0.18, 0);
      const angleScr = box(
        0.13,
        0.08,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.44 }),
        0.32,
        0.24,
        0.185
      );
      angleScr.userData.noCastShadow = true;
      for (const lz of [-0.15, 0.15]) {
        const thighFrame = box(0.36, 0.03, 0.03, silverMetal, -0.18, 0.28, lz);
        thighFrame.rotation.z = 0.52;
        const calfFrame = box(0.38, 0.03, 0.03, silverMetal, 0.1, 0.28, lz);
        calfFrame.rotation.z = -0.46;
      }
      const thighPad = box(0.34, 0.05, 0.26, blueUpholstery, -0.18, 0.31, 0);
      thighPad.rotation.z = 0.52;
      const calfPad = box(0.36, 0.05, 0.26, blueUpholstery, 0.1, 0.31, 0);
      calfPad.rotation.z = -0.46;
      const bootPlate = box(0.05, 0.22, 0.22, whiteBody, 0.24, 0.26, 0);
      bootPlate.rotation.z = -0.2;
      box(0.03, 0.05, 0.24, cyanAccent, 0.22, 0.28, 0);
      tube([[0.22, 0.14, 0.18], [0.1, 0.08, 0.26], [-0.04, 0.1, 0.25]], 0.008, blackRubber, 8);
      box(0.09, 0.03, 0.14, darkSlate, -0.05, 0.1, 0.25);
      inner.scale.setScalar(0.86);
      break;
    }

    case 'treadmill': {
      // Clinical Gait Rehabilitation Treadmill with cushioned incline deck, moving belt slats, safety tether & console
      box(1.74, 0.09, 0.82, darkSlate, 0, 0.045, 0);
      const deckTiltGroup = new THREE.Group();
      deckTiltGroup.position.set(-0.68, 0.08, 0);
      inner.add(deckTiltGroup);
      const deckBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.04, 0.64), darkSlate);
      deckBase.position.set(0.62, 0.02, 0);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.03, 0.58), blackRubber);
      belt.position.set(0.62, 0.06, 0);
      const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.032, 0.02), cyanAccent);
      centerStripe.position.set(0.62, 0.062, 0);
      deckTiltGroup.add(deckBase, belt, centerStripe);
      const beltSlats: THREE.Mesh[] = [];
      const slatGeom = new THREE.BoxGeometry(0.035, 0.033, 0.54);
      for (let si = 0; si < 5; si++) {
        const sl = new THREE.Mesh(slatGeom, silverMetal);
        sl.position.set(0.04 + si * 0.28, 0.063, 0);
        sl.userData.noCastShadow = true;
        deckTiltGroup.add(sl);
        beltSlats.push(sl);
      }

      box(1.56, 0.055, 0.07, silverMetal, -0.02, 0.155, 0.36);
      box(1.56, 0.055, 0.07, silverMetal, -0.02, 0.155, -0.36);
      box(0.36, 0.17, 0.68, whiteBody, 0.64, 0.18, 0);
      for (const sz of [-0.36, 0.36]) {
        const frontPost = cyl(0.028, 0.032, 0.98, silverMetal, 0.68, 0.58, sz);
        frontPost.rotation.z = 0.12;
        cyl(0.024, 0.026, 0.72, silverMetal, -0.18, 0.5, sz);
        const topRail = cyl(0.024, 0.024, 1.02, darkSlate, 0.24, 0.86, sz);
        topRail.rotation.z = Math.PI / 2;
      }
      const tmScrMat = makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.42 });
      const con = box(0.24, 0.22, 0.76, darkSlate, 0.62, 1.08, 0);
      con.rotation.z = 0.35;
      con.userData.isTreadmillConsole = true;
      con.userData.isDeviceScreen = true;
      const scr = box(0.18, 0.03, 0.48, tmScrMat, 0.6, 1.17, 0);
      scr.rotation.z = 0.35;
      scr.userData.noCastShadow = true;
      scr.userData.isTreadmillConsole = true;
      scr.userData.isDeviceScreen = true;
      box(0.05, 0.05, 0.05, redAccent, 0.54, 1.06, 0);
      tube([[0.54, 1.05, 0], [0.46, 0.92, 0.06], [0.38, 0.85, 0.02]], 0.006, redAccent, 8);
      inner.scale.set(0.9, 0.82, 0.9);
      outer.userData.treadmillRig = {
        deckTiltGroup,
        beltSlats,
        screenMat: tmScrMat,
        consoleAnchor: con,
        beltPhase: 0,
      } as TreadmillStationRigMeta;
      break;
    }

    case 'exercise_bike': {
      // Clinical Semi-Recumbent Rehab Ergometer with articulated crank pedals, flywheel & backlit console
      box(0.86, 0.06, 0.48, silverMetal, 0, 0.035, 0);
      box(0.68, 0.14, 0.18, darkSlate, 0, 0.11, 0);
      const wheel = cyl(0.23, 0.23, 0.16, whiteBody, 0.18, 0.31, 0);
      wheel.rotation.x = Math.PI / 2;
      const hub = cyl(0.12, 0.12, 0.18, cyanAccent, 0.18, 0.31, 0);
      hub.rotation.x = Math.PI / 2;
      const crankGroup = new THREE.Group();
      crankGroup.position.set(0.18, 0.31, 0);
      inner.add(crankGroup);
      for (const pz of [-0.14, 0.14]) {
        const dir = pz > 0 ? -1 : 1;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.025), silverMetal);
        arm.position.set(0, dir * 0.06, pz * 0.78);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.09), blackRubber);
        pad.position.set(0, dir * 0.12, pz);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.09), cyanAccent);
        strap.position.set(0, dir * 0.145, pz);
        crankGroup.add(arm, pad, strap);
      }
      cyl(0.032, 0.038, 0.52, silverMetal, -0.22, 0.34, 0);
      box(0.24, 0.08, 0.24, blueUpholstery, -0.22, 0.62, 0);
      box(0.04, 0.28, 0.05, silverMetal, -0.34, 0.7, 0);
      box(0.07, 0.24, 0.28, blueUpholstery, -0.36, 0.82, 0);
      const stem = box(0.08, 0.68, 0.09, whiteBody, 0.24, 0.54, 0);
      stem.rotation.z = 0.22;
      box(0.12, 0.06, 0.46, blackRubber, 0.16, 0.86, 0);
      const bikeScrMat = makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.4 });
      const bikeScr = box(0.16, 0.12, 0.24, bikeScrMat, 0.18, 0.92, 0);
      bikeScr.userData.noCastShadow = true;
      bikeScr.userData.isBikeConsole = true;
      bikeScr.userData.isDeviceScreen = true;
      inner.scale.setScalar(0.82);
      outer.userData.bikeRig = {
        crankGroup,
        wheelMesh: wheel,
        screenMat: bikeScrMat,
        consoleAnchor: bikeScr,
      } as BikeStationRigMeta;
      break;
    }

    case 'wall_bars': {
      // Swedish Beechwood Stall Bars with protruding top chin-up canopy, draped TheraBands & protocol plaque
      box(0.08, 1.82, 0.11, warmTimber, -0.35, 0.91, -0.28);
      box(0.08, 1.82, 0.11, warmTimber, 0.35, 0.91, -0.28);
      box(0.07, 0.08, 0.28, warmTimber, -0.35, 1.78, -0.16);
      box(0.07, 0.08, 0.28, warmTimber, 0.35, 1.78, -0.16);
      cyl(0.026, 0.026, 0.72, warmTimber, 0, 1.78, -0.04).rotation.z = Math.PI / 2;
      for (let ry = 0.2; ry <= 1.68; ry += 0.16) {
        const rung = cyl(0.022, 0.022, 0.7, warmTimber, 0, ry, -0.28);
        rung.rotation.z = Math.PI / 2;
      }
      const wbBandsGroup = new THREE.Group();
      inner.add(wbBandsGroup);
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.46, 0.02), redAccent);
      b1.position.set(-0.18, 1.24, -0.25);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.54, 0.02), emeraldAccent);
      b2.position.set(0.16, 1.2, -0.25);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.42, 0.02), cyanAccent);
      b3.position.set(0, 0.92, -0.25);
      wbBandsGroup.add(b1, b2, b3);
      const wbPlaque = box(0.14, 0.22, 0.03, darkSlate, 0.40, 1.12, -0.22);
      wbPlaque.userData.isWallBarsConsole = true;
      wbPlaque.userData.isDeviceScreen = true;
      const wbScr = box(
        0.10,
        0.16,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0x10b981, emissiveIntensity: 0.42 }),
        0.40,
        1.12,
        -0.20
      );
      wbScr.userData.noCastShadow = true;
      wbScr.userData.isWallBarsConsole = true;
      wbScr.userData.isDeviceScreen = true;
      inner.scale.set(0.94, 0.9, 0.94);
      outer.userData.wallBarsRig = {
        bandsGroup: wbBandsGroup,
        consoleAnchor: wbPlaque,
      } as WallBarsRigMeta;
      break;
    }

    case 'ball_rack': {
      // Chrome vertical Swiss-ball storage frame with 2 Bobath balls + BOSU / wobble dome
      for (const lx of [-0.32, 0.32]) {
        box(0.045, 1.05, 0.48, silverMetal, lx, 0.52, 0);
      }
      box(0.68, 0.04, 0.48, silverMetal, 0, 0.04, 0);
      const ringLow = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 6, 18), silverMetal);
      ringLow.rotation.x = Math.PI / 2;
      ringLow.position.set(0, 0.26, 0);
      const ringHigh = ringLow.clone();
      ringHigh.position.set(0, 0.76, 0);
      const ballBlue = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 12),
        makeMat({ color: 0x0284c7, roughness: 0.32 })
      );
      ballBlue.position.set(0, 0.4, 0);
      const ballViolet = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 12),
        makeMat({ color: 0x7c3aed, roughness: 0.32 })
      );
      ballViolet.position.set(0, 0.9, 0);
      cyl(0.16, 0.16, 0.04, cyanAccent, 0, 0.08, 0.04);
      inner.add(ringLow, ringHigh, ballBlue, ballViolet);
      inner.scale.setScalar(0.84);
      break;
    }

    case 'exercise_mat': {
      // 3-panel stitched therapeutic floor mat + foam roller + half-round bolster
      for (const mx of [-0.52, 0, 0.52]) {
        box(0.5, 0.065, 0.74, blueUpholstery, mx, 0.033, 0);
      }
      box(1.56, 0.072, 0.06, cyanAccent, 0, 0.036, 0.34);
      box(1.56, 0.072, 0.06, cyanAccent, 0, 0.036, -0.34);
      const roller = cyl(0.075, 0.075, 0.54, cyanAccent, -0.62, 0.14, 0);
      roller.rotation.x = Math.PI / 2;
      break;
    }

    case 'parallel_bars': {
      // Hardwood gait training deck with height-adjustable rails & stanchion height-gauge dial
      box(1.52, 0.05, 0.78, woodMat, 0, 0.025, 0);
      box(1.48, 0.052, 0.03, cyanAccent, 0, 0.028, 0);
      const rampL = box(0.24, 0.04, 0.78, woodMat, -0.84, 0.015, 0);
      rampL.rotation.z = 0.14;
      const rampR = box(0.24, 0.04, 0.78, woodMat, 0.84, 0.015, 0);
      rampR.rotation.z = -0.14;
      for (const lx of [-0.68, 0.68]) {
        for (const lz of [-0.31, 0.31]) {
          cyl(0.045, 0.055, 0.06, darkSlate, lx, 0.06, lz);
          cyl(0.028, 0.03, 0.58, darkSlate, lx, 0.34, lz);
          cyl(0.036, 0.036, 0.06, cyanAccent, lx, 0.61, lz);
        }
      }
      const pbRailsGroup = new THREE.Group();
      inner.add(pbRailsGroup);
      for (const lz of [-0.31, 0.31]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 14), warmTimber);
        rail.rotation.z = Math.PI / 2;
        rail.position.set(0, 0.84, lz);
        pbRailsGroup.add(rail);
        for (const lx of [-0.68, 0.68]) {
          const innerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.28, 12), silverMetal);
          innerTube.position.set(lx, 0.71, lz);
          pbRailsGroup.add(innerTube);
        }
      }
      const pbConsole = box(0.11, 0.18, 0.05, darkSlate, 0.68, 0.64, 0.36);
      pbConsole.userData.isParallelBarsConsole = true;
      pbConsole.userData.isDeviceScreen = true;
      const pbScr = box(
        0.08,
        0.13,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0x0ea5e9, emissiveIntensity: 0.45 }),
        0.68,
        0.64,
        0.385
      );
      pbScr.userData.noCastShadow = true;
      pbScr.userData.isParallelBarsConsole = true;
      pbScr.userData.isDeviceScreen = true;
      inner.scale.set(0.94, 0.82, 0.86);
      outer.userData.parallelBarsRig = {
        railsGroup: pbRailsGroup,
        consoleAnchor: pbConsole,
        currentOffsetY: 0,
      } as ParallelBarsRigMeta;
      break;
    }

    case 'balance_trainer': {
      // Computerized Posturography Platform with tilting force-plate, glowing LED ring & monitor
      box(0.84, 0.06, 0.84, whiteBody, 0, 0.03, 0);
      const balPlateGroup = new THREE.Group();
      balPlateGroup.position.set(0, 0.08, -0.04);
      inner.add(balPlateGroup);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.065, 22), darkSlate);
      const ledMat = makeMat({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.75 });
      const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.016, 8, 24), ledMat);
      ledRing.rotation.x = Math.PI / 2;
      ledRing.position.set(0, 0.035, 0);
      ledRing.userData.noCastShadow = true;
      const fpL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.22), cyanAccent);
      fpL.position.set(-0.1, 0.04, 0);
      const fpR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.22), cyanAccent);
      fpR.position.set(0.1, 0.04, 0);
      balPlateGroup.add(disc, ledRing, fpL, fpR);

      for (const sz of [-0.36, 0.36]) {
        cyl(0.024, 0.026, 0.92, silverMetal, -0.32, 0.48, sz);
        cyl(0.024, 0.026, 0.92, silverMetal, 0.32, 0.48, sz);
        cyl(0.022, 0.022, 0.66, blackRubber, 0, 0.94, sz).rotation.z = Math.PI / 2;
      }
      cyl(0.03, 0.035, 1.12, silverMetal, 0.34, 0.58, 0);
      const monBox = box(0.14, 0.24, 0.34, darkSlate, 0.3, 1.16, 0);
      monBox.rotation.z = 0.25;
      monBox.userData.isBalanceConsole = true;
      monBox.userData.isDeviceScreen = true;
      const balScrMat = makeMat({ map: textures.ecgScreen, emissive: 0x10b981, emissiveIntensity: 0.45 });
      const monScr = box(0.02, 0.18, 0.28, balScrMat, 0.23, 1.16, 0);
      monScr.rotation.z = 0.25;
      monScr.userData.noCastShadow = true;
      monScr.userData.isBalanceConsole = true;
      monScr.userData.isDeviceScreen = true;
      inner.scale.set(0.92, 0.81, 0.92);
      outer.userData.balanceStationRig = {
        plateGroup: balPlateGroup,
        ledMat,
        screenMat: balScrMat,
        consoleAnchor: monBox,
      } as BalanceStationRigMeta;
      break;
    }

    case 'emg_biofeedback': {
      // Surface EMG Biofeedback diagnostic cart on 5-star chrome base with pre-amp pod & tri-color cable bundle
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const arm = box(0.035, 0.03, 0.24, silverMetal, Math.sin(ang) * 0.13, 0.07, Math.cos(ang) * 0.13);
        arm.rotation.y = ang;
        cyl(0.026, 0.026, 0.03, blackRubber, Math.sin(ang) * 0.23, 0.025, Math.cos(ang) * 0.23);
      }
      cyl(0.035, 0.04, 0.98, silverMetal, 0, 0.56, -0.06);
      box(0.46, 0.045, 0.38, whiteBody, 0, 0.72, 0);
      box(0.24, 0.08, 0.18, darkSlate, -0.06, 0.78, 0.02);
      cyl(0.015, 0.015, 0.03, redAccent, 0.11, 0.77, 0.08);
      cyl(0.015, 0.015, 0.03, emeraldAccent, 0.15, 0.77, 0.08);
      cyl(0.015, 0.015, 0.03, amberAccent, 0.19, 0.77, 0.08);
      // Draped tri-color EMG sensor cables hanging cleanly from pre-amp
      tube([[0.11, 0.77, 0.09], [0.22, 0.66, 0.13], [0.24, 0.46, 0.06], [0.18, 0.62, -0.04]], 0.008, redAccent);
      tube([[0.15, 0.77, 0.09], [0.25, 0.67, 0.11], [0.26, 0.48, 0.03], [0.2, 0.64, -0.05]], 0.008, emeraldAccent);
      box(0.52, 0.34, 0.05, darkSlate, 0, 1.12, -0.04);
      const emgScr = box(
        0.46,
        0.27,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0x22c55e, emissiveIntensity: 0.48 }),
        0,
        1.12,
        -0.01
      );
      emgScr.userData.noCastShadow = true;
      inner.scale.setScalar(0.82);
      break;
    }

    case 'hydro_sink': {
      // Authentic Stainless-Steel Hydrocollator Heated Moist Hot-Pack Tank on locking casters
      for (const lx of [-0.24, 0.24]) {
        for (const lz of [-0.18, 0.18]) {
          cyl(0.036, 0.036, 0.06, blackRubber, lx, 0.03, lz);
        }
      }
      box(0.6, 0.05, 0.48, silverMetal, 0, 0.08, 0);
      box(0.56, 0.64, 0.44, silverMetal, 0, 0.42, 0);
      const lid = box(0.58, 0.04, 0.46, silverMetal, 0, 0.8, -0.03);
      lid.rotation.x = -0.18;
      box(0.24, 0.035, 0.045, darkSlate, 0, 0.85, 0.14);
      cyl(0.045, 0.045, 0.03, whiteBody, -0.12, 0.62, 0.22).rotation.x = Math.PI / 2;
      box(0.05, 0.03, 0.025, redAccent, 0.12, 0.62, 0.225);
      cyl(0.018, 0.018, 0.07, amberAccent, 0, 0.22, 0.24).rotation.x = Math.PI / 2;
      box(0.06, 0.26, 0.28, silverMetal, 0.31, 0.56, 0);
      box(0.05, 0.2, 0.22, blueUpholstery, 0.32, 0.58, 0);
      inner.scale.setScalar(0.81);
      break;
    }

    case 'cryo_unit': {
      // Dynamic Cold Compression Cryo Therapy Tower with frosted-ice reservoir, knee cuff wrap & curved insulated coolant hose
      for (const lx of [-0.2, 0.2]) {
        for (const lz of [-0.2, 0.2]) {
          cyl(0.038, 0.038, 0.06, blackRubber, lx, 0.03, lz);
        }
      }
      box(0.46, 0.46, 0.44, darkSlate, 0, 0.29, 0);
      const cScr = box(
        0.24,
        0.13,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.45 }),
        0,
        0.4,
        0.225
      );
      cScr.userData.noCastShadow = true;
      const iceTankMat = makeMat({
        color: 0x7dd3fc,
        roughness: 0.22,
        transparent: true,
        opacity: 0.78,
      });
      cyl(0.18, 0.16, 0.36, iceTankMat, 0, 0.7, 0);
      cyl(0.19, 0.19, 0.06, cyanAccent, 0, 0.9, 0);
      box(0.22, 0.035, 0.04, whiteBody, 0, 0.96, 0);
      box(0.08, 0.24, 0.22, blueUpholstery, 0.26, 0.62, 0);
      tube([[0.18, 0.42, 0.1], [0.29, 0.34, 0.08], [0.3, 0.5, 0], [0.26, 0.58, -0.02]], 0.015, silverMetal);
      inner.scale.setScalar(0.8);
      break;
    }

    case 'paraffin_bath': {
      // Paraffin Wax Thermal Bath Unit on stainless mobile trolley with glowing golden amber wax & thermal mitts
      for (const lx of [-0.22, 0.22]) {
        for (const lz of [-0.18, 0.18]) {
          cyl(0.035, 0.035, 0.055, blackRubber, lx, 0.028, lz);
        }
      }
      box(0.52, 0.045, 0.44, silverMetal, 0, 0.08, 0);
      for (const lx of [-0.21, 0.21]) {
        for (const lz of [-0.16, 0.16]) {
          cyl(0.018, 0.018, 0.48, silverMetal, lx, 0.33, lz);
        }
      }
      box(0.48, 0.035, 0.4, whiteBody, 0, 0.3, 0);
      box(0.16, 0.06, 0.22, blueUpholstery, -0.1, 0.35, 0);
      box(0.16, 0.06, 0.22, whiteBody, 0.1, 0.35, 0);
      box(0.5, 0.04, 0.42, silverMetal, 0, 0.58, 0);
      box(0.46, 0.24, 0.36, whiteBody, 0, 0.72, 0);
      box(0.48, 0.035, 0.38, darkSlate, 0, 0.85, 0);
      const waxMat = makeMat({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.36,
        roughness: 0.16,
      });
      const waxSurface = box(0.36, 0.022, 0.26, waxMat, 0, 0.879, 0);
      waxSurface.userData.noCastShadow = true;
      const heatLed = box(0.04, 0.025, 0.016, amberAccent, -0.14, 0.72, 0.19);
      heatLed.userData.noCastShadow = true;
      inner.scale.setScalar(0.81);
      break;
    }

    // ================ NEW ESSENTIAL PT EQUIPMENT & MANUAL PT TOOL STATIONS ================

    case 'infrared_lamp': {
      // Clinical Infrared Lamp on 5-star caster rolling base, gooseneck arm, spun reflector & glowing ruby IR emitter
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const arm = box(0.036, 0.03, 0.24, silverMetal, Math.sin(ang) * 0.13, 0.068, Math.cos(ang) * 0.13);
        arm.rotation.y = ang;
        cyl(0.026, 0.026, 0.03, blackRubber, Math.sin(ang) * 0.23, 0.024, Math.cos(ang) * 0.23);
      }
      cyl(0.026, 0.032, 0.88, silverMetal, -0.06, 0.5, 0);
      // Inline digital timer & dimmer box on column
      box(0.11, 0.18, 0.09, whiteBody, -0.06, 0.78, 0.04);
      cyl(0.018, 0.018, 0.022, redAccent, -0.06, 0.8, 0.095).rotation.x = Math.PI / 2;
      // Articulated chrome boom curving cleanly toward front reflector
      tube([[-0.06, 0.92, 0], [-0.04, 1.32, 0], [0.1, 1.4, 0], [0.18, 1.24, 0]], 0.016, silverMetal, 12);
      // Spun-metal vented IR reflector dome angled slightly downward
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.175, 0.24, 16), silverMetal);
      hood.position.set(0.2, 1.15, 0);
      hood.rotation.z = 0.42;
      inner.add(hood);
      const irBulbMat = makeMat({
        color: 0xff3b30,
        emissive: 0xdc2626,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), irBulbMat);
      bulb.position.set(0.22, 1.07, 0);
      bulb.userData.noCastShadow = true;
      const guardRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.011, 6, 18), darkSlate);
      guardRing.rotation.x = Math.PI / 2;
      guardRing.rotation.y = -0.42;
      guardRing.position.set(0.24, 1.04, 0);
      inner.add(bulb, guardRing);
      addFloorHalo(1.45, 0xff4d3d, 0.34, 0.22, 0.028, 0);
      addBulbAura(0.18, 0xff3b30, 0.46, 0.23, 1.04, 0);
      inner.scale.setScalar(0.82);
      outer.userData.smartLight = {
        kind: 'ir_lamp',
        localPos: [0.18, 0.87, 0],
        emissiveMats: [irBulbMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'magnetotherapy': {
      // Clinical PEMF Magnetotherapy Couch (top strictly y = 0.520) + Animated Sliding Solenoid Drum + Foot-Rear Console
      const magShell = new THREE.MeshStandardMaterial({
        color: 0xf4f7fa,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.002,
        roughness: 0.24,
        metalness: 0.08,
      });
      const magSlate = new THREE.MeshStandardMaterial({
        color: 0x243244,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.003,
        roughness: 0.38,
        metalness: 0.22,
      });
      const magChrome = new THREE.MeshStandardMaterial({
        color: 0xd4dde8,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.002,
        roughness: 0.14,
        metalness: 0.9,
        envMapIntensity: 0.98,
      });
      const magVinyl = new THREE.MeshStandardMaterial({
        color: 0x155b78,
        bumpMap: textures.leatherBump,
        bumpScale: 0.0085,
        roughness: 0.40,
        metalness: 0.03,
      });
      const magBorder = new THREE.MeshStandardMaterial({
        color: 0x0e4157,
        bumpMap: textures.leatherBump,
        bumpScale: 0.006,
        roughness: 0.52,
        metalness: 0.05,
      });
      const magPillow = new THREE.MeshStandardMaterial({
        color: 0xeef6fa,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.007,
        roughness: 0.62,
      });
      const pemfCoilMat = makeMat({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      });
      const pemfLedMat = makeMat({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.55,
        roughness: 0.22,
      });
      const fluxMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      // 1. Twin outer end pedestals (positioned at [-0.66, 0.56] so center span [-0.46..+0.39] is 100% open for solenoid travel)
      bevelBox(1.48, 0.044, 0.68, 0.028, 0.005, magSlate, -0.05, 0.024, 0);
      bevelBox(1.42, 0.024, 0.62, 0.024, 0.004, magChrome, -0.05, 0.054, 0);
      for (const px of [-0.66, 0.56]) {
        bevelBox(0.20, 0.31, 0.44, 0.036, 0.008, magShell, px, 0.22, 0);
        bevelBox(0.15, 0.24, 0.46, 0.02, 0.004, magSlate, px, 0.22, 0).userData.noCastShadow = true;
      }

      // 2. Ergonomic couch chassis deck & twin heavy polished chrome solenoid slide rails
      bevelBox(1.52, 0.054, 0.70, 0.036, 0.006, magShell, -0.05, 0.398, 0);
      bevelBox(1.44, 0.022, 0.64, 0.03, 0.004, magBorder, -0.05, 0.428, 0);
      for (const sz of [-0.365, 0.365]) {
        const rail = smoothCyl(0.017, 0.017, 1.50, magChrome, -0.05, 0.402, sz, 20);
        rail.rotation.z = Math.PI / 2;
        for (const bx of [-0.79, 0.69]) {
          bevelBox(0.04, 0.044, 0.044, 0.01, 0.004, magSlate, bx, 0.402, sz).userData.noCastShadow = true;
        }
      }

      // 3. Stitched medical vinyl mattress (top strictly y = 0.520) + headrest pillow (-0.60)
      bevelBox(1.44, 0.09, 0.66, 0.04, 0.014, magVinyl, -0.05, 0.475, 0);
      for (const sx of [-0.38, -0.05, 0.28]) {
        box(0.01, 0.091, 0.658, magBorder, sx, 0.475, 0).userData.receiveOnly = true;
      }
      for (const mz of [-0.326, 0.326]) {
        const bolster = smoothCyl(0.022, 0.022, 1.36, magVinyl, -0.05, 0.502, mz, 18);
        bolster.rotation.z = Math.PI / 2;
        bolster.userData.receiveOnly = true;
      }
      const mPill = bevelBox(0.24, 0.046, 0.42, 0.05, 0.014, magPillow, -0.60, 0.544, 0);
      mPill.userData.receiveOnly = true;

      // 4. Sliding Cylindrical PEMF Solenoid Aperture Drum (animated along chrome slide rails via MagnetoRigMeta)
      const solenoidGroup = new THREE.Group();
      solenoidGroup.position.set(0.38, 0, 0);
      inner.add(solenoidGroup);

      // Twin machined rail carriage shoes clamping the chrome tracks
      for (const cz of [-0.365, 0.365]) {
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.078, 0.058), magSlate);
        shoe.position.set(0, 0.415, cz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.064), magChrome);
        cap.position.set(0, 0.415, cz);
        solenoidGroup.add(shoe, cap);
      }

      // Molded composite outer PEMF tunnel + aluminum rim bezels + 3 glowing copper-cyan flux rings inside
      const ringCenterY = 0.64;
      const outerSolenoid = new THREE.Mesh(
        new THREE.TorusGeometry(0.39, 0.072, 12, 24),
        magShell
      );
      outerSolenoid.rotation.y = Math.PI / 2;
      outerSolenoid.position.set(0, ringCenterY, 0);

      for (const rx of [-0.062, 0.062]) {
        const bezelRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.39, 0.018, 8, 22),
          magChrome
        );
        bezelRing.rotation.y = Math.PI / 2;
        bezelRing.position.set(rx, ringCenterY, 0);
        solenoidGroup.add(bezelRing);
      }

      const trimSolenoid = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.022, 8, 22),
        cyanAccent
      );
      trimSolenoid.rotation.y = Math.PI / 2;
      trimSolenoid.position.set(0, ringCenterY, 0);
      trimSolenoid.userData.sharedGlbMat = true;

      const innerLiner = new THREE.Mesh(
        new THREE.TorusGeometry(0.345, 0.042, 10, 24),
        magSlate
      );
      innerLiner.rotation.y = Math.PI / 2;
      innerLiner.position.set(0, ringCenterY, 0);

      solenoidGroup.add(outerSolenoid, trimSolenoid, innerLiner);

      for (const cx of [-0.036, 0, 0.036]) {
        const innerCoil = new THREE.Mesh(
          new THREE.TorusGeometry(0.322, 0.011, 8, 20),
          pemfCoilMat
        );
        innerCoil.rotation.y = Math.PI / 2;
        innerCoil.position.set(cx, ringCenterY, 0);
        innerCoil.userData.noCastShadow = true;
        solenoidGroup.add(innerCoil);
      }

      const fluxHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.305, 0.022, 8, 22),
        fluxMat
      );
      fluxHalo.rotation.y = Math.PI / 2;
      fluxHalo.position.set(0, ringCenterY, 0);
      fluxHalo.userData.noCastShadow = true;
      solenoidGroup.add(fluxHalo);

      // Top grip arch & field telemetry LED bar on crown of drum
      const crownBadge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.24), magSlate);
      crownBadge.position.set(0, ringCenterY + 0.455, 0);
      const crownLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.16), pemfLedMat);
      crownLed.position.set(0, ringCenterY + 0.472, 0);
      crownLed.userData.noCastShadow = true;
      solenoidGroup.add(crownBadge, crownLed);

      // 5. Foot-Rear PEMF Gauss Generator Pedestal & Interactive Sloped Console (+X, -Z corner -> NEVER blocks bedside view!)
      const pedX = 0.84;
      const pedZ = -0.22;
      const markConsole = (o: THREE.Object3D, isScreen = false) => {
        o.userData.isMagnetoConsole = true;
        if (isScreen) o.userData.isDeviceScreen = true;
        return o;
      };
      markConsole(bevelBox(0.22, 0.84, 0.24, 0.026, 0.007, magShell, pedX, 0.43, pedZ));
      markConsole(bevelBox(0.24, 0.04, 0.26, 0.024, 0.005, magSlate, pedX, 0.025, pedZ));
      markConsole(bevelBox(0.18, 0.034, 0.20, 0.02, 0.005, cyanAccent, pedX, 0.858, pedZ));

      const consoleGroup = new THREE.Group();
      consoleGroup.position.set(pedX, 0.89, pedZ);
      consoleGroup.userData.isMagnetoConsole = true;
      consoleGroup.userData.isDeviceScreen = true;
      inner.add(consoleGroup);

      const consoleDeck = new THREE.Group();
      consoleDeck.rotation.set(0, 0.24, 0.62);
      consoleDeck.userData.isMagnetoConsole = true;
      consoleDeck.userData.isDeviceScreen = true;
      consoleGroup.add(consoleDeck);

      const deckHousing = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.052, 0.22), magSlate);
      deckHousing.userData.isMagnetoConsole = true;
      deckHousing.userData.isDeviceScreen = true;
      const deckBezel = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.012, 0.168), magShell);
      deckBezel.position.set(-0.018, 0.030, 0);
      deckBezel.userData.isMagnetoConsole = true;
      deckBezel.userData.isDeviceScreen = true;
      const pScr = new THREE.Mesh(
        new THREE.BoxGeometry(0.106, 0.008, 0.148),
        makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.52 })
      );
      pScr.position.set(-0.018, 0.039, 0);
      pScr.userData.noCastShadow = true;
      pScr.userData.isMagnetoConsole = true;
      pScr.userData.isDeviceScreen = true;

      const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.014, 14), pemfLedMat);
      startBtn.position.set(0.062, 0.033, -0.042);
      startBtn.userData.noCastShadow = true;
      startBtn.userData.isMagnetoConsole = true;
      startBtn.userData.isDeviceScreen = true;

      const dialKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.018, 14), magChrome);
      dialKnob.position.set(0.062, 0.035, 0.042);
      dialKnob.userData.isMagnetoConsole = true;
      dialKnob.userData.isDeviceScreen = true;

      consoleDeck.add(deckHousing, deckBezel, pScr, startBtn, dialKnob);

      // Generous zero-cost raycast hit proxy for effortless tapping at the control pedestal
      const consoleHitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      const consoleHitProxy = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.08, 0.38), consoleHitMat);
      consoleHitProxy.position.set(pedX, 0.54, pedZ);
      consoleHitProxy.userData.noCastShadow = true;
      consoleHitProxy.userData.isMagnetoConsole = true;
      consoleHitProxy.userData.isDeviceScreen = true;
      inner.add(consoleHitProxy);

      tube(
        [[pedX - 0.08, 0.48, pedZ], [0.72, 0.34, pedZ], [0.58, 0.36, -0.14]],
        0.014,
        blackRubber,
        8
      );

      outer.userData.magnetoRig = {
        solenoidRing: solenoidGroup,
        coilMat: pemfCoilMat,
        fluxMat,
        ledMat: pemfLedMat,
        consoleAnchor: consoleGroup,
        currentX: 0.38,
        currentVelX: 0,
        scanPhase: 0,
      } as MagnetoRigMeta;
      break;
    }

    case 'tilt_table': {
      // Neurorehabilitation Electric Standing Tilt Table (top strictly y = 0.520 when flat horizontal for seating)
      const ttSteel = new THREE.MeshStandardMaterial({
        color: 0xe6ecf2,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.0025,
        roughness: 0.28,
        metalness: 0.24,
      });
      const ttSlate = new THREE.MeshStandardMaterial({
        color: 0x263445,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.003,
        roughness: 0.38,
        metalness: 0.24,
      });
      const ttChrome = new THREE.MeshStandardMaterial({
        color: 0xd4dde8,
        bumpMap: textures.brushedMetalBump,
        bumpScale: 0.002,
        roughness: 0.16,
        metalness: 0.88,
        envMapIntensity: 0.96,
      });
      const ttVinyl = new THREE.MeshStandardMaterial({
        color: 0x166982,
        bumpMap: textures.leatherBump,
        bumpScale: 0.0085,
        roughness: 0.40,
        metalness: 0.03,
      });
      const ttBorder = new THREE.MeshStandardMaterial({
        color: 0x0f4c5c,
        bumpMap: textures.leatherBump,
        bumpScale: 0.006,
        roughness: 0.52,
        metalness: 0.05,
      });
      const ttPillow = new THREE.MeshStandardMaterial({
        color: 0xeaf4f8,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.007,
        roughness: 0.62,
      });

      // 1. Heavy steel H-base + 4 locking medical casters
      for (const bz of [-0.26, 0.26]) {
        bevelBox(1.46, 0.046, 0.076, 0.016, 0.005, ttSteel, 0, 0.112, bz);
      }
      for (const cxPos of [-0.64, 0.64]) {
        bevelBox(0.086, 0.05, 0.58, 0.018, 0.005, ttSteel, cxPos, 0.115, 0);
        for (const czPos of [-0.29, 0.29]) {
          smoothCyl(0.02, 0.024, 0.034, ttChrome, cxPos, 0.082, czPos, 18);
          const wheel = smoothCyl(0.044, 0.044, 0.032, blackRubber, cxPos, 0.044, czPos, 22);
          wheel.rotation.x = Math.PI / 2;
          const hub = smoothCyl(0.022, 0.022, 0.035, ttChrome, cxPos, 0.044, czPos, 18);
          hub.rotation.x = Math.PI / 2;
          hub.userData.noCastShadow = true;
          const brake = bevelBox(
            0.032,
            0.012,
            0.016,
            0.004,
            0.002,
            cxPos > 0 ? emeraldAccent : redAccent,
            cxPos + (cxPos > 0 ? 0.04 : -0.04),
            0.082,
            czPos
          );
          brake.rotation.z = cxPos > 0 ? -0.25 : 0.25;
          brake.userData.noCastShadow = true;
        }
      }

      // 2. Central heavy electric pedestal column + articulated hydraulic tilt ram
      bevelBox(0.32, 0.30, 0.34, 0.024, 0.007, ttSlate, -0.06, 0.26, 0);
      bevelBox(0.24, 0.12, 0.28, 0.018, 0.005, ttChrome, -0.06, 0.34, 0);
      const ram = smoothCyl(0.032, 0.036, 0.44, ttChrome, 0.16, 0.42, 0, 20);
      ram.rotation.z = -0.28;

      // 3. Articulated Tilting Plinth Group
      // Default rest pose: tilted (~28 deg) so shop thumbnail / unoccupied silhouette is unmistakably a tilt table;
      // smoothly lowers flat horizontal (y = 0.45, rotZ = 0 => mattress top strictly 0.520) whenever a patient sits/exams!
      const tiltGroup = new THREE.Group();
      tiltGroup.position.set(0, 0.67, 0);
      tiltGroup.rotation.z = -0.5;
      inner.add(tiltGroup);

      const tDeck = bevelBox(1.58, 0.044, 0.68, 0.03, 0.006, ttSteel, 0, -0.022, 0);
      const tDeckRim = bevelBox(1.52, 0.02, 0.64, 0.026, 0.004, ttBorder, 0, -0.004, 0);
      // Upholstered mattress pad: y = +0.035, h = 0.07 -> top = +0.070 => world 0.45 + 0.070 = 0.520 when flat!
      const tPad = bevelBox(1.52, 0.07, 0.66, 0.036, 0.012, ttVinyl, -0.01, 0.035, 0);
      const tSeamA = box(0.01, 0.072, 0.658, ttBorder, -0.32, 0.035, 0);
      tSeamA.userData.receiveOnly = true;
      const tSeamB = box(0.01, 0.072, 0.658, ttBorder, 0.26, 0.035, 0);
      tSeamB.userData.receiveOnly = true;

      const tPill = bevelBox(0.23, 0.044, 0.42, 0.05, 0.014, ttPillow, -0.61, 0.092, 0);
      tPill.userData.receiveOnly = true;

      // Perpendicular steel & textured rubber anti-slip footboard at +X
      const footBoard = bevelBox(0.055, 0.28, 0.62, 0.016, 0.005, ttSlate, 0.77, 0.145, 0);
      const footGrip = bevelBox(0.018, 0.24, 0.56, 0.01, 0.003, blackRubber, 0.742, 0.145, 0);
      footGrip.userData.receiveOnly = true;
      const footTrim = bevelBox(0.06, 0.032, 0.64, 0.012, 0.004, cyanAccent, 0.77, 0.292, 0);

      // Bilateral split hand-grip handles flanking upper torso & leg zones (leaves central x=-0.22..+0.22 open for ergonomic sitting!)
      tiltGroup.add(tDeck, tDeckRim, tPad, tSeamA, tSeamB, tPill, footBoard, footGrip, footTrim);
      for (const gz of [-0.355, 0.355]) {
        for (const [gx, len] of [
          [-0.44, 0.34],
          [0.42, 0.36],
        ] as Array<[number, number]>) {
          const handle = smoothCyl(0.014, 0.014, len, ttChrome, gx, 0.082, gz, 16);
          handle.rotation.z = Math.PI / 2;
          const postA = smoothCyl(0.011, 0.011, 0.09, ttSlate, gx - len * 0.42, 0.035, gz, 12);
          const postB = smoothCyl(0.011, 0.011, 0.09, ttSlate, gx + len * 0.42, 0.035, gz, 12);
          tiltGroup.add(handle, postA, postB);
        }
        // Lateral mechanical tilt-angle inclinometer dial plate
        const dial = smoothCyl(0.034, 0.034, 0.016, whiteBody, -0.05, -0.018, gz * 0.96, 20);
        dial.rotation.x = Math.PI / 2;
        dial.userData.sharedGlbMat = true;
        dial.userData.noCastShadow = true;
        const dialBezel = smoothCyl(0.038, 0.038, 0.012, ttChrome, -0.05, -0.018, gz * 0.95, 20);
        dialBezel.rotation.x = Math.PI / 2;
        dialBezel.userData.noCastShadow = true;
        tiltGroup.add(dial, dialBezel);
      }

      // Thoracic, pelvic & knee Velcro restraint straps (visible when strapped/tilted during therapy, hidden when flat/seated)
      const strapsGroup = new THREE.Group();
      for (const [sx, w] of [
        [-0.25, 0.13],
        [0.04, 0.12],
        [0.36, 0.12],
      ] as Array<[number, number]>) {
        const band = bevelBox(w, 0.105, 0.69, 0.014, 0.005, cyanAccent, sx, 0.042, 0);
        const buckle = bevelBox(0.06, 0.04, 0.08, 0.008, 0.003, ttSlate, sx, 0.105, 0.14);
        strapsGroup.add(band, buckle);
      }
      tiltGroup.add(strapsGroup);

      // 4. Electric Tilt Actuator Control Pedestal & Digital Inclinometer Handset (+X, -Z outer flank -> clear of footboard & mounting)
      const ttPedX = 0.88;
      const ttPedZ = -0.36;
      const ttLedMat = makeMat({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.52,
        roughness: 0.22,
      });
      const markTiltConsole = (o: THREE.Object3D, isScreen = false) => {
        o.userData.isTiltConsole = true;
        if (isScreen) o.userData.isDeviceScreen = true;
        return o;
      };
      markTiltConsole(bevelBox(0.16, 0.80, 0.18, 0.02, 0.006, ttSteel, ttPedX, 0.42, ttPedZ));
      markTiltConsole(bevelBox(0.20, 0.036, 0.22, 0.02, 0.004, ttSlate, ttPedX, 0.022, ttPedZ));
      markTiltConsole(bevelBox(0.14, 0.026, 0.16, 0.015, 0.004, cyanAccent, ttPedX, 0.83, ttPedZ));

      const ttConsoleGroup = new THREE.Group();
      ttConsoleGroup.position.set(ttPedX, 0.86, ttPedZ);
      ttConsoleGroup.userData.isTiltConsole = true;
      ttConsoleGroup.userData.isDeviceScreen = true;
      inner.add(ttConsoleGroup);

      const ttConsoleDeck = new THREE.Group();
      ttConsoleDeck.rotation.set(0, 0.26, 0.56);
      ttConsoleDeck.userData.isTiltConsole = true;
      ttConsoleDeck.userData.isDeviceScreen = true;
      ttConsoleGroup.add(ttConsoleDeck);

      const ttHousing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.046, 0.19), ttSlate);
      ttHousing.userData.isTiltConsole = true;
      ttHousing.userData.isDeviceScreen = true;
      const ttBezel = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.01, 0.142), ttSteel);
      ttBezel.position.set(-0.015, 0.026, 0);
      ttBezel.userData.isTiltConsole = true;
      ttBezel.userData.isDeviceScreen = true;
      const ttScr = new THREE.Mesh(
        new THREE.BoxGeometry(0.086, 0.008, 0.124),
        makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.48 })
      );
      ttScr.position.set(-0.015, 0.034, 0);
      ttScr.userData.noCastShadow = true;
      ttScr.userData.isTiltConsole = true;
      ttScr.userData.isDeviceScreen = true;

      const ttUpBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.014, 14), ttLedMat);
      ttUpBtn.position.set(0.052, 0.029, -0.036);
      ttUpBtn.userData.noCastShadow = true;
      ttUpBtn.userData.isTiltConsole = true;
      ttUpBtn.userData.isDeviceScreen = true;

      const ttDownBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.012, 14), ttChrome);
      ttDownBtn.position.set(0.052, 0.028, 0.036);
      ttDownBtn.userData.isTiltConsole = true;
      ttDownBtn.userData.isDeviceScreen = true;

      ttConsoleDeck.add(ttHousing, ttBezel, ttScr, ttUpBtn, ttDownBtn);

      const ttHitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      const ttHitProxy = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.06, 0.36), ttHitMat);
      ttHitProxy.position.set(ttPedX, 0.53, ttPedZ);
      ttHitProxy.userData.noCastShadow = true;
      ttHitProxy.userData.isTiltConsole = true;
      ttHitProxy.userData.isDeviceScreen = true;
      inner.add(ttHitProxy);

      tube(
        [[ttPedX - 0.06, 0.32, ttPedZ], [0.42, 0.14, -0.28], [-0.04, 0.20, -0.16]],
        0.012,
        blackRubber,
        8
      );

      outer.userData.tiltTableRig = {
        tiltGroup,
        strapsGroup,
        ramMesh: ram,
        ledMat: ttLedMat,
        consoleAnchor: ttConsoleGroup,
        currentTiltAlpha: 1,
        currentDeg: 28,
      } as TiltTableRigMeta;
      break;
    }

    case 'multi_gym_pulley': {
      // Clinical Cable Column Pulley Machine (1x1) with dynamic weight stack, selector pin, carriage & D-handles
      box(0.58, 0.05, 0.66, darkSlate, 0, 0.025, 0);
      box(0.32, 0.03, 0.42, blackRubber, 0, 0.05, 0.14);
      box(0.055, 1.78, 0.07, silverMetal, -0.22, 0.92, -0.18);
      box(0.055, 1.78, 0.07, silverMetal, 0.22, 0.92, -0.18);
      box(0.52, 0.07, 0.42, darkSlate, 0, 1.82, -0.04);
      cyl(0.014, 0.014, 1.5, silverMetal, 0, 0.92, -0.18);
      const stackPlates: THREE.Mesh[] = [];
      for (let wi = 0; wi < 8; wi++) {
        const pl = box(0.32, 0.055, 0.16, darkSlate, 0, 0.14 + wi * 0.072, -0.18);
        stackPlates.push(pl);
      }
      const pinMesh = box(0.05, 0.025, 0.04, amberAccent, 0.02, 0.43, -0.09);
      cyl(0.055, 0.055, 0.025, blackRubber, 0, 1.76, 0.11).rotation.z = Math.PI / 2;
      const carriageGroup = new THREE.Group();
      carriageGroup.position.set(0, 1.06, -0.12);
      inner.add(carriageGroup);
      const carriageBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.12), cyanAccent);
      carriageGroup.add(carriageBox);
      tube([[0, 1.76, 0.11], [-0.08, 1.48, 0.14], [-0.14, 1.24, 0.17], [-0.15, 1.08, 0.18]], 0.006, blackRubber, 8);
      tube([[0, 1.76, 0.11], [0.08, 1.48, 0.14], [0.14, 1.24, 0.17], [0.15, 1.08, 0.18]], 0.006, blackRubber, 8);
      const handleL = box(0.09, 0.02, 0.025, silverMetal, -0.15, 1.04, 0.18);
      const handleR = box(0.09, 0.02, 0.025, silverMetal, 0.15, 1.04, 0.18);
      const pulleyPlaque = box(0.14, 0.2, 0.04, darkSlate, 0.26, 1.15, -0.16);
      pulleyPlaque.userData.isPulleyConsole = true;
      pulleyPlaque.userData.isDeviceScreen = true;
      const pulleyScr = box(
        0.10,
        0.14,
        0.02,
        makeMat({ map: textures.ecgScreen, emissive: 0xf59e0b, emissiveIntensity: 0.42 }),
        0.26,
        1.15,
        -0.135
      );
      pulleyScr.userData.noCastShadow = true;
      pulleyScr.userData.isPulleyConsole = true;
      pulleyScr.userData.isDeviceScreen = true;
      inner.scale.set(0.9, 0.86, 0.9);
      outer.userData.pulleyRig = {
        stackPlates,
        pinMesh,
        carriageGroup,
        handleL,
        handleR,
        consoleAnchor: pulleyPlaque,
      } as PulleyRigMeta;
      break;
    }

    case 'hand_rehab_table': {
      // Occupational / Hand Therapy Desk (1x1) with Pegboard, TheraPutty Jars, Jamar Grip Dynamometer & Web
      box(0.76, 0.05, 0.56, darkSlate, 0, 0.03, -0.04);
      for (const lx of [-0.32, 0.32]) {
        cyl(0.025, 0.025, 0.68, silverMetal, lx, 0.37, -0.16);
      }
      box(0.84, 0.045, 0.62, woodMat, 0, 0.72, 0);
      // Left: Wooden 9-Hole Dexterity Pegboard + colored upright pegs
      box(0.24, 0.035, 0.24, warmTimber, -0.22, 0.76, 0.05);
      const pegColors = [0xdc2626, 0x0284c7, 0x10b981, 0xf59e0b];
      for (let pi = 0; pi < 4; pi++) {
        cyl(
          0.011,
          0.011,
          0.065,
          makeMat({ color: pegColors[pi], roughness: 0.35 }),
          -0.27 + (pi % 2) * 0.09,
          0.8,
          (pi < 2 ? -0.02 : 0.08) + 0.03
        );
      }
      // Center-Back: Emerald & Blue TheraPutty Resistance Containers
      cyl(0.055, 0.055, 0.06, whiteBody, 0.03, 0.775, -0.14);
      cyl(0.048, 0.048, 0.02, emeraldAccent, 0.03, 0.805, -0.14);
      cyl(0.055, 0.055, 0.06, whiteBody, 0.17, 0.775, -0.14);
      cyl(0.048, 0.048, 0.02, cyanAccent, 0.17, 0.805, -0.14);
      // Right-Front: Jamar Hydraulic Hand Grip Dynamometer + circular gauge dial + yellow wrist web ring
      box(0.05, 0.035, 0.18, silverMetal, 0.22, 0.76, 0.1);
      cyl(0.045, 0.045, 0.025, redAccent, 0.22, 0.79, 0.02);
      const webRing = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 16), amberAccent);
      webRing.rotation.x = Math.PI / 2;
      webRing.position.set(0.02, 0.76, 0.12);
      inner.add(webRing);
      inner.scale.setScalar(0.84);
      break;
    }

    case 'pt_toolkit_cart': {
      // 3-Tier Stainless Clinical PT Manual & Assessment Cart (Goniometer, Reflex Hammer, IASTM Blades, Massage Gun, KT Tape)
      for (const lx of [-0.22, 0.22]) {
        for (const lz of [-0.18, 0.18]) {
          cyl(0.032, 0.032, 0.05, blackRubber, lx, 0.025, lz);
          cyl(0.016, 0.016, 0.84, silverMetal, lx, 0.45, lz);
        }
      }
      // Three brushed stainless trays (bottom, middle, top) + chrome push handle
      for (const ty of [0.1, 0.46, 0.8]) {
        box(0.52, 0.035, 0.42, silverMetal, 0, ty, 0);
        box(0.46, 0.015, 0.36, whiteBody, 0, ty + 0.022, 0);
      }
      cyl(0.016, 0.016, 0.4, silverMetal, 0.24, 0.9, 0).rotation.x = Math.PI / 2;
      // Top Tray: Goniometer (clear cyan ring + rulers), Taylor Reflex Hammer, 2 IASTM Blades, Percussion Massage Gun
      const gonioRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 16), cyanAccent);
      gonioRing.rotation.x = Math.PI / 2;
      gonioRing.position.set(-0.14, 0.835, 0.08);
      inner.add(gonioRing);
      box(0.14, 0.008, 0.022, cyanAccent, -0.07, 0.835, 0.08);
      // Taylor Reflex Hammer
      cyl(0.008, 0.008, 0.16, silverMetal, -0.1, 0.835, -0.08).rotation.z = Math.PI / 2;
      box(0.04, 0.018, 0.06, redAccent, -0.02, 0.84, -0.08);
      // Polished stainless IASTM / Graston myofascial tools
      box(0.12, 0.012, 0.045, silverMetal, 0.08, 0.835, 0.1);
      box(0.1, 0.012, 0.035, silverMetal, 0.1, 0.835, 0.03);
      // Percussion Massage Gun docked on right rear corner
      cyl(0.032, 0.035, 0.05, darkSlate, 0.14, 0.85, -0.08);
      cyl(0.022, 0.02, 0.16, darkSlate, 0.14, 0.93, -0.08);
      const gunBarrel = cyl(0.03, 0.026, 0.15, cyanAccent, 0.11, 1.01, -0.08);
      gunBarrel.rotation.z = Math.PI / 2;
      // Mid Tray: Kinesio Tape (KT) cobalt & coral rolls + massage lotion pump bottle
      cyl(0.042, 0.042, 0.055, blueUpholstery, -0.12, 0.5, 0.06);
      cyl(0.042, 0.042, 0.055, redAccent, -0.01, 0.5, 0.06);
      cyl(0.035, 0.035, 0.14, whiteBody, 0.14, 0.54, -0.06);
      // Bottom Tray: Foam Myofascial Roller + Folded Clinical Towel
      const fRoller = cyl(0.055, 0.055, 0.34, cyanAccent, -0.06, 0.18, 0);
      fRoller.rotation.x = Math.PI / 2;
      box(0.16, 0.06, 0.24, blueUpholstery, 0.12, 0.16, 0);
      inner.scale.setScalar(0.81);
      break;
    }

    // ================ BUILD & ARCHITECTURAL DIVIDERS ================

    case 'partition_wall': {
      // Sleek clinical acoustic partition (~0.16m x 1.54m x 0.93m): anodized shoes, solid kick-panel, visible frosted safety glass + horizontal privacy bands
      for (const fz of [-0.34, 0.34]) {
        bevelBox(0.16, 0.024, 0.13, 0.025, 0.004, darkSlate, 0, 0.012, fz);
        box(0.068, 0.022, 0.044, silverMetal, 0, 0.032, fz);
      }
      // Aluminum floor track + solid lower acoustic kick-panel + teal accent reveal
      box(0.068, 0.028, 0.90, silverMetal, 0, 0.034, 0);
      box(0.056, 0.40, 0.85, whiteBody, 0, 0.248, 0);
      box(0.060, 0.016, 0.855, cyanAccent, 0, 0.448, 0);
      // Slim vertical end stanchions + mid transom + top cap header
      for (const pz of [-0.442, 0.442]) {
        box(0.066, 1.50, 0.044, silverMetal, 0, 0.78, pz);
        box(0.070, 0.022, 0.048, darkSlate, 0, 1.54, pz);
      }
      box(0.064, 0.034, 0.88, silverMetal, 0, 0.472, 0);
      box(0.068, 0.038, 0.92, silverMetal, 0, 1.525, 0);

      // Crystal-clear recessed frosted safety glass upper bay + etched privacy stripes (never occluded by opaque core)
      const pGlass = box(0.020, 1.02, 0.845, frostGlassMat, 0, 0.995, 0);
      pGlass.userData.noCastShadow = true;

      const frostBandMat = makeMat({
        color: 0xf1f5f9,
        transparent: true,
        opacity: 0.78,
        roughness: 0.18,
        metalness: 0.04,
      });
      const bandMain = box(0.024, 0.15, 0.84, frostBandMat, 0, 0.94, 0);
      const bandTop = box(0.024, 0.065, 0.84, frostBandMat, 0, 1.12, 0);
      const bandLow = box(0.024, 0.05, 0.84, frostBandMat, 0, 0.78, 0);
      bandMain.userData.noCastShadow = true;
      bandTop.userData.noCastShadow = true;
      bandLow.userData.noCastShadow = true;
      break;
    }

    case 'privacy_screen': {
      // Compact 3-bay articulated rolling hospital privacy curtain screen (~0.16m x 1.56m x 0.93m)
      const curtainFabricMat = makeMat({
        color: 0x3b8ab0,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.012,
        roughness: 0.86,
        metalness: 0.02,
      });
      const curtainHemMat = makeMat({
        color: 0x2d7194,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.01,
        roughness: 0.84,
      });
      const meshHeaderMat = makeMat({
        color: 0xe2e8f0,
        roughness: 0.72,
        metalness: 0.02,
      });

      const bayCoords: Array<{ z1: number; x1: number; z2: number; x2: number }> = [
        { z1: -0.44, x1: -0.022, z2: -0.15, x2: 0.024 },
        { z1: -0.15, x1: 0.024, z2: 0.15, x2: -0.024 },
        { z1: 0.15, x1: -0.024, z2: 0.44, x2: 0.022 },
      ];
      const posts = [
        { z: -0.44, x: -0.022 },
        { z: -0.15, x: 0.024 },
        { z: 0.15, x: -0.024 },
        { z: 0.44, x: 0.022 },
      ];

      // Rolling T-bar hospital bases with twin swivel caster wheels + slim stainless uprights
      for (const post of posts) {
        box(0.13, 0.022, 0.032, silverMetal, post.x, 0.044, post.z);
        for (const cx of [-0.05, 0.05]) {
          cyl(0.014, 0.014, 0.018, blackRubber, post.x + cx, 0.016, post.z);
          cyl(0.007, 0.009, 0.014, darkSlate, post.x + cx, 0.030, post.z);
        }
        cyl(0.014, 0.014, 1.48, silverMetal, post.x, 0.79, post.z);
        cyl(0.017, 0.017, 0.018, darkSlate, post.x, 1.54, post.z);
      }

      // Articulated pleated curtain bays between uprights (with real bottom floor hygiene gap & top rod/rings)
      for (const bay of bayCoords) {
        const dx = bay.x2 - bay.x1;
        const dz = bay.z2 - bay.z1;
        const bayLen = Math.hypot(dx, dz);
        const mx = (bay.x1 + bay.x2) * 0.5;
        const mz = (bay.z1 + bay.z2) * 0.5;
        const yaw = Math.atan2(dx, dz);

        const bayGrp = new THREE.Group();
        bayGrp.position.set(mx, 0, mz);
        bayGrp.rotation.y = yaw;
        inner.add(bayGrp);

        // Top & lower crossbars
        const topRail = new THREE.Mesh(
          new THREE.CylinderGeometry(0.010, 0.010, bayLen, 8),
          silverMetal
        );
        topRail.rotation.x = Math.PI / 2;
        topRail.position.y = 1.50;
        topRail.userData.sharedGlbMat = true;
        bayGrp.add(topRail);

        const lowRail = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.008, bayLen, 8),
          silverMetal
        );
        lowRail.rotation.x = Math.PI / 2;
        lowRail.position.y = 0.21;
        lowRail.userData.sharedGlbMat = true;
        bayGrp.add(lowRail);

        // Breathable top mesh header band + eyelet rings
        const meshBand = new THREE.Mesh(
          new THREE.BoxGeometry(0.014, 0.13, bayLen - 0.045),
          meshHeaderMat
        );
        meshBand.position.y = 1.40;
        meshBand.userData.noCastShadow = true;
        bayGrp.add(meshBand);

        const ringCount = 5;
        for (let r = 0; r < ringCount; r++) {
          const rz = -bayLen * 0.38 + (r * (bayLen * 0.76)) / (ringCount - 1);
          const ring = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.010), silverMetal);
          ring.position.set(0, 1.49, rz);
          ring.userData.sharedGlbMat = true;
          ring.userData.noCastShadow = true;
          bayGrp.add(ring);
        }

        // Sinusoidal pleated curtain folds so each panel looks softly draped, never a flat slab
        const pleatCount = 6;
        const pleatSpan = (bayLen - 0.045) / pleatCount;
        for (let k = 0; k < pleatCount; k++) {
          const pz = -((bayLen - 0.045) * 0.5) + (k + 0.5) * pleatSpan;
          const pOff = (k % 2 === 0 ? 1 : -1) * 0.011;
          const pleat = new THREE.Mesh(
            new THREE.BoxGeometry(0.020, 1.07, pleatSpan * 1.08),
            curtainFabricMat
          );
          pleat.position.set(pOff, 0.80, pz);
          pleat.rotation.y = (k % 2 === 0 ? 0.24 : -0.24);
          bayGrp.add(pleat);
        }

        // Weighted hem strip along bottom of curtain
        const hem = new THREE.Mesh(
          new THREE.BoxGeometry(0.028, 0.045, bayLen - 0.042),
          curtainHemMat
        );
        hem.position.y = 0.265;
        bayGrp.add(hem);
      }
      break;
    }

    case 'wood_slat_divider': {
      // Architectural oak acoustic louver partition (~0.16m x 1.56m x 0.92m)
      // Tapered recessed charcoal floor shoes + lower acoustic dado wainscot
      for (const fz of [-0.36, 0.36]) {
        bevelBox(0.16, 0.024, 0.11, 0.02, 0.004, darkSlate, 0, 0.012, fz);
      }
      box(0.076, 0.042, 0.90, darkSlate, 0, 0.042, 0);
      // Warm mitered perimeter oak frame
      for (const pz of [-0.435, 0.435]) {
        box(0.088, 1.47, 0.042, warmTimber, 0, 0.795, pz);
      }
      box(0.094, 0.044, 0.91, warmTimber, 0, 1.54, 0);
      // Lower charcoal acoustic felt wainscot + warm oak dado bar
      box(0.050, 0.26, 0.83, darkSlate, 0, 0.19, 0);
      box(0.086, 0.032, 0.84, warmTimber, 0, 0.335, 0);
      // Horizontal matte stabilizer tie rods behind slats
      for (const ry of [0.74, 1.18]) {
        box(0.016, 0.014, 0.83, darkSlate, 0, ry, 0);
      }
      // 10 slender angled vertical oak louvers (rotY = 0.38 rad) catching crisp architectural shadows
      const slatCount = 10;
      const slatSpan = 0.78;
      for (let i = 0; i < slatCount; i++) {
        const sz = -slatSpan * 0.5 + (i * slatSpan) / (slatCount - 1);
        const slat = box(0.072, 1.16, 0.020, warmTimber, 0, 0.935, sz);
        slat.rotation.y = 0.38;
      }
      break;
    }

    case 'sanitizing_kiosk': {
      // Clinical touchless hand-hygiene totem with weighted plinth, visible gel tank, IR ring & instruction card
      const brassTrim = makeMat({ color: 0xc8a45c, roughness: 0.32, metalness: 0.78 });
      const gelLiquidMat = makeMat({
        color: 0x0ea5e9,
        emissive: 0x0369a1,
        emissiveIntensity: 0.12,
        roughness: 0.18,
        metalness: 0.04,
        transparent: true,
        opacity: 0.86,
      });
      const tankGlassMat = makeMat({
        color: 0xe0f2fe,
        roughness: 0.1,
        metalness: 0.05,
        transparent: true,
        opacity: 0.34,
      });
      const sensorRingMat = makeMat({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.22,
      });
      const signNavyMat = makeMat({ color: 0x0b3d91, roughness: 0.36, metalness: 0.15 });
      const signFaceTex = document.createElement('canvas');
      signFaceTex.width = 256;
      signFaceTex.height = 192;
      const sctx = signFaceTex.getContext('2d');
      if (sctx) {
        sctx.fillStyle = '#0b3d91';
        sctx.fillRect(0, 0, 256, 192);
        sctx.fillStyle = '#ffffff';
        sctx.fillRect(10, 10, 236, 172);
        sctx.fillStyle = '#0284c7';
        sctx.fillRect(10, 10, 236, 44);
        sctx.fillStyle = '#ffffff';
        sctx.font = 'bold 24px sans-serif';
        sctx.textAlign = 'center';
        sctx.fillText('SANITIZE', 128, 40);
        // Simple clean droplet + hand icon
        sctx.fillStyle = '#0ea5e9';
        sctx.beginPath();
        sctx.moveTo(128, 72);
        sctx.bezierCurveTo(156, 108, 156, 134, 128, 140);
        sctx.bezierCurveTo(100, 134, 100, 108, 128, 72);
        sctx.fill();
        sctx.fillStyle = '#0f172a';
        sctx.font = 'bold 17px sans-serif';
        sctx.fillText('TOUCHLESS GEL', 128, 166);
      }
      const signMap = new THREE.CanvasTexture(signFaceTex);
      signMap.colorSpace = THREE.SRGBColorSpace;
      signMap.needsUpdate = true;

      // Weighted beveled base with rubber gasket
      cyl(0.225, 0.238, 0.02, blackRubber, 0, 0.01, 0);
      cyl(0.205, 0.222, 0.042, darkSlate, 0, 0.041, 0);
      cyl(0.165, 0.195, 0.026, silverMetal, 0, 0.072, 0);

      // Sculpted twin-tone pedestal column with front brushed inlay
      bevelBox(0.21, 0.92, 0.145, 0.018, 0.008, whiteBody, 0, 0.54, -0.02);
      bevelBox(0.115, 0.84, 0.014, 0.006, 0.003, darkSlate, 0, 0.535, 0.054);
      // Slim accent light groove
      box(0.014, 0.62, 0.012, sensorRingMat, 0, 0.44, 0.062).userData.noCastShadow = true;

      // Dispenser head housing with sculpted bezel & brass collar
      bevelBox(0.255, 0.36, 0.195, 0.022, 0.008, signNavyMat, 0, 1.15, 0.005);
      bevelBox(0.225, 0.32, 0.024, 0.012, 0.004, whiteBody, 0, 1.15, 0.098);
      // Translucent sanitizer bottle cavity showing blue gel level
      bevelBox(0.11, 0.21, 0.058, 0.012, 0.004, tankGlassMat, 0, 1.16, 0.114);
      box(0.088, 0.145, 0.042, gelLiquidMat, 0, 1.132, 0.112).userData.noCastShadow = true;
      cyl(0.024, 0.028, 0.024, silverMetal, 0, 1.275, 0.112);

      // Automatic stainless spout & glowing IR sensor ring
      bevelBox(0.068, 0.044, 0.095, 0.01, 0.004, silverMetal, 0, 0.995, 0.13);
      cyl(0.014, 0.012, 0.028, silverMetal, 0, 0.964, 0.155);
      const irRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 8, 18), sensorRingMat);
      irRing.rotation.x = Math.PI / 2;
      irRing.position.set(0, 0.975, 0.145);
      irRing.userData.noCastShadow = true;
      inner.add(irRing);

      // Stainless angled drip tray with perforated grid insert
      bevelBox(0.21, 0.028, 0.165, 0.01, 0.004, silverMetal, 0, 0.805, 0.108);
      box(0.175, 0.008, 0.125, darkSlate, 0, 0.822, 0.11).userData.noCastShadow = true;
      for (let g = -2; g <= 2; g++) {
        box(0.155, 0.004, 0.008, silverMetal, 0, 0.828, 0.11 + g * 0.022).userData.noCastShadow = true;
      }

      // Upper instruction signage card in brushed brass/aluminum frame
      cyl(0.014, 0.016, 0.12, brassTrim, 0, 1.38, -0.02);
      bevelBox(0.26, 0.20, 0.024, 0.01, 0.004, darkSlate, 0, 1.495, -0.015);
      const signFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.23, 0.17),
        new THREE.MeshStandardMaterial({ map: signMap, roughness: 0.34, metalness: 0.05 })
      );
      signFace.position.set(0, 1.495, 0.0);
      signFace.userData.noCastShadow = true;
      inner.add(signFace);

      inner.scale.setScalar(0.98);
      break;
    }

    case 'arch_pergola': {
      // Romantic cedar courtyard arbor (1x2) with limestone plinths, climbing botanical roses & twin lanterns
      const roseCardG = new THREE.PlaneGeometry(0.56, 0.56);
      const pergolaGlowMat = makeMat({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.14,
        roughness: 0.22,
      });
      for (const pz of [-0.78, 0.78]) {
        box(0.36, 0.14, 0.36, travertineMat, 0, 0.07, pz);
        box(0.3, 0.06, 0.3, darkSlate, 0, 0.17, pz);
        box(0.14, 2.18, 0.14, woodMat, 0, 1.28, pz);
        // Sculpted cedar knee-brace
        const brace = box(0.08, 0.38, 0.08, woodMat, 0, 2.08, pz + (pz < 0 ? 0.16 : -0.16));
        brace.rotation.x = pz < 0 ? 0.75 : -0.75;
        // Lush botanical rose & foliage climbing clusters
        for (let k = 0; k < 5; k++) {
          const cy = 0.56 + k * 0.38;
          for (let ci = 0; ci < 2; ci++) {
            const card = new THREE.Mesh(roseCardG, roseCardMat);
            card.position.set(
              (ci === 0 ? 0.05 : -0.05),
              cy,
              pz + (pz < 0 ? 0.05 : -0.05)
            );
            card.rotation.set(0.18, k * 1.1 + ci * 1.4, (k % 2 === 0 ? 0.2 : -0.2));
            card.scale.setScalar(0.85 + (k % 2) * 0.18);
            card.userData.sharedGlbMat = true;
            inner.add(card);
          }
        }
      }
      // Overhead sculpted main crossbeams & scalloped pergola rafters
      box(0.24, 0.13, 2.04, woodMat, 0, 2.4, 0);
      for (const rx of [-0.28, -0.14, 0, 0.14, 0.28]) {
        box(0.07, 0.1, 2.1, warmTimber, rx, 2.5, 0);
      }
      // Twin hanging warm brass lanterns
      for (const lz of [-0.42, 0.42]) {
        cyl(0.012, 0.012, 0.22, darkSlate, 0, 2.26, lz);
        cyl(0.075, 0.045, 0.04, darkSlate, 0, 2.15, lz);
        const bulb = cyl(0.058, 0.068, 0.14, pergolaGlowMat, 0, 2.06, lz);
        bulb.userData.noCastShadow = true;
        addBulbAura(0.19, 0xffe4a8, 0.32, 0, 2.06, lz);
      }
      addFloorHalo(2.4, 0xffd584, 0.38, 0, 0.026, 0);
      outer.userData.smartLight = {
        kind: 'garden_lamp',
        localPos: [0, 2.1, 0],
        emissiveMats: [pergolaGlowMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    // ================ DECOR & GUARANTEED-ILLUMINATING SMART LIGHTS ================

    case 'potted_plant': {
      // Glazed terracotta saucer base
      cyl(0.22, 0.19, 0.035, ceramicPot, 0, 0.018, 0);
      const glbPlant =
        glbRegistry.cloneNormalized('furn_plant_ficus', {
          maxFootprint: { w: 0.6, d: 0.6 },
          targetHeight: 0.84,
        }) ||
        glbRegistry.cloneNormalized('furn_plant1', {
          maxFootprint: { w: 0.56, d: 0.56 },
          targetHeight: 0.78,
        });
      if (glbPlant) {
        glbPlant.position.y = 0.02;
        inner.add(glbPlant);
      } else {
        outer.userData.usesFallbackGlb = true;
        cyl(0.19, 0.14, 0.26, ceramicPot, 0, 0.16, 0);
        cyl(0.175, 0.175, 0.03, soilMat, 0, 0.28, 0);
        cyl(0.022, 0.032, 0.32, barkMat, 0, 0.42, 0);
        const foliagePuffs: Array<[number, number, number, number]> = [
          [0, 0.66, 0, 0.18],
          [-0.12, 0.58, 0.09, 0.14],
          [0.13, 0.6, -0.07, 0.14],
          [0.04, 0.76, 0.06, 0.13],
          [-0.08, 0.7, -0.1, 0.12],
        ];
        for (const [fx, fy, fz, fr] of foliagePuffs) {
          sphereCap(fr, leafGreen, fx, fy, fz);
        }
      }
      break;
    }

    case 'park_bench': {
      // Sculpted cast-iron & warm teakwood courtyard bench (slatted contoured profile + scroll armrests)
      const brassTrim = makeMat({ color: 0xc59b49, roughness: 0.3, metalness: 0.82 });
      for (const lz of [-0.72, 0.72]) {
        // Flared cast-iron front & rear legs
        box(0.055, 0.36, 0.055, darkSlate, 0.19, 0.18, lz);
        box(0.055, 0.4, 0.055, darkSlate, -0.17, 0.2, lz);
        box(0.42, 0.048, 0.055, darkSlate, 0.01, 0.34, lz);
        // Sculpted curved armrest
        tube(
          [
            [-0.2, 0.72, lz],
            [-0.08, 0.54, lz],
            [0.14, 0.54, lz],
            [0.21, 0.48, lz],
            [0.19, 0.35, lz],
          ],
          0.024,
          darkSlate,
          10
        );
        // Backrest upright support bar
        const backPost = box(0.045, 0.46, 0.045, darkSlate, -0.22, 0.55, lz);
        backPost.rotation.z = 0.22;
      }
      // Center steel under-seat stiffener
      box(0.36, 0.04, 0.04, darkSlate, 0.02, 0.33, 0);
      // 4 Individual beveled teakwood seat slats + front bullnose slat
      for (let s = 0; s < 4; s++) {
        box(0.095, 0.036, 1.56, woodMat, -0.12 + s * 0.11, 0.378 - (s === 0 ? 0.01 : 0), 0);
      }
      // 3 Individual reclined teakwood backrest slats + decorative brass rivets
      for (let b = 0; b < 3; b++) {
        const slat = box(0.036, 0.105, 1.56, woodMat, -0.18 - b * 0.03, 0.5 + b * 0.125, 0);
        slat.rotation.z = 0.22;
      }
      for (const lz of [-0.72, 0.72]) {
        cyl(0.022, 0.022, 0.06, brassTrim, 0.15, 0.54, lz);
      }
      break;
    }

    case 'garden_lamp': {
      // Modern architectural louvered bollard with chamfered travertine plinth, brass collars & frosted optic core
      const brassTrim = makeMat({ color: 0xc59b49, roughness: 0.28, metalness: 0.84 });
      bevelBox(0.28, 0.055, 0.28, 0.016, 0.008, travertineMat, 0, 0.028, 0);
      cyl(0.118, 0.132, 0.036, darkSlate, 0, 0.072, 0);
      cyl(0.106, 0.11, 0.016, brassTrim, 0, 0.098, 0);
      cyl(0.082, 0.096, 0.54, darkSlate, 0, 0.376, 0);
      // Fluted brass accent ring below optic cage
      cyl(0.092, 0.092, 0.02, brassTrim, 0, 0.654, 0);
      const lampGlowMat = makeMat({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.14,
        roughness: 0.18,
      });
      const lampCore = cyl(0.066, 0.066, 0.24, lampGlowMat, 0, 0.785, 0);
      lampCore.userData.noCastShadow = true;
      // 4 Architectural anti-glare horizontal louver fins + slim vertical guard struts
      for (let li = 0; li < 4; li++) {
        const ring = cyl(0.102, 0.094, 0.016, darkSlate, 0, 0.69 + li * 0.062, 0);
        ring.userData.sharedGlbMat = true;
      }
      for (let si = 0; si < 3; si++) {
        const ang = (si / 3) * Math.PI * 2;
        cyl(0.008, 0.008, 0.25, darkSlate, Math.cos(ang) * 0.082, 0.785, Math.sin(ang) * 0.082);
      }
      // Beveled overhanging hood cap + brass finial button
      cyl(0.108, 0.128, 0.048, darkSlate, 0, 0.935, 0);
      cyl(0.042, 0.072, 0.022, brassTrim, 0, 0.968, 0);
      addFloorHalo(2.6, 0xffcc78, 0.5, 0, 0.026, 0);
      addBulbAura(0.26, 0xffd584, 0.38, 0, 0.79, 0);
      inner.scale.setScalar(0.92);
      outer.userData.smartLight = {
        kind: 'garden_lamp',
        localPos: [0, 0.81, 0],
        emissiveMats: [lampGlowMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'garden_spot_lamp': {
      // Classic fluted cast-iron twin-lantern garden post with tiered plinth, brass collars & pagoda caps
      const brassMat = makeMat({ color: 0xc59b49, roughness: 0.28, metalness: 0.84 });
      bevelBox(0.32, 0.08, 0.32, 0.016, 0.008, travertineMat, 0, 0.04, 0);
      cyl(0.16, 0.195, 0.12, travertineMat, 0, 0.135, 0);
      cyl(0.09, 0.135, 0.28, darkSlate, 0, 0.33, 0);
      cyl(0.102, 0.108, 0.028, brassMat, 0, 0.478, 0);
      cyl(0.044, 0.064, 1.38, darkSlate, 0, 1.18, 0);
      // Decorative mid-shaft brass collar ring
      cyl(0.066, 0.066, 0.032, brassMat, 0, 1.05, 0);
      cyl(0.072, 0.072, 0.065, brassMat, 0, 1.855, 0);
      // Central brass spire finial
      cyl(0.008, 0.038, 0.14, brassMat, 0, 1.955, 0);
      // Curved ornate cross-arms
      tube(
        [
          [-0.29, 1.95, 0],
          [-0.16, 1.81, 0],
          [0, 1.84, 0],
          [0.16, 1.81, 0],
          [0.29, 1.95, 0],
        ],
        0.024,
        darkSlate,
        14
      );
      const twinGlowMat = makeMat({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.15,
        roughness: 0.18,
      });
      for (const gx of [-0.29, 0.29]) {
        cyl(0.064, 0.038, 0.065, brassMat, gx, 1.97, 0);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.128, 18, 14), twinGlowMat);
        orb.position.set(gx, 2.095, 0);
        orb.userData.noCastShadow = true;
        inner.add(orb);
        // Equatorial brass cage band
        const eqBand = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.009, 8, 18), brassMat);
        eqBand.rotation.x = Math.PI / 2;
        eqBand.position.set(gx, 2.095, 0);
        inner.add(eqBand);
        // Stepped pagoda cap + brass acorn finial
        cyl(0.095, 0.13, 0.032, darkSlate, gx, 2.21, 0);
        cyl(0.018, 0.095, 0.055, darkSlate, gx, 2.252, 0);
        sphereCap(0.02, brassMat, gx, 2.288, 0);
        addBulbAura(0.25, 0xffe29a, 0.38, gx, 2.095, 0);
      }
      addFloorHalo(3.4, 0xffd282, 0.58, 0, 0.026, 0);
      outer.userData.smartLight = {
        kind: 'garden_lamp',
        localPos: [0, 2.1, 0],
        emissiveMats: [twinGlowMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'clinic_floor_lamp': {
      const brassTrim = makeMat({ color: 0xc8a45c, roughness: 0.28, metalness: 0.82 });
      const glbLamp = glbRegistry.cloneNormalized('furn_lamp_floor', {
        maxFootprint: { w: 0.54, d: 0.54 },
        targetHeight: 1.48,
      });
      const bulbMat = makeMat({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.12,
        roughness: 0.22,
      });
      // Weighted brass-rimmed architectural plinth under lamp
      cyl(0.19, 0.205, 0.024, darkSlate, 0, 0.012, 0);
      cyl(0.194, 0.194, 0.008, brassTrim, 0, 0.026, 0);
      if (glbLamp) {
        glbLamp.position.y = 0.02;
        inner.add(glbLamp);
      } else {
        outer.userData.usesFallbackGlb = true;
        cyl(0.02, 0.026, 1.24, silverMetal, 0, 0.65, 0);
        cyl(0.032, 0.032, 0.036, brassTrim, 0, 0.82, 0);
        cyl(0.032, 0.032, 0.036, brassTrim, 0, 1.18, 0);
        // Sculpted linen drum shade with brushed brass top/bottom trim rings
        const shadeMat = makeMat({ color: 0xf5f0e6, roughness: 0.78 });
        cyl(0.16, 0.205, 0.26, shadeMat, 0, 1.35, 0);
        const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.007, 8, 20), brassTrim);
        topRim.rotation.x = Math.PI / 2;
        topRim.position.y = 1.48;
        inner.add(topRim);
        const botRim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.007, 8, 20), brassTrim);
        botRim.rotation.x = Math.PI / 2;
        botRim.position.y = 1.22;
        inner.add(botRim);
        // Subtle brass pull-chain
        cyl(0.003, 0.003, 0.12, brassTrim, 0.055, 1.16, 0);
        sphereCap(0.01, brassTrim, 0.055, 1.095, 0);
      }
      const bulb = cyl(0.082, 0.108, 0.145, bulbMat, 0, 1.30, 0);
      bulb.userData.noCastShadow = true;
      addFloorHalo(2.5, 0xffe4b3, 0.46, 0, 0.026, 0);
      addBulbAura(0.27, 0xffe8bf, 0.34, 0, 1.32, 0);
      outer.userData.smartLight = {
        kind: 'indoor_lamp',
        localPos: [0, 1.35, 0],
        emissiveMats: [bulbMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'wall_sconce_lamp': {
      const brassTrim = makeMat({ color: 0xc8a45c, roughness: 0.28, metalness: 0.84 });
      const glbWallLamp = glbRegistry.cloneNormalized('furn_lamp_wall', {
        maxFootprint: { w: 0.42, d: 0.42 },
        targetHeight: 0.42,
        rotY: Math.PI / 2,
      });
      const sconceMat = makeMat({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.14,
        roughness: 0.22,
      });
      // Backplane anchored flush at local x = -0.40 (interior partition face; ClinicCanvas shifts +0.05 on thick outer walls)
      bevelBox(0.028, 0.27, 0.16, 0.01, 0.004, darkSlate, -0.386, 1.44, 0);
      box(0.012, 0.22, 0.125, brassTrim, -0.372, 1.44, 0);
      if (glbWallLamp) {
        glbWallLamp.position.set(-0.335, 1.38, 0);
        inner.add(glbWallLamp);
      } else {
        outer.userData.usesFallbackGlb = true;
        box(0.115, 0.026, 0.036, brassTrim, -0.325, 1.43, 0);
        cyl(0.03, 0.022, 0.028, brassTrim, -0.28, 1.44, 0);
      }
      const glassShade = cyl(0.068, 0.088, 0.185, sconceMat, -0.28, 1.505, 0);
      glassShade.userData.noCastShadow = true;
      const shadeTopRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.006, 8, 16), brassTrim);
      shadeTopRing.rotation.x = Math.PI / 2;
      shadeTopRing.position.set(-0.28, 1.598, 0);
      inner.add(shadeTopRing);
      const shadeBotRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.006, 8, 16), brassTrim);
      shadeBotRing.rotation.x = Math.PI / 2;
      shadeBotRing.position.set(-0.28, 1.412, 0);
      inner.add(shadeBotRing);
      addWallWash(1.32, 1.52, 0xffd79e, 0.54, -0.372, 0.88, 0, Math.PI / 2);
      addFloorHalo(2.05, 0xffd79e, 0.38, -0.08, 0.026, 0);
      addBulbAura(0.19, 0xffe5b4, 0.36, -0.28, 1.505, 0);
      outer.userData.smartLight = {
        kind: 'wall_lamp',
        localPos: [-0.2, 1.5, 0],
        emissiveMats: [sconceMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'table_lamp': {
      // Sculpted walnut tripod side table with brass ferrules + warm linen bedside shade lamp
      const brassTrim = makeMat({ color: 0xc8a45c, roughness: 0.28, metalness: 0.82 });
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.4;
        const lx = Math.sin(ang) * 0.165;
        const lz = Math.cos(ang) * 0.165;
        cyl(0.022, 0.017, 0.44, warmTimber, lx, 0.26, lz);
        cyl(0.018, 0.016, 0.048, brassTrim, lx, 0.024, lz);
      }
      // Subtle lower brass leg tie ring
      const legRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.006, 8, 20), brassTrim);
      legRing.rotation.x = Math.PI / 2;
      legRing.position.y = 0.19;
      inner.add(legRing);
      cyl(0.255, 0.245, 0.042, warmTimber, 0, 0.48, 0);
      const topTrim = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.006, 8, 24), brassTrim);
      topTrim.rotation.x = Math.PI / 2;
      topTrim.position.y = 0.50;
      inner.add(topTrim);
      const glbDeskLamp = glbRegistry.cloneNormalized('furn_lamp_desk', {
        maxFootprint: { w: 0.36, d: 0.36 },
        targetHeight: 0.43,
      });
      const tableGlowMat = makeMat({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.14,
        roughness: 0.24,
      });
      if (glbDeskLamp) {
        glbDeskLamp.position.set(0, 0.50, 0);
        inner.add(glbDeskLamp);
      } else {
        outer.userData.usesFallbackGlb = true;
        cyl(0.088, 0.098, 0.028, brassTrim, 0, 0.515, 0);
        cyl(0.018, 0.024, 0.22, silverMetal, 0, 0.63, 0);
        cyl(0.1, 0.145, 0.17, makeMat({ color: 0xf5f0e6, roughness: 0.78 }), 0, 0.79, 0);
        const shadeRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.005, 8, 20), brassTrim);
        shadeRim.rotation.x = Math.PI / 2;
        shadeRim.position.y = 0.705;
        inner.add(shadeRim);
      }
      const core = cyl(0.072, 0.094, 0.125, tableGlowMat, 0, 0.79, 0);
      core.userData.noCastShadow = true;
      addFloorHalo(2.25, 0xffe2ad, 0.42, 0, 0.026, 0);
      addBulbAura(0.22, 0xffe9be, 0.36, 0, 0.79, 0);
      inner.scale.setScalar(0.92);
      outer.userData.smartLight = {
        kind: 'indoor_lamp',
        localPos: [0, 0.74, 0],
        emissiveMats: [tableGlowMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'street_lamp_post': {
      // Architectural tapered steel streetlamp with bolted plinth, inspection hatch, gusseted gooseneck & finned LED head
      const brassTrim = makeMat({ color: 0xc59b49, roughness: 0.32, metalness: 0.78 });
      bevelBox(0.36, 0.09, 0.36, 0.018, 0.008, travertineMat, -0.08, 0.045, 0);
      cyl(0.155, 0.185, 0.11, travertineMat, -0.08, 0.14, 0);
      cyl(0.072, 0.105, 0.48, darkSlate, -0.08, 0.43, 0);
      // Maintenance hatch door seam + base accent collar
      box(0.055, 0.22, 0.012, silverMetal, -0.08, 0.43, 0.086);
      cyl(0.082, 0.086, 0.032, brassTrim, -0.08, 0.68, 0);
      cyl(0.04, 0.066, 1.92, darkSlate, -0.08, 1.65, 0);
      cyl(0.052, 0.052, 0.028, brassTrim, -0.08, 2.55, 0);
      tube(
        [
          [-0.08, 2.56, 0],
          [-0.04, 2.86, 0],
          [0.14, 2.97, 0],
          [0.31, 2.93, 0],
        ],
        0.032,
        darkSlate,
        14
      );
      // Structural diagonal support strut under gooseneck arm
      const armBrace = box(0.26, 0.02, 0.022, darkSlate, 0.04, 2.74, 0);
      armBrace.rotation.z = 0.72;
      const headGlowMat = makeMat({
        color: 0xfef08a,
        emissive: 0xffc864,
        emissiveIntensity: 0.16,
        roughness: 0.18,
      });
      // Sculpted aerodynamic cobra-head housing with top cooling fins
      bevelBox(0.36, 0.065, 0.21, 0.02, 0.008, darkSlate, 0.29, 2.92, 0);
      for (let fi = -2; fi <= 2; fi++) {
        box(0.28, 0.014, 0.012, silverMetal, 0.29, 2.958, fi * 0.034);
      }
      box(0.28, 0.018, 0.17, silverMetal, 0.29, 2.885, 0);
      const bulb = box(0.24, 0.028, 0.135, headGlowMat, 0.29, 2.874, 0);
      bulb.userData.noCastShadow = true;
      addFloorHalo(4.0, 0xffd488, 0.6, 0.26, 0.026, 0);
      addBulbAura(0.34, 0xffdf9a, 0.42, 0.29, 2.86, 0);
      outer.userData.smartLight = {
        kind: 'street_lamp',
        localPos: [0.3, 2.82, 0],
        emissiveMats: [headGlowMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'flower_bed': {
      // Sculpted beveled limestone & cedar courtyard planter with trailing greens, rose cards, and multi-height blooms
      box(0.88, 0.06, 0.88, travertineMat, 0, 0.03, 0);
      box(0.82, 0.12, 0.82, travertineMat, 0, 0.08, 0);
      box(0.74, 0.08, 0.74, woodMat, 0, 0.15, 0);
      box(0.66, 0.17, 0.66, soilMat, 0, 0.12, 0);

      const roseCardG = new THREE.PlaneGeometry(0.48, 0.44);
      for (let ci = 0; ci < 5; ci++) {
        const card = new THREE.Mesh(roseCardG, roseCardMat);
        const ang = (ci / 5) * Math.PI * 2 + 0.4;
        const rad = ci === 4 ? 0.02 : 0.12;
        card.position.set(Math.cos(ang) * rad, 0.31 + (ci === 4 ? 0.08 : 0), Math.sin(ang) * rad);
        card.rotation.set(0.2, ang, 0);
        card.userData.sharedGlbMat = true;
        inner.add(card);
      }

      const petalColors = [0xe11d48, 0xf59e0b, 0xc026d3, 0xfff1f2, 0xf97316, 0xfb7185];
      const stemG = new THREE.CylinderGeometry(0.008, 0.011, 0.22, 5);
      const leafG = new THREE.ConeGeometry(0.048, 0.17, 4);
      const petalG = new THREE.SphereGeometry(0.032, 6, 4);
      const centerMat = makeMat({ color: 0xfbbf24, roughness: 0.45 });
      for (let i = 0; i < 9; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.2;
        const rad = i === 8 ? 0.02 : i % 2 === 0 ? 0.22 : 0.12;
        const fx = i === 8 ? 0 : Math.cos(ang) * rad;
        const fz = i === 8 ? 0 : Math.sin(ang) * rad;
        const hOff = i === 8 ? 0.09 : i % 2 === 0 ? 0 : 0.055;
        for (let li = 0; li < 3; li++) {
          const la = (li / 3) * Math.PI * 2 + i;
          const lf = new THREE.Mesh(leafG, leafGreen);
          lf.position.set(fx + Math.cos(la) * 0.05, 0.22, fz + Math.sin(la) * 0.05);
          lf.rotation.z = -Math.cos(la) * 0.92;
          lf.rotation.x = Math.sin(la) * 0.92;
          lf.scale.set(0.95, 1, 0.35);
          lf.userData.sharedGlbMat = true;
          inner.add(lf);
        }
        const st = new THREE.Mesh(stemG, leafGreen);
        st.position.set(fx, 0.28 + hOff * 0.5, fz);
        st.userData.sharedGlbMat = true;
        inner.add(st);
        const pMat = makeMat({ color: petalColors[i % petalColors.length], roughness: 0.5 });
        for (let pi = 0; pi < 5; pi++) {
          const pa = (pi / 5) * Math.PI * 2;
          const pet = new THREE.Mesh(petalG, pMat);
          pet.scale.set(1.3, 0.45, 0.9);
          pet.position.set(fx + Math.cos(pa) * 0.032, 0.38 + hOff, fz + Math.sin(pa) * 0.032);
          pet.rotation.y = -pa;
          inner.add(pet);
        }
        const ctr = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 7), centerMat);
        ctr.position.set(fx, 0.392 + hOff, fz);
        inner.add(ctr);
      }
      break;
    }

    case 'outdoor_tree': {
      // High-craft botanical flowering courtyard tree (carved stone pit + curved gnarled spline bark trunk + organic boughs + blossom cards)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.058, 8, 20), travertineMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.048;
      ring.userData.sharedGlbMat = true;
      inner.add(ring);
      cyl(0.34, 0.36, 0.06, soilMat, 0, 0.03, 0);

      // Curved natural spline main trunk + 4 buttress root flares
      tube(
        [
          [0, 0.02, 0],
          [-0.035, 0.52, 0.025],
          [0.02, 1.04, -0.02],
          [0.01, 1.42, 0.01],
        ],
        0.105,
        barkMat,
        10
      );
      for (let ri = 0; ri < 4; ri++) {
        const ra = (ri / 4) * Math.PI * 2 + 0.35;
        const rf = cyl(0.034, 0.078, 0.4, barkMat, Math.cos(ra) * 0.13, 0.14, Math.sin(ra) * 0.13);
        rf.rotation.z = -Math.cos(ra) * 0.58;
        rf.rotation.x = Math.sin(ra) * 0.58;
      }

      const shadeLeafMat = makeMat({ color: 0x254f1c, roughness: 0.92 });
      const crownCoreG = new THREE.DodecahedronGeometry(0.35, 1);
      const cardG = new THREE.PlaneGeometry(0.96, 0.96);

      // 5 diverging curved botanical boughs + inner shaded canopy + crossed blossom leaf cards
      const boughs = [
        { ang: 0.2, h: 1.88, r: 0.46 },
        { ang: 1.45, h: 1.98, r: 0.42 },
        { ang: 2.7, h: 1.84, r: 0.48 },
        { ang: 3.95, h: 2.02, r: 0.4 },
        { ang: 5.2, h: 1.92, r: 0.45 },
      ];
      for (const bg of boughs) {
        const bx = Math.cos(bg.ang) * bg.r;
        const bz = Math.sin(bg.ang) * bg.r;
        tube(
          [
            [0.01, 1.24, 0],
            [bx * 0.54, bg.h - 0.32, bz * 0.54],
            [bx, bg.h, bz],
          ],
          0.05,
          barkMat,
          7
        );

        const core = new THREE.Mesh(crownCoreG, shadeLeafMat);
        core.position.set(bx * 0.94, bg.h + 0.04, bz * 0.94);
        core.scale.set(0.92, 0.68, 0.92);
        inner.add(core);

        for (let ci = 0; ci < 3; ci++) {
          const card = new THREE.Mesh(cardG, blossomCardMat);
          card.position.set(bx * 1.05, bg.h + 0.12, bz * 1.05);
          card.rotation.set(
            ci === 2 ? Math.PI / 2 - 0.26 : 0.22,
            bg.ang + (ci * Math.PI) / 3,
            ci === 1 ? 0.32 : -0.2
          );
          card.scale.setScalar(0.84 + (ci % 2) * 0.18);
          card.userData.sharedGlbMat = true;
          inner.add(card);
        }
      }

      // Lush domed upper crown canopy
      const topCore = new THREE.Mesh(crownCoreG, shadeLeafMat);
      topCore.position.set(0, 2.32, 0);
      topCore.scale.set(1.14, 0.78, 1.14);
      inner.add(topCore);
      for (let ti = 0; ti < 6; ti++) {
        const ta = (ti / 6) * Math.PI * 2;
        const topCard = new THREE.Mesh(cardG, blossomCardMat);
        topCard.position.set(Math.cos(ta) * 0.22, 2.42 + (ti % 2) * 0.14, Math.sin(ta) * 0.22);
        topCard.rotation.set(0.48 + (ti % 2) * 0.3, ta, 0.18);
        topCard.scale.setScalar(0.98);
        topCard.userData.sharedGlbMat = true;
        inner.add(topCard);
      }
      break;
    }

    case 'royal_palm': {
      // Graceful ornamental courtyard palm in octagonal carved stone curb with collar rings & arching pinnate fronds
      const curbOuter = cyl(0.42, 0.44, 0.05, travertineMat, 0, 0.025, 0);
      curbOuter.geometry.dispose();
      curbOuter.geometry = new THREE.CylinderGeometry(0.42, 0.44, 0.05, 8);
      const curb = cyl(0.38, 0.4, 0.12, travertineMat, 0, 0.065, 0);
      curb.geometry.dispose();
      curb.geometry = new THREE.CylinderGeometry(0.38, 0.4, 0.12, 8);
      cyl(0.32, 0.34, 0.13, soilMat, 0, 0.07, 0);

      // Ringed gently curving palm trunk (9 tapered segments)
      for (let s = 0; s < 9; s++) {
        const t = s / 8;
        const px = Math.sin(t * 1.4) * 0.09;
        const pz = Math.cos(t * 1.2) * 0.04 - 0.04;
        const rBot = 0.118 - t * 0.038;
        const rTop = 0.104 - t * 0.036;
        const seg = cyl(rTop, rBot, 0.22, barkMat, px, 0.18 + s * 0.195, pz);
        seg.rotation.z = -Math.cos(t * 1.4) * 0.07;
      }
      // Crownshaft collar ring + green crownshaft + golden date clusters
      cyl(0.088, 0.094, 0.04, travertineMat, 0.088, 1.85, -0.02);
      cyl(0.078, 0.085, 0.36, leafGreen, 0.088, 2.02, -0.02);
      const dateMat = makeMat({ color: 0xd97706, roughness: 0.45 });
      for (let d = 0; d < 4; d++) {
        const da = (d / 4) * Math.PI * 2;
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), dateMat);
        pod.scale.set(0.8, 1.45, 0.8);
        pod.position.set(0.088 + Math.cos(da) * 0.1, 1.88, -0.02 + Math.sin(da) * 0.1);
        inner.add(pod);
      }

      // 13 Arching pinnate palm fronds built from bent multi-segment planes with palmFrond alpha cutout
      const frondGeom = new THREE.PlaneGeometry(0.7, 1.22, 2, 5);
      frondGeom.translate(0, 0.61, 0);
      const fPos = frondGeom.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < fPos.count; vi++) {
        const fy = Math.max(0, fPos.getY(vi));
        const norm = Math.min(1, fy / 1.22);
        fPos.setY(vi, fy);
        fPos.setZ(vi, -Math.pow(norm, 1.85) * 0.54);
      }
      fPos.needsUpdate = true;
      frondGeom.computeVertexNormals();
      frondGeom.computeBoundingBox();
      frondGeom.computeBoundingSphere();

      for (let fi = 0; fi < 13; fi++) {
        const tier = fi < 7 ? 0 : 1;
        const ang = (fi / (tier === 0 ? 7 : 6)) * Math.PI * 2 + tier * 0.36;
        const fPivot = new THREE.Group();
        fPivot.position.set(0.088, 2.16 + tier * 0.08, -0.02);
        fPivot.rotation.y = ang;
        const fMesh = new THREE.Mesh(frondGeom, palmCardMat);
        fMesh.rotation.x = tier === 0 ? 1.14 : 0.62;
        fMesh.userData.sharedGlbMat = true;
        fPivot.add(fMesh);
        inner.add(fPivot);
      }
      break;
    }

    case 'marble_fountain': {
      // Sculpted two-tier travertine marble garden fountain with translucent turquoise water & night glow
      const bronzeMat = makeMat({ color: 0xb48a48, roughness: 0.32, metalness: 0.78 });
      // Stepped octagonal plinth + carved stone basin rim
      const stepPlinth = cyl(0.51, 0.54, 0.055, travertineMat, 0, 0.028, 0);
      stepPlinth.geometry.dispose();
      stepPlinth.geometry = new THREE.CylinderGeometry(0.51, 0.54, 0.055, 8);
      const basinBase = cyl(0.45, 0.47, 0.2, travertineMat, 0, 0.13, 0);
      basinBase.geometry.dispose();
      basinBase.geometry = new THREE.CylinderGeometry(0.45, 0.47, 0.2, 8);
      const basinRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 16), travertineMat);
      basinRim.rotation.x = Math.PI / 2;
      basinRim.position.y = 0.235;
      basinRim.userData.sharedGlbMat = true;
      inner.add(basinRim);

      const waterPoolMat = makeMat({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.12,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.84,
        normalMap: textures.waterNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
      });
      const poolDisk = cyl(0.39, 0.39, 0.06, waterPoolMat, 0, 0.2, 0);
      poolDisk.userData.noCastShadow = true;

      // Central fluted marble pedestal + lower bowl + carved collar + upper finial spout
      cyl(0.09, 0.13, 0.42, travertineMat, 0, 0.4, 0);
      cyl(0.24, 0.09, 0.11, travertineMat, 0, 0.62, 0);
      const upperBowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.026, 6, 16), travertineMat);
      upperBowlRim.rotation.x = Math.PI / 2;
      upperBowlRim.position.y = 0.675;
      upperBowlRim.userData.sharedGlbMat = true;
      inner.add(upperBowlRim);

      const upperWater = cyl(0.2, 0.18, 0.03, waterPoolMat, 0, 0.67, 0);
      upperWater.userData.noCastShadow = true;
      cyl(0.05, 0.075, 0.24, travertineMat, 0, 0.78, 0);
      cyl(0.03, 0.045, 0.12, bronzeMat, 0, 0.94, 0);
      const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), bronzeMat);
      finialOrb.position.set(0, 1.01, 0);
      inner.add(finialOrb);

      // 4 Translucent arcing water jets cascading from upper bowl
      const fountainArcs: THREE.Mesh[] = [];
      for (let wi = 0; wi < 4; wi++) {
        const wa = (wi / 4) * Math.PI * 2 + 0.3;
        const arc = tube(
          [
            [Math.cos(wa) * 0.04, 0.98, Math.sin(wa) * 0.04],
            [Math.cos(wa) * 0.15, 0.9, Math.sin(wa) * 0.15],
            [Math.cos(wa) * 0.24, 0.66, Math.sin(wa) * 0.24],
          ],
          0.012,
          waterPoolMat,
          8
        );
        arc.userData.noCastShadow = true;
        fountainArcs.push(arc);
      }

      // 2 Subtle expanding water ripple rings across basin surface
      const fountainRipples: THREE.Mesh[] = [];
      const rippleGeom = new THREE.RingGeometry(0.11, 0.135, 20);
      for (let ri = 0; ri < 2; ri++) {
        const rippleMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const rippleMesh = new THREE.Mesh(rippleGeom, rippleMat);
        rippleMesh.rotation.x = -Math.PI / 2;
        rippleMesh.position.y = 0.233;
        rippleMesh.userData.noCastShadow = true;
        inner.add(rippleMesh);
        fountainRipples.push(rippleMesh);
      }

      addFloorHalo(2.15, 0x38bdf8, 0.44, 0, 0.026, 0);
      addBulbAura(0.26, 0x7dd3fc, 0.32, 0, 0.44, 0);
      outer.userData.smartLight = {
        kind: 'sign_lamp',
        localPos: [0, 0.58, 0],
        emissiveMats: [waterPoolMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      outer.userData.fountain = {
        arcs: fountainArcs,
        ripples: fountainRipples,
        waterMat: waterPoolMat,
      } as FountainRigMeta;
      break;
    }

    case 'rose_trellis': {
      // Limestone & cedar planter trough with lattice trellis and lush climbing roses
      box(0.84, 0.1, 0.48, travertineMat, 0, 0.05, 0);
      box(0.78, 0.28, 0.42, woodMat, 0, 0.24, 0);
      box(0.7, 0.22, 0.34, soilMat, 0, 0.3, 0);

      // Upright cedar trellis frame + cross slats behind trough
      box(0.06, 1.38, 0.06, warmTimber, -0.36, 0.96, -0.14);
      box(0.06, 1.38, 0.06, warmTimber, 0.36, 0.96, -0.14);
      box(0.8, 0.06, 0.07, warmTimber, 0, 1.66, -0.14);
      for (let h = 0; h < 5; h++) {
        box(0.72, 0.025, 0.02, woodMat, 0, 0.52 + h * 0.24, -0.14);
      }
      for (let v = -2; v <= 2; v++) {
        box(0.025, 1.24, 0.02, woodMat, v * 0.14, 1.02, -0.14);
      }

      // Layered climbing botanical rose & foliage cards across trellis face + planter base
      const roseCardG = new THREE.PlaneGeometry(0.56, 0.56);
      const cardPlacements: Array<[number, number, number, number]> = [
        [-0.16, 0.68, -0.06, 0.15],
        [0.16, 0.84, -0.05, -0.2],
        [-0.04, 1.22, -0.06, 0.25],
        [0.18, 1.38, -0.07, -0.15],
      ];
      for (const [cx, cy, cz, ry] of cardPlacements) {
        const card = new THREE.Mesh(roseCardG, roseCardMat);
        card.position.set(cx, cy, cz);
        card.rotation.set(0.08, ry, 0);
        card.userData.sharedGlbMat = true;
        inner.add(card);
      }
      // Sculpted 3D rose buds along front rim
      const roseMat = makeMat({ color: 0xe11d48, roughness: 0.45 });
      for (const [rx, ry, rz] of [
        [-0.22, 0.46, 0.08],
        [0.02, 0.48, 0.1],
        [0.24, 0.45, 0.07],
        [-0.18, 1.05, -0.02],
        [0.16, 1.36, -0.02],
      ]) {
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 5), roseMat);
        bud.position.set(rx, ry, rz);
        inner.add(bud);
      }
      break;
    }

    case 'zen_lantern': {
      // Carved basalt pagoda garden lantern on mossy river-stone pad with bamboo & warm lantern glow
      const basaltMat = makeMat({ color: 0x4b5563, roughness: 0.86, metalness: 0.04 });
      const pebbleMat = makeMat({ color: 0x9ca3af, roughness: 0.88 });
      const bambooMat = makeMat({ color: 0x5f8f38, roughness: 0.56 });
      const shojiGlowMat = makeMat({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.16,
        roughness: 0.3,
      });

      // Rounded stone pad & river pebbles
      cyl(0.42, 0.45, 0.06, pebbleMat, 0, 0.03, 0);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + 0.5;
        const st = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 5), basaltMat);
        st.scale.set(1.2, 0.5, 0.9);
        st.position.set(Math.cos(pa) * 0.28, 0.065, Math.sin(pa) * 0.28);
        inner.add(st);
      }

      // Twin green bamboo culms at rear corner
      for (const [bx, bz, bh] of [
        [-0.24, -0.22, 1.24],
        [-0.16, -0.26, 0.96],
      ]) {
        cyl(0.024, 0.028, bh, bambooMat, bx, 0.06 + bh / 2, bz);
        for (let ni = 1; ni <= 3; ni++) {
          cyl(0.032, 0.032, 0.02, darkSlate, bx, 0.06 + (bh * ni) / 4, bz);
        }
      }

      // Carved basalt lantern: 4-legged pedestal, hexagonal pillar, warm glowing firebox, swept pagoda roof
      for (const [lx, lz] of [
        [-0.11, -0.11],
        [0.11, -0.11],
        [-0.11, 0.11],
        [0.11, 0.11],
      ]) {
        box(0.07, 0.16, 0.07, basaltMat, lx, 0.14, lz);
      }
      cyl(0.16, 0.19, 0.08, basaltMat, 0.02, 0.24, 0.02);
      cyl(0.09, 0.11, 0.34, basaltMat, 0.02, 0.45, 0.02);
      cyl(0.19, 0.14, 0.08, basaltMat, 0.02, 0.64, 0.02);

      // Glowing shoji paper chamber framed by stone corner mullions
      const coreGlow = box(0.16, 0.22, 0.16, shojiGlowMat, 0.02, 0.78, 0.02);
      coreGlow.userData.noCastShadow = true;
      for (const [mx, mz] of [
        [-0.08, -0.08],
        [0.12, -0.08],
        [-0.08, 0.12],
        [0.12, 0.12],
      ]) {
        box(0.035, 0.24, 0.035, basaltMat, mx, 0.78, mz);
      }

      // Swept pagoda cap + lotus finial
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.17, 6), basaltMat);
      roof.position.set(0.02, 0.98, 0.02);
      inner.add(roof);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), basaltMat);
      finial.position.set(0.02, 1.09, 0.02);
      inner.add(finial);

      addFloorHalo(2.2, 0xffcc78, 0.44, 0.02, 0.026, 0.02);
      addBulbAura(0.24, 0xffe09a, 0.34, 0.02, 0.78, 0.02);
      outer.userData.smartLight = {
        kind: 'garden_lamp',
        localPos: [0.02, 0.82, 0.02],
        emissiveMats: [shojiGlowMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'garden_gazebo': {
      // Luxury 1x2 cedar pergola swing bench with waterproof cushions & warm hanging lanterns
      const cushionMat = makeMat({ color: 0xe7dfd1, roughness: 0.78 });
      const pillowCoralMat = makeMat({ color: 0xd96b52, roughness: 0.76 });
      const swingGlowMat = makeMat({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.14,
        roughness: 0.22,
      });

      // Limestone corner plinths + A-frame cedar uprights
      for (const pz of [-0.76, 0.76]) {
        box(0.68, 0.09, 0.2, travertineMat, 0, 0.045, pz);
        const legF = box(0.08, 2.08, 0.08, woodMat, 0.16, 1.1, pz);
        legF.rotation.z = 0.12;
        const legB = box(0.08, 2.08, 0.08, woodMat, -0.16, 1.1, pz);
        legB.rotation.z = -0.12;
      }
      // Top ridge beam + slatted pergola canopy roof
      box(0.1, 0.11, 1.88, woodMat, 0, 2.15, 0);
      box(0.86, 0.06, 1.86, warmTimber, 0, 2.22, 0);
      for (let rz = -0.82; rz <= 0.84; rz += 0.27) {
        box(0.98, 0.065, 0.065, woodMat, 0, 2.28, rz);
      }

      // Brushed steel suspension chains holding swing bench
      for (const pz of [-0.58, 0.58]) {
        cyl(0.012, 0.012, 1.62, silverMetal, 0.02, 1.32, pz);
        cyl(0.012, 0.012, 1.62, silverMetal, -0.14, 1.32, pz);
      }
      // Swing wooden frame + tufted ivory cushions + coral bolster pillows
      box(0.54, 0.06, 1.24, woodMat, 0.02, 0.44, 0);
      const backFrame = box(0.06, 0.42, 1.24, woodMat, -0.22, 0.66, 0);
      backFrame.rotation.z = 0.14;
      box(0.48, 0.09, 1.16, cushionMat, 0.04, 0.51, 0);
      const backCushion = box(0.09, 0.36, 1.14, cushionMat, -0.16, 0.69, 0);
      backCushion.rotation.z = 0.14;
      for (const pz of [-0.4, 0.4]) {
        const pill = box(0.14, 0.2, 0.26, pillowCoralMat, -0.06, 0.64, pz);
        pill.rotation.z = 0.28;
      }

      // Twin warm hanging lantern globes beneath pergola rafters
      for (const lz of [-0.38, 0.38]) {
        cyl(0.01, 0.01, 0.18, darkSlate, 0.26, 2.08, lz);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), swingGlowMat);
        orb.position.set(0.26, 1.98, lz);
        orb.userData.noCastShadow = true;
        inner.add(orb);
        addBulbAura(0.18, 0xffe4a8, 0.32, 0.26, 1.98, lz);
      }
      addFloorHalo(2.45, 0xffd584, 0.4, 0, 0.026, 0);
      outer.userData.smartLight = {
        kind: 'garden_lamp',
        localPos: [0.1, 2.02, 0],
        emissiveMats: [swingGlowMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'solar_panel': {
      // Full-scale 2x2 dual-module commercial monocrystalline ground-mounted solar array
      const galvSteel = makeMat({ color: 0x94a3b8, roughness: 0.34, metalness: 0.8 });
      const warningYellow = makeMat({ color: 0xfacc15, roughness: 0.45, metalness: 0.1 });

      // 4 precast concrete footing piers with bolted galvanized base plates
      for (const bx of [-0.58, 0.58]) {
        for (const bz of [-0.54, 0.56]) {
          box(0.26, 0.11, 0.3, travertineMat, bx, 0.055, bz);
          box(0.15, 0.022, 0.15, galvSteel, bx, 0.12, bz);
        }
        // Rear tall stanchion & front short stanchion
        box(0.068, 1.08, 0.068, galvSteel, bx, 0.66, -0.54);
        box(0.068, 0.38, 0.068, galvSteel, bx, 0.31, 0.56);

        // Diagonal compression brace supporting rear overhang
        const diag = box(0.044, 0.92, 0.044, galvSteel, bx, 0.62, -0.1);
        diag.rotation.x = 0.72;

        // Sloped steel rafter beam resting atop stanchions
        const rafter = box(0.056, 0.068, 1.52, galvSteel, bx, 0.86, 0.01);
        rafter.rotation.x = 0.52;
      }

      // Rear horizontal strut & X-bracing for authentic ground-mount racking
      box(1.22, 0.048, 0.048, galvSteel, 0, 0.66, -0.54);
      const xBraceA = box(0.028, 1.38, 0.024, galvSteel, 0, 0.66, -0.55);
      xBraceA.rotation.z = 1.06;
      const xBraceB = box(0.028, 1.38, 0.024, galvSteel, 0, 0.66, -0.55);
      xBraceB.rotation.z = -1.06;

      // Tilted Solar Array Assembly (30deg sun-facing tilt toward +Z south)
      const tiltGroup = new THREE.Group();
      tiltGroup.position.set(0, 0.91, 0.01);
      tiltGroup.rotation.x = 0.52;

      // Twin horizontal extruded aluminum C-channel mounting rails spanning both panels
      for (const rz of [-0.46, 0.46]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.046, 0.052), galvSteel);
        rail.position.set(0, -0.042, rz);
        tiltGroup.add(rail);
      }

      // Two full-height 72-cell half-cut monocrystalline PV modules side by side
      const modW = 0.9;
      const modD = 1.66;
      const frameT = 0.044;
      const railRim = 0.032;

      for (const mx of [-0.47, 0.47]) {
        const modGroup = new THREE.Group();
        modGroup.position.set(mx, 0, 0);

        // Protective white/slate Tedlar backsheet base
        const backsheet = new THREE.Mesh(
          new THREE.BoxGeometry(modW - railRim * 1.4, 0.024, modD - railRim * 1.4),
          darkSlate
        );
        backsheet.position.y = -0.008;
        backsheet.userData.sharedGlbMat = true;

        // 4 brushed anodized aluminum perimeter frame rails
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(modW, frameT, railRim), silverMetal);
        railTop.position.z = -modD * 0.5 + railRim * 0.5;
        railTop.userData.sharedGlbMat = true;
        const railBot = new THREE.Mesh(new THREE.BoxGeometry(modW, frameT, railRim), silverMetal);
        railBot.position.z = modD * 0.5 - railRim * 0.5;
        railBot.userData.sharedGlbMat = true;
        const railLeft = new THREE.Mesh(new THREE.BoxGeometry(railRim, frameT, modD - railRim * 2), silverMetal);
        railLeft.position.x = -modW * 0.5 + railRim * 0.5;
        railLeft.userData.sharedGlbMat = true;
        const railRight = new THREE.Mesh(new THREE.BoxGeometry(railRim, frameT, modD - railRim * 2), silverMetal);
        railRight.position.x = modW * 0.5 - railRim * 0.5;
        railRight.userData.sharedGlbMat = true;

        // Tempered photovoltaic silicon glass top face
        const glassFace = new THREE.Mesh(
          new THREE.PlaneGeometry(modW - railRim * 1.9, modD - railRim * 1.9),
          solarCellMat
        );
        glassFace.rotation.x = -Math.PI / 2;
        glassFace.position.y = 0.015;
        glassFace.userData.sharedGlbMat = true;
        glassFace.userData.noCastShadow = true;

        // Rear IP68 junction box
        const jBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.14), darkSlate);
        jBox.position.set(0, -0.036, -0.28);
        jBox.userData.sharedGlbMat = true;

        modGroup.add(backsheet, railTop, railBot, railLeft, railRight, glassFace, jBox);
        tiltGroup.add(modGroup);
      }

      // Stainless steel mid-clamps & outer end-clamps holding panels to the C-rails
      for (const rz of [-0.46, 0.46]) {
        for (const cx of [-0.94, 0, 0.94]) {
          const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.056, 0.058), darkSlate);
          clamp.position.set(cx, 0.006, rz);
          clamp.userData.sharedGlbMat = true;
          tiltGroup.add(clamp);
        }
      }

      inner.add(tiltGroup);

      // Post-mounted grid-tie string inverter / DC combiner box with LED & safety stripe
      box(0.32, 0.36, 0.14, silverMetal, 0, 0.72, -0.63);
      box(0.28, 0.05, 0.02, warningYellow, 0, 0.59, -0.695);
      const statusLed = box(
        0.042,
        0.022,
        0.02,
        makeMat({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.85 }),
        0.09,
        0.84,
        -0.695
      );
      statusLed.userData.noCastShadow = true;

      // Coiled DC home-run cables & vertical armored conduit into grass
      tube(
        [
          [-0.42, 0.96, -0.34],
          [-0.2, 0.82, -0.52],
          [0, 0.74, -0.6],
        ],
        0.015,
        blackRubber,
        8
      );
      tube(
        [
          [0.42, 0.96, -0.34],
          [0.2, 0.82, -0.52],
          [0, 0.74, -0.6],
        ],
        0.015,
        blackRubber,
        8
      );
      cyl(0.018, 0.018, 0.56, darkSlate, 0, 0.28, -0.63);
      break;
    }

    case 'therason_sign': {
      // Realistic weathered outdoor clinic monument billboard:
      // Tapered double-sided cabinet tilts both graphic faces ~8.5 deg upward so the bold navy/gold/white
      // typography reads crisply both from street level AND from far overhead isometric camera angles.
      const panelW = 3.42; // spans X cleanly when rotation=1 (crosswise facing South & North!)
      const panelH = 1.82;
      const tilt = 0.15; // ~8.6 deg upward tilt
      const dy = panelH * Math.cos(tilt);
      const dx = (panelH / 2) * Math.sin(tilt);
      const halfTopX = 0.085;
      const halfBotX = halfTopX + 2 * dx;
      const faceCenterX = halfTopX + dx + 0.022;
      const panelCenterY = 2.94; // bottom edge y≈2.03 (clear above walls & pedestrians), top y≈3.85
      const legOffsetZ = 1.32;
      const legH = 2.92;

      const legSteelMat = makeMat({
        color: 0x162d4c,
        roughness: 0.56,
        metalness: 0.48,
        envMapIntensity: 0.65,
      });
      const legBracketMat = makeMat({
        color: 0x1d2633,
        roughness: 0.62,
        metalness: 0.64,
      });
      const frameAlumMat = makeMat({
        color: 0x8d97a3,
        roughness: 0.44,
        metalness: 0.72,
        envMapIntensity: 0.85,
      });
      const goldTrimMat = makeMat({
        color: 0xd99a1e,
        roughness: 0.42,
        metalness: 0.56,
      });
      const concreteFootingMat = makeMat({
        color: 0x918778,
        roughness: 0.96,
        metalness: 0.0,
      });
      const cabinetBodyMat = makeMat({
        color: 0x122238,
        roughness: 0.64,
        metalness: 0.36,
      });

      // Anchored weathered concrete piers, bolted steel baseplates, gusset ribs & twin painted steel posts
      for (const lz of [-legOffsetZ, legOffsetZ]) {
        const pier = box(0.38, 0.14, 0.38, concreteFootingMat, 0, 0.07, lz);
        pier.receiveShadow = true;
        const skirt = box(0.46, 0.06, 0.46, concreteFootingMat, 0, 0.03, lz);
        skirt.receiveShadow = true;
        // Heavy bolted baseplate
        box(0.28, 0.028, 0.28, legBracketMat, 0, 0.154, lz);
        for (const bx of [-0.095, 0.095]) {
          for (const bz of [-0.095, 0.095]) {
            cyl(0.014, 0.014, 0.036, frameAlumMat, bx, 0.172, lz + bz);
          }
        }
        // Welded base gusset plates stabilizing post against wind
        box(0.24, 0.16, 0.024, legBracketMat, 0, 0.24, lz + 0.075);
        box(0.24, 0.16, 0.024, legBracketMat, 0, 0.24, lz - 0.075);
        // Main weathered navy-slate square steel post
        const leg = box(0.14, legH, 0.14, legSteelMat, 0, 0.16 + legH / 2, lz);
        leg.castShadow = true;
        // Bolted collar clamps & bottom weld collar
        box(0.185, 0.045, 0.185, legBracketMat, 0, panelCenterY - dy / 2 - 0.04, lz);
        box(0.165, 0.1, 0.185, legBracketMat, 0, panelCenterY - dy / 2 + 0.16, lz);
        box(0.165, 0.1, 0.185, legBracketMat, 0, panelCenterY + dy / 2 - 0.18, lz);
      }

      // Slim dark steel conduit pipe running up the north leg for the overhead floodlights
      cyl(0.016, 0.016, panelCenterY + dy / 2 - 0.18, legBracketMat, 0.088, (panelCenterY + dy / 2) / 2, -legOffsetZ - 0.055);

      // Structural horizontal cross-braces between posts inside cabinet depth
      box(0.08, 0.08, legOffsetZ * 2, legBracketMat, 0, panelCenterY - dy / 2 + 0.16, 0);
      box(0.08, 0.08, legOffsetZ * 2, legBracketMat, 0, panelCenterY + dy / 2 - 0.18, 0);

      // Tapered architectural trapezoidal steel cabinet core (wider at bottom, sleeker at top)
      const cabShape = new THREE.Shape();
      cabShape.moveTo(-halfBotX, -dy / 2);
      cabShape.lineTo(halfBotX, -dy / 2);
      cabShape.lineTo(halfTopX, dy / 2);
      cabShape.lineTo(-halfTopX, dy / 2);
      cabShape.closePath();
      const cabGeom = new THREE.ExtrudeGeometry(cabShape, {
        depth: panelW + 0.04,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.018,
        bevelSegments: 2,
      });
      cabGeom.translate(0, 0, -(panelW + 0.04) / 2);
      const cabinet = new THREE.Mesh(cabGeom, cabinetBodyMat);
      cabinet.position.set(0, panelCenterY, 0);
      cabinet.castShadow = true;
      cabinet.receiveShadow = true;
      inner.add(cabinet);

      // Satin weathered anodized-aluminum bezel rails wrapping top, bottom & tilted side edges
      const bezelT = 0.048;
      // Top protective rain-hood cap + unmistakable warm amber-gold ridge stripe (reads sharply from overhead!)
      const topHood = box(halfTopX * 2 + 0.18, 0.055, panelW + bezelT * 2 + 0.1, legBracketMat, 0, panelCenterY + dy / 2 + 0.045, 0);
      topHood.castShadow = true;
      const topGoldCap = box(halfTopX * 2 + 0.14, 0.022, panelW + bezelT * 2 + 0.04, goldTrimMat, 0, panelCenterY + dy / 2 + 0.082, 0);
      topGoldCap.userData.noCastShadow = true;
      // Bottom anodized aluminum lip rail
      box(halfBotX * 2 + 0.09, bezelT, panelW + bezelT * 2 + 0.04, frameAlumMat, 0, panelCenterY - dy / 2 - bezelT / 2 - 0.012, 0);

      // Side angled bezel rails matching exact face tilt
      for (const side of [1, -1]) {
        for (const ez of [-panelW / 2 - bezelT / 2, panelW / 2 + bezelT / 2]) {
          const rail = box(0.055, panelH + bezelT * 1.4, bezelT, frameAlumMat, side * (halfTopX + dx + 0.008), panelCenterY, ez);
          rail.rotation.z = side * tilt;
        }
        // Subtle mid-top & mid-bottom corner rivets on outer aluminum face frame
        const botRim = box(0.042, bezelT, panelW + bezelT * 2, frameAlumMat, side * (halfBotX + 0.018), panelCenterY - dy / 2 + 0.006, 0);
        botRim.rotation.z = side * tilt;
        const topRim = box(0.042, bezelT, panelW + bezelT * 2, frameAlumMat, side * (halfTopX + 0.018), panelCenterY + dy / 2 - 0.006, 0);
        topRim.rotation.z = side * tilt;
      }

      // Double-sided high-contrast matte flex-vinyl graphic face with negative mipmap LOD bias
      const faceMat = applyCrispSignageShader(
        makeMat({
          map: textures.therasonMonument,
          emissiveMap: textures.therasonMonument,
          emissive: 0xffffff,
          emissiveIntensity: 0.44,
          roughness: 0.86,
          metalness: 0.0,
          envMapIntensity: 0.06,
        }),
        -1.35
      );
      const faceGeom = new THREE.PlaneGeometry(panelW, panelH);

      // Front face (+X, facing East main road & default camera) — tilted upward, reads left-to-right!
      const faceFront = new THREE.Mesh(faceGeom, faceMat);
      faceFront.rotation.order = 'YXZ';
      faceFront.rotation.y = Math.PI / 2;
      faceFront.rotation.x = -tilt;
      faceFront.position.set(faceCenterX, panelCenterY, 0);
      faceFront.userData.noCastShadow = true;
      faceFront.receiveShadow = true;

      // Back face (-X, facing courtyard / West) — tilted upward, also reads left-to-right!
      const faceBack = new THREE.Mesh(faceGeom, faceMat);
      faceBack.rotation.order = 'YXZ';
      faceBack.rotation.y = -Math.PI / 2;
      faceBack.rotation.x = -tilt;
      faceBack.position.set(-faceCenterX, panelCenterY, 0);
      faceBack.userData.noCastShadow = true;
      faceBack.receiveShadow = true;
      inner.add(faceFront, faceBack);

      // Twin realistic powder-coated LED floodlight fixtures projecting slightly from top hood
      const ledBarMat = makeMat({
        color: 0xf8fafc,
        emissive: 0xfff1cf,
        emissiveIntensity: 0.16,
        roughness: 0.25,
      });
      for (const side of [1, -1]) {
        for (const fz of [-1.04, 1.04]) {
          // Projecting dark steel arm
          box(0.32, 0.028, 0.03, legBracketMat, side * (halfTopX + 0.15), panelCenterY + dy / 2 + 0.11, fz);
          // Rectangular angled floodlight head aimed inward onto billboard graphic face
          const head = box(0.11, 0.04, 0.3, legBracketMat, side * (halfTopX + 0.31), panelCenterY + dy / 2 + 0.095, fz);
          head.rotation.z = -side * 0.38;
          const strip = box(0.08, 0.016, 0.24, ledBarMat, side * (halfTopX + 0.305), panelCenterY + dy / 2 + 0.078, fz);
          strip.rotation.z = -side * 0.38;
          strip.userData.noCastShadow = true;
        }
      }

      addFloorHalo(3.0, 0xfde68a, 0.2, 0.65, 0.026, 0);
      addFloorHalo(3.0, 0xfde68a, 0.2, -0.65, 0.026, 0);
      outer.userData.smartLight = {
        kind: 'sign_lamp',
        localPos: [0, panelCenterY + dy / 2, 0],
        emissiveMats: [ledBarMat],
        softEmissiveMats: [faceMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'office_desk': {
      // Modern physician consultation desk with beveled oak top, modesty panel, drawer pedestal & dual monitors
      const oakMat = makeMat({ color: 0xa47148, roughness: 0.46, metalness: 0.04 });
      const legSteelMat = makeMat({ color: 0x334155, roughness: 0.36, metalness: 0.58 });
      for (const lx of [-0.74, 0.74]) {
        for (const lz of [-0.26, 0.26]) {
          box(0.055, 0.68, 0.055, legSteelMat, lx, 0.34, lz);
        }
        box(0.055, 0.04, 0.56, legSteelMat, lx, 0.14, 0);
      }
      // Privacy modesty panel & right drawer cabinet
      box(1.42, 0.34, 0.026, legSteelMat, 0, 0.48, -0.25);
      bevelBox(0.36, 0.54, 0.52, 0.014, 0.006, whiteBody, 0.53, 0.39, 0.01);
      for (const dy of [0.24, 0.40, 0.56]) {
        box(0.14, 0.016, 0.018, silverMetal, 0.53, dy, 0.278).userData.noCastShadow = true;
      }
      bevelBox(1.68, 0.052, 0.70, 0.022, 0.008, oakMat, 0, 0.706, 0);
      // Twin crisp clinic monitors on slim aluminum arms
      for (const mx of [-0.28, 0.28]) {
        bevelBox(0.14, 0.012, 0.11, 0.008, 0.003, silverMetal, mx, 0.738, -0.15);
        box(0.03, 0.12, 0.02, silverMetal, mx, 0.80, -0.16);
        bevelBox(0.46, 0.28, 0.022, 0.01, 0.004, darkSlate, mx, 0.985, -0.145);
        const scr = box(
          0.425,
          0.24,
          0.01,
          makeMat({ map: textures.ecgScreen, emissive: 0x38bdf8, emissiveIntensity: 0.36 }),
          mx,
          0.985,
          -0.132
        );
        scr.userData.noCastShadow = true;
      }
      // Keyboard, mouse & ceramic coffee mug
      box(0.32, 0.012, 0.105, darkSlate, -0.02, 0.738, 0.09).userData.noCastShadow = true;
      bevelBox(0.045, 0.02, 0.072, 0.01, 0.004, legSteelMat, 0.22, 0.742, 0.09).userData.noCastShadow = true;
      cyl(0.032, 0.028, 0.072, whiteBody, -0.62, 0.768, 0.08);
      // Ergonomic rolling desk chair
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const arm = box(0.024, 0.02, 0.21, silverMetal, Math.sin(ang) * 0.11, 0.06, 0.38 + Math.cos(ang) * 0.11);
        arm.rotation.y = ang;
      }
      cyl(0.032, 0.042, 0.29, legSteelMat, 0, 0.21, 0.38);
      bevelBox(0.42, 0.072, 0.40, 0.024, 0.01, blueUpholstery, 0, 0.39, 0.38);
      bevelBox(0.40, 0.44, 0.068, 0.024, 0.01, blueUpholstery, 0, 0.64, 0.54);
      inner.scale.setScalar(0.86);
      break;
    }

    case 'supply_shelf': {
      // Modern open-frame steel & walnut clinical physiotherapy supply rack
      const rackFrameMat = makeMat({ color: 0x263244, roughness: 0.38, metalness: 0.62 });
      const rackShelfMat = makeMat({ color: 0x9c6b42, roughness: 0.48, metalness: 0.05 });
      const rackBinTealMat = makeMat({ color: 0x0e7490, roughness: 0.42 });
      const rackBinBlueMat = makeMat({ color: 0x1d63ed, roughness: 0.42 });
      const rackBinWhiteMat = makeMat({ color: 0xf1f5f9, roughness: 0.46 });
      const rackLabelMat = makeMat({ color: 0xffffff, roughness: 0.32 });

      // 4 slim steel corner uprights with rubber floor glides
      for (const lx of [-0.74, 0.74]) {
        for (const lz of [-0.21, 0.21]) {
          cyl(0.024, 0.028, 0.026, blackRubber, lx, 0.013, lz);
          box(0.034, 1.56, 0.034, rackFrameMat, lx, 0.79, lz);
        }
      }
      // Subtle diagonal X-bracing bars along the back panel
      const braceLen = Math.hypot(1.48, 1.32);
      const braceAng = Math.atan2(1.48, 1.32);
      for (const dir of [-1, 1]) {
        const br = box(0.018, braceLen, 0.014, rackFrameMat, 0, 0.80, -0.21);
        br.rotation.z = dir * braceAng;
      }

      // 4 beveled walnut shelves with slim charcoal front trim rail
      const shelfYs = [0.22, 0.62, 1.02, 1.42];
      for (const sy of shelfYs) {
        bevelBox(1.50, 0.032, 0.43, 0.01, 0.004, rackShelfMat, 0, sy, 0);
        box(1.48, 0.014, 0.014, rackFrameMat, 0, sy, 0.218).userData.noCastShadow = true;
      }

      // Shelf 1 (y = 0.22): Rolled physiotherapy yoga mats & blue foam rollers
      const matCols = [0x0b3d91, 0x0d9488, 0x1d63ed, 0x475569];
      for (let mi = 0; mi < 4; mi++) {
        const mx = -0.52 + mi * 0.22;
        const roller = cyl(0.068, 0.068, 0.36, makeMat({ color: matCols[mi], roughness: 0.72 }), mx, 0.305, 0.01);
        roller.rotation.x = Math.PI / 2;
      }
      // Heavy labeled archive box beside mats
      bevelBox(0.36, 0.24, 0.32, 0.014, 0.005, rackBinTealMat, 0.46, 0.356, 0);
      box(0.14, 0.05, 0.01, rackLabelMat, 0.46, 0.38, 0.163).userData.noCastShadow = true;

      // Shelf 2 (y = 0.62): Crisp multi-layered folded clinic towels
      const towelStackColors = [0xf8fafc, 0xbae6fd, 0x0284c7, 0x0d9488];
      for (let ti = 0; ti < 4; ti++) {
        const tx = -0.52 + ti * 0.34;
        const count = ti % 2 === 0 ? 3 : 2;
        for (let st = 0; st < count; st++) {
          const tMat = makeMat({ color: towelStackColors[(ti + st) % towelStackColors.length], roughness: 0.85 });
          const tw = bevelBox(0.27, 0.052, 0.31, 0.016, 0.008, tMat, tx, 0.662 + st * 0.052, 0.015);
          tw.rotation.y = (st % 2 === 0 ? 1 : -1) * 0.03;
        }
      }

      // Shelf 3 (y = 1.02): Labeled medical organizer bins + resistance band rolls
      const binSpecs: Array<[number, THREE.MeshStandardMaterial]> = [
        [-0.48, rackBinBlueMat],
        [-0.12, rackBinWhiteMat],
        [0.24, rackBinTealMat],
      ];
      for (const [bx, bMat] of binSpecs) {
        bevelBox(0.30, 0.19, 0.30, 0.016, 0.006, bMat, bx, 1.132, 0.01);
        box(0.11, 0.042, 0.008, bMat === rackBinWhiteMat ? rackBinBlueMat : rackLabelMat, bx, 1.16, 0.164).userData.noCastShadow = true;
        box(0.085, 0.022, 0.01, darkSlate, bx, 1.195, 0.164).userData.noCastShadow = true;
      }
      // Small rolled elastic therapy bands stacked neatly on right edge
      for (let ri = 0; ri < 3; ri++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.016, 8, 18), makeMat({ color: ri === 0 ? 0xf59e0b : ri === 1 ? 0xe11d48 : 0x0ea5e9, roughness: 0.55 }));
        band.rotation.x = Math.PI / 2;
        band.position.set(0.56, 1.055 + ri * 0.032, 0.03);
        inner.add(band);
      }

      // Shelf 4 (y = 1.42): Ultrasound gel bottles, pump sanitizers & cotton jar
      const bottleSpecs = [
        { x: -0.54, h: 0.22, col: 0x0284c7, pump: true },
        { x: -0.36, h: 0.19, col: 0xf8fafc, pump: true },
        { x: -0.18, h: 0.24, col: 0x1d63ed, pump: false },
        { x: 0.02, h: 0.18, col: 0x0d9488, pump: true },
      ];
      for (const b of bottleSpecs) {
        cyl(0.046, 0.05, b.h, makeMat({ color: b.col, roughness: 0.28 }), b.x, 1.436 + b.h * 0.5, 0.03);
        cyl(0.022, 0.026, 0.03, whiteBody, b.x, 1.436 + b.h + 0.015, 0.03);
        if (b.pump) {
          box(0.055, 0.014, 0.018, whiteBody, b.x + 0.015, 1.436 + b.h + 0.036, 0.03).userData.noCastShadow = true;
        }
      }
      // Clear lidded cotton swab jar + folded drape box on right side
      cyl(0.058, 0.058, 0.15, frostGlassMat, 0.28, 1.512, 0.02);
      cyl(0.062, 0.062, 0.022, silverMetal, 0.28, 1.592, 0.02);
      bevelBox(0.28, 0.14, 0.26, 0.01, 0.004, rackBinWhiteMat, 0.54, 1.506, 0.01);
      box(0.22, 0.016, 0.06, rackBinBlueMat, 0.54, 1.578, 0.01).userData.noCastShadow = true;

      inner.scale.set(0.95, 0.94, 0.95);
      break;
    }

    case 'skeleton_stand': {
      // High-detail educational anatomical human skeleton on 5-caster chrome medical rolling stand
      const boneMat = makeMat({ color: 0xf2ece0, roughness: 0.48, metalness: 0.04 });
      const boneShadeMat = makeMat({ color: 0xded5c3, roughness: 0.54, metalness: 0.03 });
      const cartilageMat = makeMat({ color: 0xd5e3ea, roughness: 0.36, metalness: 0.04 });
      const discTeachMat = makeMat({
        color: 0xe11d48,
        emissive: 0x9f1239,
        emissiveIntensity: 0.32,
        roughness: 0.35,
      });
      const cavityMat = makeMat({ color: 0x221b15, roughness: 0.88 });
      const toothMat = makeMat({ color: 0xfaf8f2, roughness: 0.28 });

      // 1. Mobile 5-star wheeled base & telescopic steel stand
      cyl(0.038, 0.045, 0.055, silverMetal, 0, 0.068, -0.04);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + 0.3;
        const arm = box(0.026, 0.022, 0.24, silverMetal, Math.sin(ang) * 0.12, 0.058, -0.04 + Math.cos(ang) * 0.12);
        arm.rotation.y = ang;
        const wheel = cyl(0.022, 0.022, 0.018, blackRubber, Math.sin(ang) * 0.22, 0.022, -0.04 + Math.cos(ang) * 0.22);
        wheel.rotation.z = Math.PI / 2;
        wheel.rotation.y = ang;
      }
      // Vertical chrome rod + pelvic mount bracket
      cyl(0.014, 0.016, 0.96, silverMetal, 0, 0.54, -0.055);
      cyl(0.022, 0.022, 0.04, blackRubber, 0, 0.48, -0.055);
      box(0.024, 0.024, 0.06, silverMetal, 0, 0.89, -0.025);

      const addJoint = (r: number, x: number, y: number, z: number, mat = boneMat) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mat);
        m.position.set(x, y, z);
        inner.add(m);
        return m;
      };

      // 2. Articulated Lower Limbs (Feet, Tibia+Fibula, Patellae, Angled Femurs)
      for (const side of [-1, 1]) {
        const footX = side * 0.095;
        const kneeX = side * 0.082;
        const hipX = side * 0.105;

        // Articulated foot: calcaneus heel + arched midfoot + metatarsals + 4 phalanges ridge
        box(0.042, 0.032, 0.05, boneShadeMat, footX, 0.145, -0.01);
        const arch = box(0.044, 0.024, 0.088, boneMat, footX, 0.146, 0.042);
        arch.rotation.x = 0.16;
        for (let t = 0; t < 4; t++) {
          box(0.008, 0.014, 0.036, boneShadeMat, footX + (t - 1.5) * 0.011, 0.132, 0.096);
        }
        addJoint(0.021, footX, 0.172, 0.006); // ankle talus

        // Twin Tibia (medial/thicker) + Fibula (lateral/slender)
        tube([[footX - side * 0.006, 0.178, 0.008], [kneeX - side * 0.008, 0.515, 0.02]], 0.015, boneMat, 6);
        tube([[footX + side * 0.014, 0.178, 0.002], [kneeX + side * 0.016, 0.495, 0.006]], 0.007, boneShadeMat, 6);

        // Femoral condyles + tibial plateau + patella kneecap
        addJoint(0.024, kneeX, 0.53, 0.018);
        const patella = addJoint(0.014, kneeX, 0.535, 0.044, boneShadeMat);
        patella.scale.set(1, 1.15, 0.55);

        // Femur shaft angling naturally outward to greater trochanter + femoral neck to acetabulum
        tube(
          [
            [kneeX, 0.54, 0.018],
            [hipX + side * 0.018, 0.72, 0.016],
            [hipX + side * 0.024, 0.855, 0.014],
          ],
          0.018,
          boneMat,
          8
        );
        tube(
          [
            [hipX + side * 0.022, 0.855, 0.014],
            [hipX - side * 0.016, 0.885, 0.014],
          ],
          0.014,
          boneMat,
          4
        );
        addJoint(0.022, hipX - side * 0.018, 0.886, 0.014); // femoral head
      }

      // 3. Sculpted Anatomical Pelvis (Sacrum, Iliac Wings, Pubic Symphysis, Ischial Loops)
      const sacrum = box(0.088, 0.115, 0.036, boneShadeMat, 0, 0.91, -0.028);
      sacrum.rotation.x = 0.22;
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.046, 0.098, 8), boneMat);
        wing.scale.set(0.32, 1.0, 0.92);
        wing.position.set(side * 0.105, 0.945, 0.008);
        wing.rotation.z = side * -0.46;
        wing.rotation.y = side * 0.42;
        inner.add(wing);

        // Iliac crest rim & pubic arch loop
        tube(
          [
            [side * 0.04, 0.94, -0.024],
            [side * 0.132, 0.985, -0.004],
            [side * 0.125, 0.945, 0.048],
            [side * 0.068, 0.87, 0.056],
            [side * 0.012, 0.848, 0.048],
          ],
          0.013,
          boneMat,
          10
        );
        tube(
          [
            [side * 0.016, 0.848, 0.046],
            [side * 0.075, 0.822, 0.014],
            [side * 0.088, 0.875, 0.002],
          ],
          0.011,
          boneShadeMat,
          6
        );
      }
      box(0.024, 0.032, 0.018, cartilageMat, 0, 0.848, 0.048); // pubic symphysis

      // 4. Articulated Vertebral Column (Lumbar -> Thoracic -> Cervical) + Highlighted L4-L5 Teaching Disc
      const numVert = 21;
      for (let vi = 0; vi < numVert; vi++) {
        const t = vi / (numVert - 1); // 0 = L5, 1 = C1
        const vy = 0.96 + t * 0.56;
        // Anatomical S-curve (lumbar lordosis, thoracic kyphosis, cervical lordosis)
        const vz =
          -0.02 +
          Math.sin(t * Math.PI) * -0.028 +
          (t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 0.026 : 0) +
          (t > 0.78 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.018 : 0);
        const radius = 0.026 - t * 0.011;
        cyl(radius, radius * 1.04, 0.019, boneMat, 0, vy, vz);
        // Intervertebral cartilage disc (L4-L5 highlighted crimson for clinical teaching clarity)
        if (vi < numVert - 1) {
          const isTeachingDisc = vi === 1;
          cyl(
            radius * 0.98,
            radius * 0.98,
            0.008,
            isTeachingDisc ? discTeachMat : cartilageMat,
            0,
            vy + 0.013,
            vz
          );
        }
        // Posterior spinous process + transverse knobs
        const sp = box(0.009, 0.011, 0.024, boneShadeMat, 0, vy - 0.003, vz - radius - 0.008);
        sp.rotation.x = 0.38;
      }

      // 5. Open Thoracic Ribcage (10 true/false curved rib pairs + 2 floating pairs + Manubrium/Sternum)
      // Sternum (Manubrium, Body, Xiphoid)
      box(0.056, 0.05, 0.016, boneMat, 0, 1.355, 0.068);
      box(0.03, 0.14, 0.014, boneMat, 0, 1.26, 0.082);
      box(0.014, 0.032, 0.01, cartilageMat, 0, 1.175, 0.08);

      const ribPairs = 10;
      for (let ri = 0; ri < ribPairs; ri++) {
        const rt = ri / (ribPairs - 1); // 0 = top rib 1, 1 = rib 10
        const backY = 1.385 - rt * 0.255;
        const frontY = 1.365 - rt * 0.27;
        const spreadX = 0.072 + Math.sin(Math.pow(rt, 0.72) * Math.PI * 0.88) * 0.078;
        const frontZ = 0.055 + Math.sin(rt * Math.PI * 0.78) * 0.038;
        const backZ = -0.042;
        const attachesSternum = ri < 7;

        for (const side of [-1, 1]) {
          const ribMat = ri >= 5 && ri < 8 ? boneMat : boneMat;
          const endX = attachesSternum ? side * 0.016 : side * (0.042 + (ri - 6) * 0.016);
          const endY = attachesSternum ? frontY : frontY - 0.018;
          const endZ = attachesSternum ? frontZ + 0.024 : frontZ - 0.004;
          tube(
            [
              [side * 0.016, backY, backZ],
              [side * (spreadX * 0.72), backY - 0.008, backZ - 0.006],
              [side * spreadX, (backY + frontY) * 0.5, 0.015],
              [side * (spreadX * 0.76), frontY + 0.006, frontZ + 0.012],
              [endX, endY, endZ],
            ],
            0.0068,
            ribMat,
            10
          );
          if (ri >= 7 && ri < 9) {
            // Costal cartilage sweep connecting false ribs upward toward costal margin
            tube(
              [
                [endX, endY, endZ],
                [side * 0.03, endY + 0.04, frontZ + 0.018],
              ],
              0.0055,
              cartilageMat,
              4
            );
          }
        }
      }

      // 6. Shoulder Girdle (S-Curved Clavicles + Dorsal Scapulae) & Articulated Arms + Hands
      for (const side of [-1, 1]) {
        // S-curved Clavicle collarbone
        tube(
          [
            [side * 0.022, 1.375, 0.064],
            [side * 0.085, 1.385, 0.052],
            [side * 0.168, 1.39, 0.018],
          ],
          0.0095,
          boneMat,
          7
        );
        // Dorsal Scapula shoulder blade
        const scap = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.125, 3), boneShadeMat);
        scap.scale.set(0.92, 1, 0.22);
        scap.position.set(side * 0.095, 1.32, -0.068);
        scap.rotation.z = Math.PI + side * 0.16;
        scap.rotation.y = side * -0.22;
        inner.add(scap);

        const shX = side * 0.175;
        const elbX = side * 0.195;
        const wrX = side * 0.205;
        addJoint(0.022, shX, 1.37, 0.008); // humeral head

        // Humerus
        tube([[shX, 1.37, 0.008], [elbX, 1.12, 0.002]], 0.014, boneMat, 6);
        addJoint(0.018, elbX, 1.115, 0.004, boneShadeMat); // elbow condyle

        // Twin Radius (lateral) & Ulna (medial) forearm bones
        tube([[elbX + side * 0.007, 1.11, 0.004], [wrX + side * 0.008, 0.89, 0.022]], 0.0085, boneMat, 6);
        tube([[elbX - side * 0.007, 1.11, -0.002], [wrX - side * 0.005, 0.89, 0.016]], 0.0085, boneShadeMat, 6);

        // Wrist carpals + splayed articulated fingers
        box(0.024, 0.028, 0.02, boneShadeMat, wrX, 0.875, 0.02);
        for (let fi = 0; fi < 4; fi++) {
          const fz = 0.006 + fi * 0.01;
          tube(
            [
              [wrX, 0.865, fz],
              [wrX + side * 0.004, 0.815, fz + 0.004],
              [wrX - side * 0.006, 0.77, fz + 0.006],
            ],
            0.0038,
            boneMat,
            4
          );
        }
        // Thumb
        tube(
          [
            [wrX, 0.868, 0.03],
            [wrX + side * 0.006, 0.83, 0.052],
          ],
          0.0042,
          boneMat,
          3
        );
      }

      // 7. Anatomically Sculpted Cranium, Orbital Cavities, Nasal Cavity, Teeth & Mandible
      const skullY = 1.61;
      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), boneMat);
      cranium.scale.set(0.88, 1.06, 1.04);
      cranium.position.set(0, skullY + 0.015, 0.014);
      inner.add(cranium);

      // Brow ridge & Zygomatic cheekbones
      box(0.118, 0.02, 0.044, boneMat, 0, skullY + 0.024, 0.072);
      for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), boneMat);
        cheek.scale.set(0.95, 0.72, 0.9);
        cheek.position.set(side * 0.048, skullY - 0.018, 0.068);
        inner.add(cheek);
        // Dark recessed orbital eye sockets
        const orbit = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 6), cavityMat);
        orbit.scale.set(1.05, 0.92, 0.65);
        orbit.position.set(side * 0.03, skullY + 0.002, 0.082);
        inner.add(orbit);
      }

      // Piriform nasal cavity
      const noseHole = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.028, 3), cavityMat);
      noseHole.position.set(0, skullY - 0.022, 0.094);
      noseHole.rotation.x = 0.1;
      inner.add(noseHole);

      // Maxilla + upper & lower teeth rows + articulated Mandible (jawbone)
      box(0.066, 0.022, 0.038, boneShadeMat, 0, skullY - 0.046, 0.076);
      box(0.056, 0.014, 0.014, toothMat, 0, skullY - 0.06, 0.088);
      box(0.052, 0.012, 0.014, toothMat, 0, skullY - 0.074, 0.085);
      // Mandible body & rami
      tube(
        [
          [-0.054, skullY - 0.03, 0.036],
          [-0.048, skullY - 0.082, 0.056],
          [0, skullY - 0.094, 0.086],
          [0.048, skullY - 0.082, 0.056],
          [0.054, skullY - 0.03, 0.036],
        ],
        0.0115,
        boneMat,
        8
      );
      inner.scale.setScalar(0.83);
      break;
    }

    case 'floor_rug': {
      // High-detail woven acoustic clinical reception rug with tapestry pattern & fringed edges (walkable)
      const rugMat = new THREE.MeshStandardMaterial({
        map: textures.rugPattern,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.012,
        roughness: 0.92,
      });
      const rugPile = box(1.82, 0.022, 0.92, rugMat, 0, 0.014, 0);
      rugPile.userData.noCastShadow = true;
      const fringeMat = makeMat({ color: 0xe2dfd7, roughness: 0.95 });
      for (const fx of [-0.935, 0.935]) {
        const fringe = box(0.05, 0.012, 0.88, fringeMat, fx, 0.011, 0);
        fringe.userData.noCastShadow = true;
      }
      break;
    }

    case 'waste_bin': {
      const glbTrash = glbRegistry.cloneNormalized('furn_trashcan', {
        maxFootprint: { w: 0.34, d: 0.34 },
        targetHeight: 0.48,
      });
      if (glbTrash) {
        inner.add(glbTrash);
      } else {
        outer.userData.usesFallbackGlb = true;
        // Sculpted brushed-stainless clinical pedal bin with anti-slip ring, domed lid & pedal bar
        cyl(0.142, 0.148, 0.024, blackRubber, 0, 0.012, 0);
        cyl(0.155, 0.132, 0.39, silverMetal, 0, 0.215, 0);
        // Subtle blue clinical waste indicator collar
        cyl(0.158, 0.156, 0.022, makeMat({ color: 0x0284c7, roughness: 0.35 }), 0, 0.365, 0);
        // Recessed hinged stainless rim & domed lid
        cyl(0.162, 0.162, 0.026, darkSlate, 0, 0.42, 0);
        cyl(0.148, 0.16, 0.032, silverMetal, 0, 0.448, 0);
        // Rear vertical hinge spine & front step pedal
        box(0.032, 0.39, 0.022, darkSlate, 0, 0.22, -0.148);
        bevelBox(0.088, 0.022, 0.056, 0.006, 0.003, blackRubber, 0, 0.022, 0.148);
        box(0.072, 0.01, 0.038, silverMetal, 0, 0.034, 0.148);
      }
      break;
    }

    case 'anatomy_poster': {
      // Museum-grade beveled clinical anatomy frame mounted flush at local x = -0.40
      const brassTrim = makeMat({ color: 0xc8a45c, roughness: 0.3, metalness: 0.8 });
      const glassGlint = makeMat({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0.1,
        transparent: true,
        opacity: 0.09,
      });
      bevelBox(0.048, 0.86, 0.62, 0.014, 0.005, darkSlate, -0.376, 1.12, 0);
      box(0.034, 0.78, 0.54, whiteBody, -0.359, 1.12, 0);
      // Slim inner brass mat fillet
      box(0.022, 0.715, 0.485, brassTrim, -0.351, 1.12, 0).userData.noCastShadow = true;
      const art = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.695, 0.465),
        makeMat({ map: textures.anatomyPoster, roughness: 0.38 })
      );
      art.position.set(-0.346, 1.12, 0);
      art.userData.noCastShadow = true;
      inner.add(art);
      const glazing = box(0.004, 0.76, 0.52, glassGlint, -0.335, 1.12, 0);
      glazing.userData.noCastShadow = true;
      // Top gallery wall cleat accent
      box(0.02, 0.016, 0.24, brassTrim, -0.36, 1.56, 0).userData.noCastShadow = true;
      break;
    }

    case 'stone_pathway': {
      // Walkable 1x1 organic irregular travertine stepping stones + slate river pebbles
      const pebbleMat = makeMat({ color: 0x64748b, roughness: 0.88 });
      const mossMat = makeMat({ color: 0x5c8532, roughness: 0.94 });
      const stones: Array<[number, number, number, number, number]> = [
        [-0.22, -0.2, 0.36, 0.32, 0.24],
        [0.18, -0.16, 0.32, 0.34, -0.18],
        [-0.14, 0.2, 0.38, 0.3, -0.12],
        [0.22, 0.22, 0.3, 0.28, 0.31],
      ];
      for (const [sx, sz, sw, sd, ry] of stones) {
        const st = box(sw, 0.032, sd, travertineMat, sx, 0.016, sz);
        st.rotation.y = ry;
        st.userData.noCastShadow = true;
      }
      for (let pi = 0; pi < 5; pi++) {
        const pa = (pi / 5) * Math.PI * 2 + 0.5;
        const pb = cyl(0.038, 0.042, 0.022, pi % 2 === 0 ? pebbleMat : mossMat, Math.cos(pa) * 0.32, 0.011, Math.sin(pa) * 0.32);
        pb.userData.noCastShadow = true;
      }
      break;
    }

    case 'hedge_planter': {
      // Sculpted 1x2 travertine & cedar hedge planter with multi-tier boxwood foliage & jasmine blossoms
      const hedgeDarkMat = makeMat({ color: 0x264e1e, roughness: 0.9 });
      const jasmineMat = makeMat({ color: 0xfefce8, roughness: 0.4 });
      box(0.76, 0.14, 1.84, travertineMat, 0, 0.07, 0);
      box(0.68, 0.18, 1.74, woodMat, 0, 0.22, 0);
      box(0.58, 0.08, 1.64, soilMat, 0, 0.3, 0);
      // Inner hedge core + sculpted boxwood cypress cards
      box(0.54, 0.62, 1.56, hedgeDarkMat, 0, 0.64, 0);
      const cardG = new THREE.PlaneGeometry(0.68, 0.68);
      for (let hi = -2; hi <= 2; hi++) {
        const hz = hi * 0.34;
        const dome = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), hedgeDarkMat);
        dome.scale.set(0.95, 1.05, 1.1);
        dome.position.set(0, 0.9, hz);
        inner.add(dome);
        for (let ci = 0; ci < 3; ci++) {
          const card = new THREE.Mesh(cardG, cypressCardMat);
          card.position.set((ci - 1) * 0.09, 0.72 + (ci === 1 ? 0.18 : 0), hz);
          card.rotation.set(0.18, (ci * Math.PI) / 3 + hi * 0.6, 0.12);
          card.userData.sharedGlbMat = true;
          inner.add(card);
        }
        // White jasmine blossom clusters
        for (const [jx, jy] of [
          [0.24, 0.68],
          [-0.24, 0.82],
          [0.06, 1.02],
        ]) {
          const bl = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 4), jasmineMat);
          bl.position.set(jx, jy, hz + (hi % 2 === 0 ? 0.08 : -0.08));
          inner.add(bl);
        }
      }
      break;
    }

    case 'olive_tree': {
      // Mediterranean ornamental olive tree in octagonal stone curb with gnarled multi-stem trunk & silver-sage foliage
      const curb = cyl(0.38, 0.4, 0.14, travertineMat, 0, 0.07, 0);
      curb.geometry.dispose();
      curb.geometry = new THREE.CylinderGeometry(0.38, 0.4, 0.14, 8);
      cyl(0.32, 0.34, 0.15, soilMat, 0, 0.075, 0);

      // Gnarled twisted olive trunk splitting into 3 sculptural boughs
      tube(
        [
          [-0.04, 0.08, 0.02],
          [0.05, 0.48, -0.03],
          [-0.02, 0.92, 0.02],
          [0.01, 1.18, 0],
        ],
        0.085,
        barkMat,
        9
      );
      const oliveShadeMat = makeMat({ color: 0x4b6344, roughness: 0.88 });
      const oliveFruitMat = makeMat({ color: 0x1e293b, roughness: 0.38 });
      const cardG = new THREE.PlaneGeometry(0.84, 0.84);
      const coreG = new THREE.DodecahedronGeometry(0.3, 1);
      const boughs = [
        { ang: 0.3, r: 0.36, h: 1.62 },
        { ang: 2.35, r: 0.38, h: 1.56 },
        { ang: 4.35, r: 0.34, h: 1.68 },
      ];
      for (const bg of boughs) {
        const bx = Math.cos(bg.ang) * bg.r;
        const bz = Math.sin(bg.ang) * bg.r;
        tube([[0, 1.1, 0], [bx * 0.55, 1.36, bz * 0.55], [bx, bg.h, bz]], 0.042, barkMat, 6);
        const core = new THREE.Mesh(coreG, oliveShadeMat);
        core.position.set(bx, bg.h + 0.08, bz);
        core.scale.set(0.95, 0.72, 0.95);
        inner.add(core);
        for (let ci = 0; ci < 3; ci++) {
          const card = new THREE.Mesh(cardG, oliveCardMat);
          card.position.set(bx, bg.h + 0.14, bz);
          card.rotation.set(0.26, bg.ang + (ci * Math.PI) / 3, 0.18);
          card.userData.sharedGlbMat = true;
          inner.add(card);
        }
        // Small dark olive beads
        for (let oi = 0; oi < 2; oi++) {
          const ol = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 4), oliveFruitMat);
          ol.scale.set(0.85, 1.35, 0.85);
          ol.position.set(bx + (oi - 0.5) * 0.16, bg.h - 0.04, bz + 0.12);
          inner.add(ol);
        }
      }
      const crown = new THREE.Mesh(coreG, oliveShadeMat);
      crown.position.set(0, 1.98, 0);
      crown.scale.set(1.06, 0.72, 1.06);
      inner.add(crown);
      for (let ti = 0; ti < 4; ti++) {
        const ta = (ti / 4) * Math.PI * 2;
        const topCard = new THREE.Mesh(cardG, oliveCardMat);
        topCard.position.set(Math.cos(ta) * 0.16, 2.06, Math.sin(ta) * 0.16);
        topCard.rotation.set(0.45, ta, 0.15);
        topCard.userData.sharedGlbMat = true;
        inner.add(topCard);
      }
      break;
    }

    case 'garden_umbrella_table': {
      // 2x2 Outdoor Café Patio Umbrella, Slatted Teak Round Table & Bistro Chairs + Warm Evening Under-Glow
      const canvasMat = makeMat({ color: 0xf3ece0, roughness: 0.72, side: THREE.DoubleSide });
      const navySeatMat = makeMat({ color: 0x1e4e6e, roughness: 0.6 });
      const patioRimMat = makeMat({ color: 0xbfb5a5, roughness: 0.76 });
      const lanternMat = makeMat({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.16,
        roughness: 0.22,
      });

      // Travertine stone patio slab
      box(1.88, 0.045, 1.88, travertineMat, 0, 0.022, 0);
      box(1.74, 0.052, 1.74, patioRimMat, 0, 0.026, 0);

      // Weighted slate umbrella stand + teak round slatted table
      cyl(0.22, 0.25, 0.06, darkSlate, 0, 0.075, 0);
      cyl(0.032, 0.036, 0.68, darkSlate, 0, 0.42, 0);
      for (let li = 0; li < 4; li++) {
        const ang = (li / 4) * Math.PI * 2 + Math.PI / 4;
        cyl(0.024, 0.02, 0.66, woodMat, Math.cos(ang) * 0.28, 0.36, Math.sin(ang) * 0.28);
      }
      cyl(0.48, 0.48, 0.045, woodMat, 0, 0.71, 0);
      // Table props: ceramic mug & medical clipboard
      cyl(0.036, 0.032, 0.075, whiteBody, 0.18, 0.77, 0.12);
      box(0.18, 0.022, 0.24, cyanAccent, -0.18, 0.745, -0.1);

      // 3 Bistro Patio Chairs arranged around table
      for (const ang of [0.35, 2.45, 4.55]) {
        const ch = new THREE.Group();
        ch.position.set(Math.cos(ang) * 0.64, 0, Math.sin(ang) * 0.64);
        ch.rotation.y = -ang + Math.PI / 2;
        const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.36), navySeatMat);
        cSeat.position.y = 0.42;
        const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.04), woodMat);
        cBack.position.set(0, 0.62, -0.16);
        cBack.rotation.x = -0.12;
        ch.add(cSeat, cBack);
        for (const lx of [-0.15, 0.15]) {
          for (const lz of [-0.15, 0.15]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.4, 8), darkSlate);
            leg.position.set(lx, 0.2, lz);
            ch.add(leg);
          }
        }
        inner.add(ch);
      }

      // Tall wooden parasol mast + warm glowing under-canopy bulb + 8-rib octagonal canvas canopy
      cyl(0.026, 0.028, 1.56, warmTimber, 0, 1.48, 0);
      const canopyGroup = new THREE.Group();
      canopyGroup.position.set(0, 2.16, 0);
      canopyGroup.rotation.set(0.06, 0, -0.05);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.42, 8), canvasMat);
      canopy.position.y = 0.14;
      const trimRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.016, 6, 8), cyanAccent);
      trimRing.rotation.x = Math.PI / 2;
      trimRing.rotation.z = Math.PI / 8;
      trimRing.position.y = -0.06;
      const topFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.08, 8), warmTimber);
      topFinial.position.y = 0.37;
      for (let ri = 0; ri < 8; ri++) {
        const ra = (ri / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.96, 6), warmTimber);
        rib.position.set(Math.cos(ra) * 0.46, 0.04, Math.sin(ra) * 0.46);
        rib.rotation.z = Math.PI / 2 - 0.24;
        rib.rotation.y = -ra;
        canopyGroup.add(rib);
      }
      const lanternOrb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), lanternMat);
      lanternOrb.position.set(0, -0.08, 0);
      lanternOrb.userData.noCastShadow = true;
      canopyGroup.add(canopy, trimRing, topFinial, lanternOrb);
      inner.add(canopyGroup);

      addFloorHalo(2.5, 0xffd584, 0.44, 0, 0.028, 0);
      addBulbAura(0.22, 0xffe4a8, 0.34, 0, 2.06, 0);
      inner.scale.setScalar(0.88);
      outer.userData.smartLight = {
        kind: 'garden_lamp',
        localPos: [0, 1.8, 0],
        emissiveMats: [lanternMat],
        haloMats,
        haloMaxOpacities,
      } as SmartLightMeta;
      break;
    }

    case 'wall_clock': {
      // Precision brushed-aluminum clinical wall clock with crisp CanvasTexture dial & glass dome highlight
      const clockY = 1.42;
      const dialCanvas = document.createElement('canvas');
      dialCanvas.width = 512;
      dialCanvas.height = 512;
      const dctx = dialCanvas.getContext('2d');
      if (dctx) {
        const cx = 256;
        const cy = 256;
        dctx.fillStyle = '#f8fafc';
        dctx.beginPath();
        dctx.arc(cx, cy, 250, 0, Math.PI * 2);
        dctx.fill();

        // Subtle recessed inner minute track ring
        dctx.strokeStyle = '#cbd5e1';
        dctx.lineWidth = 3;
        dctx.beginPath();
        dctx.arc(cx, cy, 206, 0, Math.PI * 2);
        dctx.stroke();

        // 60 precision minute ticks
        for (let i = 0; i < 60; i++) {
          const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
          const isHour = i % 5 === 0;
          const rOuter = 224;
          const rInner = isHour ? 200 : 213;
          dctx.strokeStyle = isHour ? '#0b3d91' : '#64748b';
          dctx.lineWidth = isHour ? 6 : 2.5;
          dctx.beginPath();
          dctx.moveTo(cx + Math.cos(ang) * rInner, cy + Math.sin(ang) * rInner);
          dctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
          dctx.stroke();
        }

        // Bold high-contrast numerals 1–12
        dctx.fillStyle = '#0f172a';
        dctx.font = 'bold 40px sans-serif';
        dctx.textAlign = 'center';
        dctx.textBaseline = 'middle';
        for (let h = 1; h <= 12; h++) {
          const ang = (h / 12) * Math.PI * 2 - Math.PI / 2;
          dctx.fillText(String(h), cx + Math.cos(ang) * 164, cy + Math.sin(ang) * 164 + 2);
        }

        // Subtle clean brand line
        dctx.fillStyle = '#0b3d91';
        dctx.font = 'bold 18px sans-serif';
        dctx.fillText('CLINIC TIME', cx, cy + 72);
      }
      const dialTex = new THREE.CanvasTexture(dialCanvas);
      dialTex.colorSpace = THREE.SRGBColorSpace;
      dialTex.anisotropy = 4;
      dialTex.needsUpdate = true;
      const dialMat = new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.3, metalness: 0.02 });
      const glassMat = makeMat({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0.08,
        transparent: true,
        opacity: 0.14,
      });

      const backCase = cyl(0.245, 0.255, 0.052, darkSlate, -0.376, clockY, 0);
      backCase.rotation.z = Math.PI / 2;

      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.024, 12, 32), silverMetal);
      frame.rotation.y = Math.PI / 2;
      frame.position.set(-0.354, clockY, 0);
      frame.userData.sharedGlbMat = true;
      inner.add(frame);

      const face = new THREE.Mesh(new THREE.CircleGeometry(0.228, 32), dialMat);
      face.rotation.y = Math.PI / 2;
      face.position.set(-0.348, clockY, 0);
      face.userData.noCastShadow = true;
      inner.add(face);

      // Tapered hour, minute, and counterweighted crimson sweep second hands
      const hrHand = box(0.01, 0.11, 0.016, darkSlate, -0.341, clockY + 0.036, 0.028);
      hrHand.rotation.x = 0.65;
      hrHand.userData.noCastShadow = true;
      const minHand = box(0.01, 0.16, 0.011, darkSlate, -0.337, clockY + 0.052, -0.032);
      minHand.rotation.x = -0.45;
      minHand.userData.noCastShadow = true;
      const secHand = box(0.008, 0.175, 0.006, redAccent, -0.333, clockY - 0.01, 0.056);
      secHand.rotation.x = 1.72;
      secHand.userData.noCastShadow = true;
      const cap = cyl(0.017, 0.017, 0.016, silverMetal, -0.334, clockY, 0);
      cap.rotation.z = Math.PI / 2;

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.226, 28), glassMat);
      lens.rotation.y = Math.PI / 2;
      lens.position.set(-0.328, clockY, 0);
      lens.userData.noCastShadow = true;
      inner.add(lens);
      break;
    }

    case 'reception_display_stand': {
      // Flagship architectural 4K digital totem kiosk with glowing blue base strip, glass brochure shelf & animated screen
      const blueGlowMat = makeMat({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      });
      const frostedGlass = makeMat({
        color: 0xe0f2fe,
        roughness: 0.12,
        metalness: 0.08,
        transparent: true,
        opacity: 0.56,
      });

      // Floor leveling feet + weighted beveled steel plinth + glowing royal-blue floor trim
      for (const fx of [-0.24, 0.24]) {
        for (const fz of [-0.16, 0.16]) {
          const pad = cyl(0.025, 0.028, 0.016, blackRubber, fx, 0.008, fz);
          pad.userData.noCastShadow = true;
        }
      }
      bevelBox(0.62, 0.036, 0.46, 0.018, 0.006, darkSlate, 0, 0.032, 0);
      bevelBox(0.56, 0.022, 0.4, 0.014, 0.004, silverMetal, 0, 0.056, 0);
      box(0.54, 0.008, 0.01, blueGlowMat, 0, 0.035, 0.232).userData.noCastShadow = true;

      // Twin brushed-chrome structural uprights + flanged floor collars + rear cable spine
      for (const px of [-0.135, 0.135]) {
        cyl(0.026, 0.028, 1.52, silverMetal, px, 0.815, -0.045);
        cyl(0.044, 0.048, 0.058, darkSlate, px, 0.092, -0.045);
        cyl(0.034, 0.034, 0.018, silverMetal, px, 0.126, -0.045);
      }
      bevelBox(0.36, 0.048, 0.062, 0.012, 0.004, darkSlate, 0, 0.42, -0.045);
      // Central architectural rear cable management spine with vertical blue accent groove
      bevelBox(0.072, 1.24, 0.036, 0.012, 0.004, darkSlate, 0, 0.72, -0.075);
      box(0.012, 1.12, 0.008, blueGlowMat, 0, 0.72, -0.095).userData.noCastShadow = true;

      // Tempered glass mid-height brochure shelf + brushed mounting brackets + neatly fanned pamphlets
      box(0.46, 0.018, 0.026, silverMetal, 0, 0.725, -0.02);
      bevelBox(0.48, 0.016, 0.23, 0.012, 0.003, frostedGlass, 0, 0.742, 0.075);
      box(0.44, 0.008, 0.012, silverMetal, 0, 0.742, 0.19).userData.noCastShadow = true;
      const leafletCols = [0x0b3d91, 0x0284c7, 0x0d9488];
      for (let li = 0; li < 3; li++) {
        const lx = -0.14 + li * 0.14;
        const p = bevelBox(0.095, 0.024, 0.135, 0.006, 0.002, makeMat({ color: leafletCols[li], roughness: 0.42 }), lx, 0.764, 0.072);
        p.rotation.y = (li - 1) * 0.06;
        p.userData.noCastShadow = true;
      }

      // Heavy-duty VESA tilt bracket behind screen
      bevelBox(0.42, 0.26, 0.044, 0.012, 0.004, darkSlate, 0, 1.48, -0.012);

      // Ultra-slim commercial 16:9 4K display head
      const headGrp = new THREE.Group();
      headGrp.position.set(0, 1.52, 0.036);
      headGrp.rotation.x = -0.075;
      inner.add(headGrp);

      const casing = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.54, 0.038), darkSlate);
      casing.userData.sharedGlbMat = true;
      const trimBezel = new THREE.Mesh(new THREE.BoxGeometry(0.945, 0.565, 0.018), silverMetal);
      trimBezel.position.z = -0.011;
      trimBezel.userData.sharedGlbMat = true;

      const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.87, 0.48), receptionScreenMat);
      screenPlane.position.z = 0.022;
      screenPlane.userData.sharedGlbMat = true;
      screenPlane.userData.noCastShadow = true;

      const statusLed = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.009, 0.008), emeraldAccent);
      statusLed.position.set(0, -0.256, 0.022);
      statusLed.userData.sharedGlbMat = true;
      statusLed.userData.noCastShadow = true;

      // Slim top camera / sensor bar
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.032), darkSlate);
      topBar.position.set(0, 0.285, 0.004);
      topBar.userData.sharedGlbMat = true;
      const lensDot = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 10), blueGlowMat);
      lensDot.rotation.x = Math.PI / 2;
      lensDot.position.set(0, 0.285, 0.022);
      lensDot.userData.sharedGlbMat = true;
      lensDot.userData.noCastShadow = true;

      headGrp.add(casing, trimBezel, screenPlane, statusLed, topBar, lensDot);
      inner.scale.setScalar(0.98);
      break;
    }
  }

  if (isGhost) {
    inner.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const clonedMats = mats.map((orig) => {
          const cloned = (orig as THREE.MeshStandardMaterial).clone();
          cloned.transparent = true;
          cloned.opacity = 0.82;
          return cloned;
        });
        mesh.material = clonedMats.length === 1 ? clonedMats[0] : clonedMats;
        mesh.userData.sharedGlbMat = false;
      }
    });
  }

  const effW = rotation % 2 === 0 ? width : depth;
  const effD = rotation % 2 === 0 ? depth : width;
  inner.rotation.y = (-rotation * Math.PI) / 2;
  outer.userData = { ...outer.userData, effW, effD };
  setShadow(outer, !isGhost, true);
  return outer;
}

export function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      if (!mesh.userData.sharedGlbGeom) {
        mesh.geometry?.dispose();
      }
      if (!mesh.userData.sharedGlbMat) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      }
    }
  });
}
