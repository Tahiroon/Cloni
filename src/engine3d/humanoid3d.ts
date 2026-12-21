import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  CharacterPose,
  EyewearStyle,
  FacialHairStyle,
  HeadwearStyle,
  OrthosisType,
  StaffRole,
} from '../types/clinic';
import { glbRegistry } from './glbRegistry';

type OutfitStyle = 'casual' | 'jalabiya' | 'abaya' | 'abaya_open' | 'dress' | 'sudanese_thobe';

interface HumanoidAppearance {
  modelKey?: string;
  skinTone: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  hasHijab?: boolean;
  hasBeard?: boolean;
  hasTurban?: boolean;
  outfitStyle?: OutfitStyle;
  shirtStyle?: 'tshirt' | 'shirt';
  heightScale?: number;
  buildScale?: number;
  eyewearStyle?: EyewearStyle;
  eyewearColor?: string;
  facialHairStyle?: FacialHairStyle;
  headwearStyle?: HeadwearStyle;
  orthosisType?: OrthosisType;
  age?: number;
  isFemale?: boolean;
  variantSeed?: number;
  mobilityAid?: 'none' | 'cane' | 'crutches';
  isStaff?: boolean;
  isPlayer?: boolean;
  role?: StaffRole;
  medicalWear?: 'none' | 'lab_coat' | 'scrubs';
  scrubColorOverride?: string;
  hasStethoscope?: boolean;
  hasNiqab?: boolean;
  contactShadowTex?: THREE.Texture;
  skinMicroMap?: THREE.Texture;
  skinRoughMap?: THREE.Texture;
  fabricWeaveBump?: THREE.Texture;
  leatherBump?: THREE.Texture;
  brushedMetalBump?: THREE.Texture;
}

interface SkinnedBoneRef {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  restWorldQ: THREE.Quaternion;
  invWorldQ: THREE.Quaternion;
}

interface HumanoidStimState {
  lastTimeSec: number;
  level: number;
  spike: number;
  pulse: number;
  squirmPhase: number;
  sideDir: number;
}

interface Grab3dState {
  avatarKey: string;
  genderKey: 'male' | 'female';
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  activeClipName: string;
  lastTimeSec: number;
  phaseOffset: number;
  isChild: boolean;
  isToddler: boolean;
  hipsLocalY: number;
  pelvisWorldY: number;
  handScaleComp: number;
  gentleScale: number;
  baseRoll: number;
  idleModeTimer: number;
  idleModeName: string;
  mixerAccumDt: number;
  scaleY: number;
  scaleXZ: number;
  soleOffset: number;
  crownY: number;
  isFemale: boolean;
  footLiftSmooth: number;
  bedGravityY: number;
  handCupWater?: THREE.Mesh;
  handCupPivot?: THREE.Group;
}

export interface HumanoidRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  selectRing: THREE.Mesh;
  hitMesh: THREE.Mesh;
  handCup?: THREE.Group;
  handCupWater?: THREE.Mesh;
  handFile?: THREE.Group;
  orthosisMesh?: THREE.Object3D;
  mobilityAidGroup?: THREE.Object3D;
  blinkLids?: [THREE.Mesh, THREE.Mesh];
  brows?: [THREE.Mesh, THREE.Mesh];
  mouthSeam?: THREE.Mesh;
  niqabVeil?: THREE.Object3D;
  isSkinnedGlb: boolean;
  g3dState?: Grab3dState;
  stimState?: HumanoidStimState;
  hipHeight?: number;
  heightScale?: number;
  bones?: Record<string, SkinnedBoneRef>;
}

interface SharedGeoms {
  pelvis: THREE.CylinderGeometry;
  torso: THREE.CylinderGeometry;
  chest: THREE.SphereGeometry;
  robeLower: THREE.CylinderGeometry;
  robeMid: THREE.CylinderGeometry;
  coatFlap: THREE.CylinderGeometry;
  neck: THREE.CylinderGeometry;
  head: THREE.SphereGeometry;
  nose: THREE.SphereGeometry;
  ear: THREE.SphereGeometry;
  hairCap: THREE.SphereGeometry;
  hairBack: THREE.BoxGeometry;
  hijabDome: THREE.SphereGeometry;
  hijabDrape: THREE.CylinderGeometry;
  turbanRing: THREE.TorusGeometry;
  turbanTop: THREE.SphereGeometry;
  taqiyah: THREE.CylinderGeometry;
  capCrown: THREE.SphereGeometry;
  capBrim: THREE.BoxGeometry;
  niqab: THREE.BoxGeometry;
  beard: THREE.SphereGeometry;
  mustache: THREE.BoxGeometry;
  eye: THREE.SphereGeometry;
  pupil: THREE.SphereGeometry;
  lid: THREE.BoxGeometry;
  brow: THREE.BoxGeometry;
  mouth: THREE.BoxGeometry;
  shoulderCap: THREE.SphereGeometry;
  upperArm: THREE.CylinderGeometry;
  lowerArm: THREE.CylinderGeometry;
  sleeveShort: THREE.CylinderGeometry;
  hand: THREE.SphereGeometry;
  upperLeg: THREE.CylinderGeometry;
  lowerLeg: THREE.CylinderGeometry;
  shoe: THREE.BoxGeometry;
  glassesFrame: THREE.TorusGeometry;
  glassesBridge: THREE.BoxGeometry;
  badge: THREE.BoxGeometry;
  stethLoop: THREE.TorusGeometry;
  stethTube: THREE.CylinderGeometry;
  stethHead: THREE.CylinderGeometry;
  selectRing: THREE.RingGeometry;
  hitCyl: THREE.CylinderGeometry;
  shadowDisc: THREE.PlaneGeometry;
  cupBody: THREE.CylinderGeometry;
  fileFolder: THREE.BoxGeometry;
  caneShaft: THREE.CylinderGeometry;
  caneHandle: THREE.BoxGeometry;
  crutchTube: THREE.CylinderGeometry;
  crutchPad: THREE.BoxGeometry;
  orthCollar: THREE.TorusGeometry;
  orthWrap: THREE.CylinderGeometry;
  orthSling: THREE.BoxGeometry;
  grabCupBody: THREE.CylinderGeometry;
  grabCupRim: THREE.TorusGeometry;
  grabCupWater: THREE.CylinderGeometry;
  grabFileCover: THREE.BoxGeometry;
  grabFileSheets: THREE.BoxGeometry;
  grabFileTab: THREE.BoxGeometry;
}

let cachedGeoms: SharedGeoms | null = null;
function getGeoms(): SharedGeoms {
  if (cachedGeoms) return cachedGeoms;
  cachedGeoms = {
    pelvis: new THREE.CylinderGeometry(0.118, 0.112, 0.15, 10),
    torso: new THREE.CylinderGeometry(0.132, 0.116, 0.31, 12),
    chest: new THREE.SphereGeometry(0.128, 10, 8),
    robeLower: new THREE.CylinderGeometry(0.145, 0.215, 0.54, 12),
    robeMid: new THREE.CylinderGeometry(0.142, 0.155, 0.28, 12),
    coatFlap: new THREE.CylinderGeometry(0.136, 0.168, 0.36, 12, 1, false, Math.PI * 0.14, Math.PI * 1.72),
    neck: new THREE.CylinderGeometry(0.044, 0.052, 0.1, 8),
    head: new THREE.SphereGeometry(0.106, 14, 12),
    nose: new THREE.SphereGeometry(0.017, 6, 5),
    ear: new THREE.SphereGeometry(0.02, 6, 5),
    hairCap: new THREE.SphereGeometry(0.11, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairBack: new THREE.BoxGeometry(0.18, 0.13, 0.09),
    hijabDome: new THREE.SphereGeometry(0.118, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
    hijabDrape: new THREE.CylinderGeometry(0.105, 0.142, 0.18, 10, 1, true),
    turbanRing: new THREE.TorusGeometry(0.105, 0.036, 8, 16),
    turbanTop: new THREE.SphereGeometry(0.112, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    taqiyah: new THREE.CylinderGeometry(0.098, 0.108, 0.068, 12),
    capCrown: new THREE.SphereGeometry(0.111, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    capBrim: new THREE.BoxGeometry(0.15, 0.014, 0.095),
    niqab: new THREE.BoxGeometry(0.17, 0.105, 0.09),
    beard: new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
    mustache: new THREE.BoxGeometry(0.062, 0.013, 0.018),
    eye: new THREE.SphereGeometry(0.016, 7, 6),
    pupil: new THREE.SphereGeometry(0.008, 6, 5),
    lid: new THREE.BoxGeometry(0.035, 0.012, 0.014),
    brow: new THREE.BoxGeometry(0.038, 0.009, 0.012),
    mouth: new THREE.BoxGeometry(0.044, 0.008, 0.01),
    shoulderCap: new THREE.SphereGeometry(0.048, 8, 7),
    upperArm: new THREE.CylinderGeometry(0.039, 0.034, 0.24, 8),
    lowerArm: new THREE.CylinderGeometry(0.033, 0.027, 0.23, 8),
    sleeveShort: new THREE.CylinderGeometry(0.047, 0.043, 0.13, 8),
    hand: new THREE.SphereGeometry(0.031, 7, 6),
    upperLeg: new THREE.CylinderGeometry(0.056, 0.047, 0.31, 8),
    lowerLeg: new THREE.CylinderGeometry(0.045, 0.036, 0.30, 8),
    shoe: new THREE.BoxGeometry(0.078, 0.052, 0.15),
    glassesFrame: new THREE.TorusGeometry(0.024, 0.004, 6, 12),
    glassesBridge: new THREE.BoxGeometry(0.028, 0.005, 0.006),
    badge: new THREE.BoxGeometry(0.048, 0.062, 0.008),
    stethLoop: new THREE.TorusGeometry(0.078, 0.009, 6, 14, Math.PI * 1.45),
    stethTube: new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6),
    stethHead: new THREE.CylinderGeometry(0.018, 0.018, 0.01, 10),
    selectRing: new THREE.RingGeometry(0.32, 0.39, 28),
    hitCyl: new THREE.CylinderGeometry(0.28, 0.28, 1.45, 10),
    shadowDisc: new THREE.PlaneGeometry(0.68, 0.68),
    cupBody: new THREE.CylinderGeometry(0.031, 0.025, 0.075, 10),
    fileFolder: new THREE.BoxGeometry(0.024, 0.22, 0.16),
    caneShaft: new THREE.CylinderGeometry(0.012, 0.01, 0.66, 6),
    caneHandle: new THREE.BoxGeometry(0.026, 0.022, 0.095),
    crutchTube: new THREE.CylinderGeometry(0.011, 0.009, 0.9, 6),
    crutchPad: new THREE.BoxGeometry(0.038, 0.026, 0.12),
    orthCollar: new THREE.TorusGeometry(0.062, 0.024, 7, 12),
    orthWrap: new THREE.CylinderGeometry(0.055, 0.052, 0.11, 10),
    orthSling: new THREE.BoxGeometry(0.07, 0.09, 0.2),
    grabCupBody: new THREE.CylinderGeometry(0.036, 0.026, 0.092, 14),
    grabCupRim: new THREE.TorusGeometry(0.036, 0.0042, 6, 16),
    grabCupWater: (() => {
      const geo = new THREE.CylinderGeometry(0.031, 0.023, 0.072, 12);
      geo.translate(0, 0.036, 0);
      return geo;
    })(),
    grabFileCover: new THREE.BoxGeometry(0.22, 0.018, 0.29),
    grabFileSheets: new THREE.BoxGeometry(0.195, 0.012, 0.265),
    grabFileTab: new THREE.BoxGeometry(0.068, 0.019, 0.032),
  };
  return cachedGeoms;
}

let humanoidMobileMode =
  typeof navigator !== 'undefined' &&
  (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && typeof window !== 'undefined' && window.innerWidth < 1024));

let humanoidSkipShadows = false;

export function setHumanoidMobileMode(mobile: boolean, skipCharShadows = false): void {
  humanoidMobileMode = mobile;
  humanoidSkipShadows = skipCharShadows;
}

const RICH_SKIN_PALETTE = ['#d9ad8a', '#cc9872', '#be8760', '#af7650', '#9d6642', '#8c5838'];
function resolveSkinHex(raw: string, seed = 0): string {
  if (!raw) return RICH_SKIN_PALETTE[seed % RICH_SKIN_PALETTE.length];
  const c = new THREE.Color(raw);
  const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  if (lum > 0.78 || lum < 0.08) {
    return RICH_SKIN_PALETTE[Math.abs(seed) % RICH_SKIN_PALETTE.length];
  }
  return raw;
}

export function hashActorId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Grab3D High Detail characters preserve their original textures & outfits without shader recoloring or skin overlays.

function resolveOutfitStyle(appearance: HumanoidAppearance): OutfitStyle {
  if (appearance.outfitStyle) return appearance.outfitStyle;
  if (appearance.hasHijab && appearance.isFemale) return 'abaya';
  return 'casual';
}

function makeBoneRef(obj: THREE.Object3D): SkinnedBoneRef {
  return {
    bone: obj,
    restQuat: obj.quaternion.clone(),
    restWorldQ: new THREE.Quaternion(),
    invWorldQ: new THREE.Quaternion(),
  };
}

function trackMat<T extends THREE.Material>(list: THREE.Material[], mat: T): T {
  list.push(mat);
  return mat;
}

const _tmpVec = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _parentWorldQ = new THREE.Quaternion();
const _headWorldQ = new THREE.Quaternion();
const _deltaQ = new THREE.Quaternion();
const _baseAxis = new THREE.Vector3(0, 0, 1);
const _worldUp = new THREE.Vector3(0, 1, 0);
const _localRight = new THREE.Vector3(1, 0, 0);
const _pivotWorldQ = new THREE.Quaternion();
const _pivotRight = new THREE.Vector3(1, 0, 0);
const _pivotUp = new THREE.Vector3(0, 1, 0);
const _pivotFwd = new THREE.Vector3(0, 0, 1);

function smoothstep01(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

// Exact Grab3D Hips local Y (cm inside Armature with scale 0.01) of the reference models used to bake the shared animation packs
const G3D_REF_HIPS_LOCAL_Y = {
  male: 92.023,   // doctor.glb
  female: 83.200, // nurse.glb
} as const;

const G3D_CLINIC_HEIGHT_FIT = 0.86;

const G3D_BONE_MAP: Record<string, string> = {
  Hips: 'Hips',
  Spine: 'Spine02',
  Chest: 'Spine',
  Neck: 'neck',
  Head: 'Head',
  ShoulderL: 'LeftShoulder',
  UpperArmL: 'LeftArm',
  LowerArmL: 'LeftForeArm',
  HandL: 'LeftHand',
  ShoulderR: 'RightShoulder',
  UpperArmR: 'RightArm',
  LowerArmR: 'RightForeArm',
  HandR: 'RightHand',
  UpperLegL: 'LeftUpLeg',
  LowerLegL: 'LeftLeg',
  FootL: 'LeftFoot',
  UpperLegR: 'RightUpLeg',
  LowerLegR: 'RightLeg',
  FootR: 'RightFoot',
};

const normalizedClipCache = new Map<string, Map<string, THREE.AnimationClip>>();

export const CLINICAL_MOCAP_CLIP_NAMES = [
  'bed_supine_idle',
  'bed_side_idle',
  'bed_prone_idle',
  'bed_getup_supine',
  'bed_liedown_supine',
  'bed_getup_side',
  'bed_liedown_side',
  'bed_getup_prone',
  'bed_liedown_prone',
  'bed_getup_supine_alt',
  'lie_sleep',
  'lie_to_stand',
  'sit_enter',
  'sit_idle_alt',
  'sit_exit',
  'sit_talk',
  'kneel_idle',
  'kneel_tired',
  'crouch_idle',
  'crouch_walk',
  'idle_hurt',
  'shivering',
  'tired_hunched',
  'dizzy',
  'exercise_pushup',
  'exercise_jumping_jacks',
  'exercise_meditate',
  'crawl',
  'physio_rom_test',
  'physio_stretch_full',
  'physio_bend_forward',
  'walk_limp',
  'walk_formal',
  'walk_female',
  'walk_backwards',
  'strafe_left',
  'strafe_right',
  'nod_yes',
  'head_nod',
  'greeting',
  'confused',
  'reject',
  'pickup_table',
  'interact',
] as const;

const G3D_LOCOMOTION_CLIPS = new Set([
  'native_walk',
  'native_run',
  'walk',
  'stroll',
  'walk_limp',
  'walk_formal',
  'walk_female',
  'walk_backwards',
  'crouch_walk',
  'crawl',
]);

// Exact 22 core animated bones in top-down topological order (present on ALL 13 Grab3D rigs & shared anim packs)
const G3D_CORE_BONES = [
  'Hips',
  'Spine02',
  'Spine01',
  'Spine',
  'neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
] as const;

const G3D_CORE_BONE_SET = new Set<string>(G3D_CORE_BONES);

const _rtTmpQ1 = new THREE.Quaternion();
const _rtTmpQ2 = new THREE.Quaternion();
const _rtTmpQ3 = new THREE.Quaternion();
const _rtTmpQ4 = new THREE.Quaternion();
const _rtIdentQ = new THREE.Quaternion();

function sampleQuatTrack(
  times: ArrayLike<number>,
  values: ArrayLike<number>,
  t: number,
  out: THREE.Quaternion
): THREE.Quaternion {
  const n = times.length;
  if (n === 0) return out.identity();
  if (n === 1 || t <= times[0]) {
    return out.set(values[0], values[1], values[2], values[3]).normalize();
  }
  const last = n - 1;
  if (t >= times[last]) {
    const o = last * 4;
    return out.set(values[o], values[o + 1], values[o + 2], values[o + 3]).normalize();
  }
  // Binary search segment [lo, lo + 1]
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid;
  }
  const t0 = times[lo];
  const t1 = times[hi];
  const span = t1 - t0;
  const alpha = span > 1e-6 ? Math.max(0, Math.min(1, (t - t0) / span)) : 0;
  const o0 = lo * 4;
  const o1 = hi * 4;
  _rtTmpQ3.set(values[o0], values[o0 + 1], values[o0 + 2], values[o0 + 3]).normalize();
  _rtTmpQ4.set(values[o1], values[o1 + 1], values[o1 + 2], values[o1 + 3]).normalize();
  if (_rtTmpQ3.dot(_rtTmpQ4) < 0) {
    _rtTmpQ4.set(-_rtTmpQ4.x, -_rtTmpQ4.y, -_rtTmpQ4.z, -_rtTmpQ4.w);
  }
  return out.slerpQuaternions(_rtTmpQ3, _rtTmpQ4, alpha).normalize();
}

function retargetClipToCharacter(
  src: THREE.AnimationClip,
  refScene: THREE.Object3D,
  targetNameMap: Map<string, THREE.Object3D>,
  refNameMap: Map<string, THREE.Object3D>,
  refRestLocalQ: Map<string, THREE.Quaternion>,
  refRestWorldQ: Map<string, THREE.Quaternion>,
  refInvRestWorldQ: Map<string, THREE.Quaternion>,
  tgtRestWorldQ: Map<string, THREE.Quaternion>,
  refHipsParentWQ: THREE.Quaternion,
  tgtHipsParentWQ: THREE.Quaternion,
  yScale: number,
  refHipsRestPos: THREE.Vector3,
  tgtHipsRestPos: THREE.Vector3
): THREE.AnimationClip {
  const isLocomotion = G3D_LOCOMOTION_CLIPS.has(src.name);

  // Index source quaternion tracks by bone name and pick the densest timeline as our frame grid
  const srcQuatTracks = new Map<string, THREE.KeyframeTrack>();
  let posTrack: THREE.KeyframeTrack | null = null;
  let timeline: ArrayLike<number> | null = null;
  const extraTracks: THREE.KeyframeTrack[] = [];

  for (let i = 0; i < src.tracks.length; i++) {
    const tr = src.tracks[i];
    const dot = tr.name.indexOf('.');
    const boneName = dot >= 0 ? tr.name.slice(0, dot) : tr.name;
    const prop = dot >= 0 ? tr.name.slice(dot + 1) : '';
    if (prop === 'quaternion' && G3D_CORE_BONE_SET.has(boneName)) {
      srcQuatTracks.set(boneName, tr);
      if (!timeline || tr.times.length > timeline.length) {
        timeline = tr.times;
      }
    } else if (prop === 'position' && /^Hips$/i.test(boneName)) {
      posTrack = tr;
    } else {
      // Preserve any non-core tracks cleanly
      extraTracks.push(tr.clone());
    }
  }

  const outTracks: THREE.KeyframeTrack[] = [];

  if (timeline && timeline.length > 0) {
    const numFrames = timeline.length;
    const timesCopy = new Float32Array(numFrames);
    for (let f = 0; f < numFrames; f++) timesCopy[f] = timeline[f];

    // Allocate output buffers for every core bone present on target
    const activeBones: string[] = [];
    const outVals = new Map<string, Float32Array>();
    for (const b of G3D_CORE_BONES) {
      if (targetNameMap.has(b) && refNameMap.has(b)) {
        activeBones.push(b);
        outVals.set(b, new Float32Array(numFrames * 4));
      }
    }

    const refAnimWQ = new Map<string, THREE.Quaternion>();
    const tgtAnimWQ = new Map<string, THREE.Quaternion>();
    for (const b of G3D_CORE_BONES) {
      refAnimWQ.set(b, new THREE.Quaternion());
      tgtAnimWQ.set(b, new THREE.Quaternion());
    }

    // Resolve parent bone name inside G3D_CORE_BONES for both ref and target
    const parentBoneOf = new Map<string, string | null>();
    for (const b of G3D_CORE_BONES) {
      let p: THREE.Object3D | null = (targetNameMap.get(b) || refNameMap.get(b))?.parent ?? null;
      let found: string | null = null;
      while (p) {
        if (p.name && G3D_CORE_BONE_SET.has(p.name)) {
          found = p.name;
          break;
        }
        p = p.parent;
      }
      parentBoneOf.set(b, found);
    }

    for (let f = 0; f < numFrames; f++) {
      const t = timesCopy[f];
      for (let bi = 0; bi < G3D_CORE_BONES.length; bi++) {
        const b = G3D_CORE_BONES[bi];
        if (!refNameMap.has(b)) continue;

        const pName = parentBoneOf.get(b) ?? null;
        const rParWQ = pName ? refAnimWQ.get(pName)! : refHipsParentWQ;
        const tParWQ = pName ? tgtAnimWQ.get(pName)! : tgtHipsParentWQ;

        const srcTr = srcQuatTracks.get(b);
        if (srcTr) {
          sampleQuatTrack(srcTr.times, srcTr.values, t, _rtTmpQ1);
        } else {
          _rtTmpQ1.copy(refRestLocalQ.get(b) || _rtIdentQ);
        }

        // 1. Reference animated world quaternion at frame t
        const rWQ = refAnimWQ.get(b)!;
        rWQ.copy(rParWQ).multiply(_rtTmpQ1).normalize();

        if (!targetNameMap.has(b)) continue;

        // 2. World-space delta relative to reference rest pose
        const rInv = refInvRestWorldQ.get(b);
        const tRestWQ = tgtRestWorldQ.get(b);
        if (!rInv || !tRestWQ || !refRestWorldQ.has(b)) continue;

        _rtTmpQ2.copy(rWQ).multiply(rInv); // worldDelta = refAnimWQ * inv(refRestWorldQ)
        // 3. Apply world delta to target character's own rest-pose world quaternion
        const tWQ = tgtAnimWQ.get(b)!;
        tWQ.copy(_rtTmpQ2).multiply(tRestWQ).normalize();

        // 4. Convert back into target bone's local space using target parent's animated world quaternion
        _rtTmpQ2.copy(tParWQ).invert().multiply(tWQ).normalize();

        // 5. Enforce strict quaternion hemisphere continuity vs previous keyframe (zero 360° flips!)
        const buf = outVals.get(b)!;
        const o = f * 4;
        if (f > 0) {
          const po = o - 4;
          const dot =
            buf[po] * _rtTmpQ2.x +
            buf[po + 1] * _rtTmpQ2.y +
            buf[po + 2] * _rtTmpQ2.z +
            buf[po + 3] * _rtTmpQ2.w;
          if (dot < 0) {
            _rtTmpQ2.set(-_rtTmpQ2.x, -_rtTmpQ2.y, -_rtTmpQ2.z, -_rtTmpQ2.w);
          }
        }
        buf[o] = _rtTmpQ2.x;
        buf[o + 1] = _rtTmpQ2.y;
        buf[o + 2] = _rtTmpQ2.z;
        buf[o + 3] = _rtTmpQ2.w;
      }
    }

    for (const b of activeBones) {
      const buf = outVals.get(b)!;
      outTracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, timesCopy, buf));
    }
  }

  // Retarget Hips.position track with proper target center & height scale
  if (posTrack && posTrack.values.length >= 3) {
    const pVals = new Float32Array(posTrack.values.length);
    const pTimes = new Float32Array(posTrack.times.length);
    for (let i = 0; i < posTrack.times.length; i++) pTimes[i] = posTrack.times[i];
    for (let j = 0; j < posTrack.values.length; j += 3) {
      if (isLocomotion) {
        // Lock horizontal root drift to target rest center so clinic navigation drives world position cleanly
        pVals[j] = tgtHipsRestPos.x;
        pVals[j + 2] = tgtHipsRestPos.z;
      } else {
        pVals[j] = tgtHipsRestPos.x + (posTrack.values[j] - refHipsRestPos.x) * yScale;
        pVals[j + 2] = tgtHipsRestPos.z + (posTrack.values[j + 2] - refHipsRestPos.z) * yScale;
      }
      pVals[j + 1] = posTrack.values[j + 1] * yScale;
    }
    outTracks.push(new THREE.VectorKeyframeTrack('Hips.position', pTimes, pVals));
  }

  // Append any non-core tracks untouched
  for (let i = 0; i < extraTracks.length; i++) {
    outTracks.push(extraTracks[i]);
  }

  // Ensure valid refScene reference (lint guard)
  void refScene;

  return new THREE.AnimationClip(src.name, src.duration, outTracks);
}

function getNormalizedGrab3dClips(
  avatarKey: string,
  genderKey: 'male' | 'female',
  hipsLocalY: number,
  targetRoot: THREE.Object3D,
  targetNameMap: Map<string, THREE.Object3D>
): Map<string, THREE.AnimationClip> | null {
  const animKey = genderKey === 'female' ? 'g3d_anims_female' : 'g3d_anims_male';
  const extraKey = genderKey === 'female' ? 'g3d_anims_extra_female' : 'g3d_anims_extra_male';
  const baseClips = glbRegistry.getAnimations(animKey);
  const extraClips = glbRegistry.getAnimations(extraKey);
  if ((!baseClips || baseClips.length === 0) && (!extraClips || extraClips.length === 0)) return null;

  const refY = G3D_REF_HIPS_LOCAL_Y[genderKey];
  // Allow full range down to 0.32 so baby_toddler (36.01 / 92.023 = 0.391) stays planted flush on floor & bed
  const yScale = refY > 1 ? Math.max(0.32, Math.min(1.25, hipsLocalY / refY)) : 1;
  const hasExtra = extraClips && extraClips.length > 0 ? 1 : 0;
  const refScene = glbRegistry.getAnimScene(animKey) || glbRegistry.getAnimScene(extraKey);
  const retargetedFlag = refScene ? 'rt' : 'raw';
  // Cache once per character archetype (retargeted clips are shared across every spawned instance!)
  const cacheKey = `${avatarKey}_${genderKey}_${Math.round(yScale * 25)}_x${hasExtra}_${retargetedFlag}`;
  const cached = normalizedClipCache.get(cacheKey);
  if (cached) return cached;

  const allRaw = [...(baseClips || []), ...(extraClips || [])];
  const map = new Map<string, THREE.AnimationClip>();

  if (refScene) {
    // Compute exact world-space rest orientations for both reference skeleton & target character in pure model space
    refScene.updateMatrixWorld(true);
    targetRoot.updateMatrixWorld(true);

    const refNameMap = new Map<string, THREE.Object3D>();
    refScene.traverse((obj) => {
      if (obj.name && !refNameMap.has(obj.name)) {
        refNameMap.set(obj.name, obj);
      }
    });

    const refRestLocalQ = new Map<string, THREE.Quaternion>();
    const refRestWorldQ = new Map<string, THREE.Quaternion>();
    const refInvRestWorldQ = new Map<string, THREE.Quaternion>();
    const tgtRestWorldQ = new Map<string, THREE.Quaternion>();

    for (const b of G3D_CORE_BONES) {
      const rObj = refNameMap.get(b);
      if (rObj) {
        refRestLocalQ.set(b, rObj.quaternion.clone());
        const rWQ = new THREE.Quaternion();
        rObj.getWorldQuaternion(rWQ);
        refRestWorldQ.set(b, rWQ);
        refInvRestWorldQ.set(b, rWQ.clone().invert());
      }
      const tObj = targetNameMap.get(b);
      if (tObj) {
        const tWQ = new THREE.Quaternion();
        tObj.getWorldQuaternion(tWQ);
        tgtRestWorldQ.set(b, tWQ);
      }
    }

    const refHipsObj = refNameMap.get('Hips');
    const tgtHipsObj = targetNameMap.get('Hips');
    const refHipsParentWQ = new THREE.Quaternion();
    if (refHipsObj?.parent) refHipsObj.parent.getWorldQuaternion(refHipsParentWQ);
    const tgtHipsParentWQ = new THREE.Quaternion();
    if (tgtHipsObj?.parent) tgtHipsObj.parent.getWorldQuaternion(tgtHipsParentWQ);

    const refHipsRestPos = refHipsObj ? refHipsObj.position.clone() : new THREE.Vector3(0, refY, 0);
    const tgtHipsRestPos = tgtHipsObj ? tgtHipsObj.position.clone() : new THREE.Vector3(0, hipsLocalY, 0);

    for (const src of allRaw) {
      map.set(
        src.name,
        retargetClipToCharacter(
          src,
          refScene,
          targetNameMap,
          refNameMap,
          refRestLocalQ,
          refRestWorldQ,
          refInvRestWorldQ,
          tgtRestWorldQ,
          refHipsParentWQ,
          tgtHipsParentWQ,
          yScale,
          refHipsRestPos,
          tgtHipsRestPos
        )
      );
    }
  } else {
    // Fallback if anim scene wasn't cached yet
    for (const src of allRaw) {
      const clip = src.clone();
      const isLocomotion = G3D_LOCOMOTION_CLIPS.has(clip.name);
      for (let i = 0; i < clip.tracks.length; i++) {
        const tr = clip.tracks[i];
        if (!tr.name.endsWith('.position') || !/^Hips\./i.test(tr.name)) continue;
        const vals = tr.values;
        if (vals.length < 3) continue;
        const x0 = vals[0];
        const z0 = vals[2];
        for (let j = 0; j < vals.length; j += 3) {
          if (isLocomotion) {
            vals[j] = x0;
            vals[j + 2] = z0;
          } else {
            vals[j] = x0 + (vals[j] - x0) * yScale;
            vals[j + 2] = z0 + (vals[j + 2] - z0) * yScale;
          }
          vals[j + 1] = vals[j + 1] * yScale;
        }
      }
      map.set(clip.name, clip);
    }
  }

  normalizedClipCache.set(cacheKey, map);
  return map;
}

function firstLoaded(candidates: string[], fallback: string): string {
  for (const k of candidates) {
    if (glbRegistry.hasModel(k)) return k;
  }
  return fallback;
}

export function pickGrab3dAvatarKey(appearance: HumanoidAppearance): {
  key: string;
  genderKey: 'male' | 'female';
  isChild: boolean;
  isToddler: boolean;
} {
  const seed = Math.abs(appearance.variantSeed ?? 0);
  const age = appearance.age ?? 30;
  const isFemale = Boolean(appearance.isFemale);

  // Player Doctor
  if (appearance.isPlayer) {
    if (isFemale) {
      if (appearance.medicalWear === 'none') {
        const key = firstLoaded(['g3d_casual_woman', 'g3d_nurse', 'g3d_female_athlete'], 'g3d_casual_woman');
        return { key, genderKey: 'female', isChild: false, isToddler: false };
      }
      if (appearance.medicalWear === 'lab_coat') {
        const key = firstLoaded(['g3d_scientist', 'g3d_nurse', 'g3d_casual_woman'], 'g3d_nurse');
        return { key, genderKey: key === 'g3d_scientist' ? 'male' : 'female', isChild: false, isToddler: false };
      }
      const key = firstLoaded(['g3d_nurse', 'g3d_casual_woman'], 'g3d_nurse');
      return { key, genderKey: 'female', isChild: false, isToddler: false };
    }
    if (appearance.medicalWear === 'none') {
      const key = firstLoaded(['g3d_casual_man', 'g3d_teacher', 'g3d_doctor'], 'g3d_casual_man');
      return { key, genderKey: 'male', isChild: false, isToddler: false };
    }
    const key = firstLoaded(['g3d_doctor', 'g3d_casual_man'], 'g3d_doctor');
    return { key, genderKey: 'male', isChild: false, isToddler: false };
  }

  // Clinic Staff
  if (appearance.isStaff) {
    if (isFemale) {
      if (appearance.role === 'receptionist') {
        const key = firstLoaded(['g3d_casual_woman', 'g3d_nurse'], 'g3d_casual_woman');
        return { key, genderKey: 'female', isChild: false, isToddler: false };
      }
      if (appearance.medicalWear === 'lab_coat' && glbRegistry.hasModel('g3d_scientist')) {
        return { key: 'g3d_scientist', genderKey: 'male', isChild: false, isToddler: false };
      }
      const key = firstLoaded(['g3d_nurse', 'g3d_casual_woman'], 'g3d_nurse');
      return { key, genderKey: 'female', isChild: false, isToddler: false };
    }
    if (age >= 50 && glbRegistry.hasModel('g3d_elderly_man')) {
      return { key: 'g3d_elderly_man', genderKey: 'male', isChild: false, isToddler: false };
    }
    const key = firstLoaded(['g3d_doctor', 'g3d_scientist', 'g3d_casual_man'], 'g3d_doctor');
    return { key, genderKey: 'male', isChild: false, isToddler: false };
  }

  // Baby / Toddler (ages <= 4)
  if (age <= 4) {
    const key = firstLoaded(['g3d_baby_toddler', 'g3d_child', 'g3d_casual_man'], 'g3d_baby_toddler');
    return {
      key,
      genderKey: 'male',
      isChild: key === 'g3d_baby_toddler' || key === 'g3d_child',
      isToddler: key === 'g3d_baby_toddler',
    };
  }

  // Child (ages 5..12)
  if (age <= 12) {
    const key = firstLoaded(['g3d_child', 'g3d_teenager', 'g3d_casual_man'], 'g3d_child');
    return { key, genderKey: 'male', isChild: key === 'g3d_child', isToddler: false };
  }

  // Teenagers (ages 13..18)
  if (age <= 18) {
    if (isFemale) {
      const key = firstLoaded(['g3d_teen_girl', 'g3d_female_athlete', 'g3d_casual_woman'], 'g3d_casual_woman');
      return { key, genderKey: 'female', isChild: false, isToddler: false };
    }
    const key = firstLoaded(['g3d_teenager', 'g3d_casual_man'], 'g3d_casual_man');
    return { key, genderKey: 'male', isChild: false, isToddler: false };
  }

  // Elderly Patients (ages >= 52)
  if (age >= 52) {
    if (isFemale) {
      const key = firstLoaded(['g3d_elderly_woman', 'g3d_casual_woman'], 'g3d_elderly_woman');
      return { key, genderKey: 'female', isChild: false, isToddler: false };
    }
    if (seed % 5 === 0 && glbRegistry.hasModel('g3d_scientist')) {
      return { key: 'g3d_scientist', genderKey: 'male', isChild: false, isToddler: false };
    }
    const key = firstLoaded(['g3d_elderly_man', 'g3d_casual_man'], 'g3d_elderly_man');
    return { key, genderKey: 'male', isChild: false, isToddler: false };
  }

  // Adult Patients (ages 19..51) — rich rotation across all adult Grab3D models
  if (isFemale) {
    const fPool = ['g3d_casual_woman', 'g3d_female_athlete', 'g3d_nurse', 'g3d_teen_girl'].filter((k) =>
      glbRegistry.hasModel(k)
    );
    const key = fPool.length > 0 ? fPool[seed % fPool.length] : 'g3d_casual_woman';
    return { key, genderKey: 'female', isChild: false, isToddler: false };
  }

  const mPool = ['g3d_casual_man', 'g3d_teacher', 'g3d_doctor', 'g3d_scientist', 'g3d_teenager'].filter((k) =>
    glbRegistry.hasModel(k)
  );
  const key = mPool.length > 0 ? mPool[seed % mPool.length] : 'g3d_casual_man';
  return { key, genderKey: 'male', isChild: false, isToddler: false };
}

export function isGrab3dReadyForAppearance(appearance: HumanoidAppearance): boolean {
  const { key, genderKey } = pickGrab3dAvatarKey(appearance);
  const animKey = genderKey === 'female' ? 'g3d_anims_female' : 'g3d_anims_male';
  return glbRegistry.hasModel(key) && glbRegistry.getAnimations(animKey).length > 0;
}

function createGrab3dHumanoidRig(appearance: HumanoidAppearance): HumanoidRig | null {
  const pick = pickGrab3dAvatarKey(appearance);
  const template = glbRegistry.getModel(pick.key);
  const animKey = pick.genderKey === 'female' ? 'g3d_anims_female' : 'g3d_anims_male';
  if (!template || glbRegistry.getAnimations(animKey).length === 0) {
    return null;
  }

  const g = getGeoms();
  const mats: THREE.Material[] = [];
  const seed = Math.abs(appearance.variantSeed ?? 0);

  const root = new THREE.Group();
  root.userData.ownedMats = mats;

  // Soft lightweight ground contact shadow (replaces heavy real-time character shadows)
  if (appearance.contactShadowTex) {
    const shMat = trackMat(
      mats,
      new THREE.MeshBasicMaterial({
        map: appearance.contactShadowTex,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      })
    );
    const sh = new THREE.Mesh(g.shadowDisc, shMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.008;
    sh.scale.setScalar(pick.isToddler ? 0.62 : pick.isChild ? 0.78 : 1.0);
    root.add(sh);
  }

  // Selection ring
  const ringMat = trackMat(
    mats,
    new THREE.MeshBasicMaterial({
      color: appearance.isStaff ? 0x0ea5e9 : 0x22c55e,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const selectRing = new THREE.Mesh(g.selectRing, ringMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.016;
  selectRing.scale.setScalar(pick.isToddler ? 0.72 : pick.isChild ? 0.86 : 1.0);
  selectRing.visible = false;
  root.add(selectRing);

  // Invisible raycast hit cylinder (updated after crown measurement)
  const hitMat = trackMat(
    mats,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  const hitMesh = new THREE.Mesh(g.hitCyl, hitMat);
  hitMesh.position.y = pick.isToddler ? 0.36 : pick.isChild ? 0.56 : 0.74;
  hitMesh.scale.y = pick.isToddler ? 0.50 : pick.isChild ? 0.76 : 1.0;
  root.add(hitMesh);

  // Clone Grab3D model preserving exact original textures, clothes & proportions (only backpacks removed in GLB assets)
  const bodyPivot = new THREE.Group();
  const cloned = SkeletonUtils.clone(template);
  const scaleY = THREE.MathUtils.clamp(
    G3D_CLINIC_HEIGHT_FIT * (appearance.heightScale ? THREE.MathUtils.lerp(1, appearance.heightScale, 0.3) : 1),
    0.78,
    0.94
  );
  const rawBuild = appearance.buildScale ?? 0.96 + (seed % 7) * 0.013;
  const scaleXZ = scaleY * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp(rawBuild, 0.90, 1.12), 0.55);
  const gentleScale = scaleY;
  bodyPivot.scale.set(scaleXZ, scaleY, scaleXZ);
  bodyPivot.add(cloned);
  root.add(bodyPivot);

  const bones: Record<string, SkinnedBoneRef> = {};
  const nameToObj = new Map<string, THREE.Object3D>();

  cloned.traverse((obj) => {
    if (obj.name && !nameToObj.has(obj.name)) {
      nameToObj.set(obj.name, obj);
    }
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      // Disable heavy shadow maps on characters; soft contact shadow disc handles grounding cleanly
      m.castShadow = false;
      m.receiveShadow = false;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
        (m as THREE.SkinnedMesh).frustumCulled = false;
      }
      // Keep original shared Grab3D materials untouched (already tuned matte/bright in glbRegistry)
    }
  });

  for (const [stdKey, boneName] of Object.entries(G3D_BONE_MAP)) {
    const boneObj = nameToObj.get(boneName);
    if (boneObj) {
      bones[stdKey] = makeBoneRef(boneObj);
    }
  }

  const hipsObj = nameToObj.get('Hips');
  const hipsLocalY = hipsObj ? Math.max(20, hipsObj.position.y) : G3D_REF_HIPS_LOCAL_Y[pick.genderKey];
  const pelvisWorldY = hipsLocalY * 0.01;

  // Measure real bind-pose shoe sole thickness & crown height directly from live Grab3D bones
  cloned.updateMatrixWorld(true);
  const bindBox = new THREE.Box3().setFromObject(cloned);
  const footLObj = nameToObj.get('LeftFoot');
  const footRObj = nameToObj.get('RightFoot');
  const fLY = footLObj ? footLObj.getWorldPosition(_tmpVec).y : bindBox.min.y + 0.08 * scaleY;
  const fRY = footRObj ? footRObj.getWorldPosition(_tmpVec).y : fLY;
  const ankleMinY = Math.min(fLY, fRY);
  const soleOffset = Number.isFinite(bindBox.min.y)
    ? THREE.MathUtils.clamp((ankleMinY - bindBox.min.y) / Math.max(0.45, scaleY), 0.035, 0.145)
    : pick.isToddler
      ? 0.045
      : pick.isChild
        ? 0.062
        : 0.085;

  const headBoneForCrown = nameToObj.get('Head');
  const headBoneWorldY = headBoneForCrown ? headBoneForCrown.getWorldPosition(_tmpVec).y : NaN;
  const bindBoxCrownHeight =
    Number.isFinite(bindBox.max.y) && Number.isFinite(bindBox.min.y)
      ? bindBox.max.y - bindBox.min.y
      : NaN;
  const boneCrownHeight = Number.isFinite(headBoneWorldY)
    ? headBoneWorldY + (pick.isToddler ? 0.18 : pick.isChild ? 0.155 : 0.165) * scaleY
    : NaN;
  const rawCrownHeight = Number.isFinite(boneCrownHeight)
    ? boneCrownHeight
    : Number.isFinite(bindBoxCrownHeight)
      ? bindBoxCrownHeight
      : pick.isToddler
        ? 0.85 * scaleY
        : pick.isChild
          ? 1.30 * scaleY
          : 1.72 * scaleY;
  const crownY = THREE.MathUtils.clamp(
    rawCrownHeight,
    pick.isToddler ? 0.65 : pick.isChild ? 0.92 : 1.28,
    pick.isToddler ? 0.88 : pick.isChild ? 1.26 : 1.62
  );

  // Sync hit cylinder to real scaled character height
  hitMesh.position.y = crownY * 0.5;
  hitMesh.scale.y = THREE.MathUtils.clamp(crownY / 1.45, 0.46, 1.08);

  const clipsMap = getNormalizedGrab3dClips(pick.key, pick.genderKey, hipsLocalY, cloned, nameToObj);
  const mixer = new THREE.AnimationMixer(cloned);
  const actions = new Map<string, THREE.AnimationAction>();
  if (clipsMap) {
    for (const [name, clip] of clipsMap.entries()) {
      const act = mixer.clipAction(clip);
      if (
        CONTINUOUS_LOOP_CLIPS.has(name) ||
        name === 'wave' ||
        name === 'yawn' ||
        name === 'knock_door' ||
        name === 'idle_look_around'
      ) {
        act.setLoop(THREE.LoopRepeat, Infinity);
      }
      actions.set(name, act);
    }
  }

  const defaultClip = actions.has('idle_breathe') ? 'idle_breathe' : actions.has('idle') ? 'idle' : '';
  if (defaultClip) {
    const first = actions.get(defaultClip)!;
    first.time = (seed % 17) * 0.23;
    first.play();
    mixer.update(0.001);
  }

  // Water cup & clinical patient file attached to RightHand (compensate for Grab3D Armature 0.01 scale!)
  let handCup: THREE.Group | undefined;
  let handCupPivot: THREE.Group | undefined;
  let handCupWater: THREE.Mesh | undefined;
  let handFile: THREE.Group | undefined;
  let handScaleComp = 100;
  const rHandBone = nameToObj.get('RightHand');
  if (rHandBone) {
    rHandBone.getWorldScale(_tmpVec);
    const parentEffScale = Math.max(0.0005, _tmpVec.y / Math.max(0.25, scaleY));
    handScaleComp = THREE.MathUtils.clamp(1 / parentEffScale, 1, 200);

    const cupShellMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.36,
        metalness: 0.04,
      })
    );
    const cupRimMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({
        color: 0x1d63ed,
        roughness: 0.28,
        metalness: 0.08,
      })
    );
    const cupWaterMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.24,
        roughness: 0.14,
        transparent: true,
        opacity: 0.88,
      })
    );
    handCup = new THREE.Group();
    handCup.scale.setScalar(handScaleComp);
    handCupPivot = new THREE.Group();
    const cBody = new THREE.Mesh(g.grabCupBody, cupShellMat);
    const cRim = new THREE.Mesh(g.grabCupRim, cupRimMat);
    cRim.rotation.x = Math.PI / 2;
    cRim.position.y = 0.046;
    handCupWater = new THREE.Mesh(g.grabCupWater, cupWaterMat);
    handCupWater.position.y = -0.041;
    handCupWater.userData.noCastShadow = true;
    handCupPivot.add(cBody, cRim, handCupWater);
    handCup.add(handCupPivot);
    handCup.visible = false;
    rHandBone.add(handCup);

    const fileCoverMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.46 })
    );
    const filePaperMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 })
    );
    const fileTabMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42 })
    );
    handFile = new THREE.Group();
    handFile.scale.setScalar(handScaleComp);
    const fCover = new THREE.Mesh(g.grabFileCover, fileCoverMat);
    const fSheets = new THREE.Mesh(g.grabFileSheets, filePaperMat);
    fSheets.position.set(0.006, 0.01, 0.004);
    const fTab = new THREE.Mesh(g.grabFileTab, fileTabMat);
    fTab.position.set(0.065, 0.004, -0.148);
    handFile.add(fCover, fSheets, fTab);
    handFile.visible = false;
    rHandBone.add(handFile);
  }

  return {
    root,
    bodyPivot,
    selectRing,
    hitMesh,
    handCup,
    handCupWater,
    handFile,
    isSkinnedGlb: true,
    hipHeight: pelvisWorldY * gentleScale,
    heightScale: (pick.isToddler ? 0.52 : pick.isChild ? 0.76 : 1.0) * gentleScale,
    bones,
    g3dState: {
      avatarKey: pick.key,
      genderKey: pick.genderKey,
      mixer,
      actions,
      activeClipName: defaultClip,
      lastTimeSec: -1,
      phaseOffset: (seed % 97) * 0.13,
      isChild: pick.isChild,
      isToddler: pick.isToddler,
      hipsLocalY,
      pelvisWorldY,
      handScaleComp,
      gentleScale,
      baseRoll: 0,
      idleModeTimer: 3.5 + (seed % 7) * 1.4,
      idleModeName: defaultClip || 'idle_breathe',
      mixerAccumDt: 0,
      scaleY,
      scaleXZ,
      soleOffset,
      crownY,
      isFemale: pick.genderKey === 'female',
      footLiftSmooth: 0,
      bedGravityY: 0,
      handCupWater,
      handCupPivot,
    },
  };
}

const CONTINUOUS_LOOP_CLIPS = new Set([
  'idle',
  'idle_breathe',
  'native_walk',
  'native_run',
  'walk',
  'stroll',
  'walk_limp',
  'sit_chair_idle',
  'work_table',
  'lie_sleep',
  'bed_supine_idle',
]);

function switchGrab3dClip(
  rb: Grab3dState,
  targetName: string,
  timeScale = 1,
  fadeSec = 0.24
) {
  const next = rb.actions.get(targetName);
  if (!next) return;
  if (rb.activeClipName !== targetName) {
    // Fade out every other currently running or weighted clip so no residual poses fight the new clip
    for (const [name, act] of rb.actions.entries()) {
      if (name !== targetName && (act.isRunning() || act.getEffectiveWeight() > 0.001)) {
        act.fadeOut(fadeSec);
      }
    }
    if (CONTINUOUS_LOOP_CLIPS.has(targetName)) {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.setEffectiveWeight(1).setEffectiveTimeScale(timeScale);
    if (!CONTINUOUS_LOOP_CLIPS.has(targetName) || !next.isRunning()) {
      next.reset();
    }
    next.fadeIn(fadeSec).play();
    rb.activeClipName = targetName;
  } else {
    if (!next.isRunning()) {
      next.setEffectiveWeight(1).setEffectiveTimeScale(timeScale).play();
    }
    const curScale = next.getEffectiveTimeScale();
    if (Math.abs(curScale - timeScale) > 0.015) {
      next.setEffectiveTimeScale(curScale + (timeScale - curScale) * 0.22);
    }
  }
}

function animateGrab3dHumanoid(
  rig: HumanoidRig,
  opts: Parameters<typeof animateHumanoid3D>[1]
) {
  const rb = rig.g3dState!;
  const {
    pose,
    isMoving,
    walkBlend,
    sitBlend,
    lieBlend,
    seatHeight = 0.375,
    lyingHeight = 0.51,
    bedBodyZOffset,
    bedHeadLimitX,
    bedFootLimitX,
    bedPillowX,
    bedRollDelta = 0,
    tiltPitch = -Math.PI / 2,
    bodyRoll = 0,
    proneBlend = 0,
    rightSideBlend = 0,
    leftSideBlend = 0,
    facingRad,
    timeSec: t,
    isSelected,
    activeGait = false,
    activeBike = false,
    activeParallelBars = false,
    activeWallBars = false,
    activePulley = false,
    activeBalance = false,
    isDrinking = false,
    drinkStage = 'none',
    drinkElapsedMs = 0,
    holdingFile = false,
    pickingFile = false,
    pickElapsedMs = 0,
    placingFile = false,
    placeElapsedMs = 0,
    actorSeed = 0,
    seatedActivity = 'idle',
    turnLean = 0,
    lookTargetWorld,
    attentionTargetWorld,
    attentionActive = false,
    isSpeaking = false,
    isFppSession = false,
    vasPain = 0,
    hasRelief = false,
    handshakeBlend = 0,
    handshakeSmile = 0,
    stimLevel = 0,
    stimSpike = 0,
    age = 30,
    hasMobilityAid = false,
    gaitProfile = 'normal',
  } = opts;

  const dt =
    rb.lastTimeSec < 0 ? 0.016 : Math.min(0.08, Math.max(0.001, t - rb.lastTimeSec));
  rb.lastTimeSec = t;

  const wb = walkBlend ?? (isMoving ? 1 : 0);
  const sit = sitBlend ?? (pose === 'seated' ? 1 : 0);
  const lie = lieBlend ?? (pose === 'lying' ? 1 : 0);
  const phaseOff = rb.phaseOffset || (actorSeed % 97) * 0.13;

  // Smooth stimulation state
  if (!rig.stimState) {
    rig.stimState = { lastTimeSec: t, level: 0, spike: 0, pulse: 0, squirmPhase: phaseOff, sideDir: 1 };
  }
  const st = rig.stimState;
  st.lastTimeSec = t;
  st.level = THREE.MathUtils.damp(st.level, stimLevel, 8, dt);
  st.spike = Math.max(stimSpike, st.spike * Math.exp(-dt * 7));
  const stimAmp = st.level * 0.6 + st.spike * 0.4;

  // Selection ring
  rig.selectRing.visible = isSelected;
  if (isSelected) {
    const s = 1 + Math.sin(t * 5.2) * 0.06;
    rig.selectRing.scale.set(s, s, 1);
  }

  // Root heading
  rig.root.rotation.y = facingRad;

  // Smooth seated -> reclining -> lying interpolation (human multi-stage transfer, never rigid plank!)
  const lieSmooth = smoothstep01(lie);
  const isBedEdgeSit = sit > 0.35 && seatHeight >= 0.46 && !activeBike;
  const sideLieAmt = Math.min(1, rightSideBlend + leftSideBlend);
  const isTiltTableBed = bedBodyZOffset !== undefined;

  // Exact floor-compensated seated/lying Y (never plunges feet beneath the floor tiles!)
  // Scaled proportionally for shortened avatars so waiting chairs (0.375), executive chair (0.49) & beds (0.52) stay flush!
  const sitLegRatio = rb.isToddler ? 0.50 : rb.isChild ? 0.72 : 1.0;
  const chairSitY = THREE.MathUtils.clamp(seatHeight - 0.44 * (rb.scaleY / 0.95) * sitLegRatio, -0.05, 0.22);
  const bodyDepthPad = (rb.scaleXZ - 0.86) * 0.085;
  // Lift body cleanly over shoulder breadth while rolling so shoulders/hips never clip into mattress
  const rollLiftArc = Math.sin(Math.min(Math.PI, Math.abs(bodyRoll))) * 0.088;
  const isFloorMat = lyingHeight < 0.28 && !isTiltTableBed;
  const lieFlushY =
    lyingHeight -
    (isFloorMat ? 0.056 : 0.036) +
    (rb.isChild ? 0.018 : 0.008) +
    sideLieAmt * 0.044 +
    proneBlend * 0.032 +
    bodyDepthPad +
    rollLiftArc;

  // Crown-anchored bed positioning:
  // Because bodyPivot rotates around feet (y=0), placing feet at lieZ = crownY + targetCrownX
  // guarantees the top of EVERY patient's head rests cleanly ON the pillow & INSIDE the headboard!
  const crownY = rb.crownY || (rb.isToddler ? 0.73 : rb.isChild ? 1.12 : 1.48);
  const effHeadLim = bedHeadLimitX ?? -0.838;
  const effFootLim = bedFootLimitX ?? 0.838;
  const effPillowX = bedPillowX ?? -0.66;
  const targetCrownX = isTiltTableBed
    ? effHeadLim + 0.06
    : Math.max(effHeadLim + 0.05, Math.min(effPillowX - 0.09, effFootLim - 1.24));
  const usableBedLen = Math.max(1.18, effFootLim - targetCrownX - 0.03);
  const heightExcess = Math.max(0, crownY - usableBedLen);
  const neededCos = THREE.MathUtils.clamp(1 - heightExcess / Math.max(0.42, 0.5 * crownY), 0.55, 1.0);
  const autoHipFlex = isTiltTableBed
    ? 0.05
    : THREE.MathUtils.clamp(Math.acos(neededCos), 0.14, 0.68);
  const lieZ =
    bedBodyZOffset !== undefined
      ? bedBodyZOffset
      : crownY + targetCrownX;

  const vehDuck = Math.max(0, Math.min(1, opts.vehicleDuck ?? 0));

  const hasUnifiedLyingClip =
    !isTiltTableBed && (rb.actions.has('lie_sleep') || rb.actions.has('bed_supine_idle'));
  const usingRealMocapLying = hasUnifiedLyingClip && lie > 0.28;

  if (lie > 0.02) {
    if (usingRealMocapLying) {
      const bedClip = rb.actions.has('lie_sleep') ? 'lie_sleep' : 'bed_supine_idle';
      switchGrab3dClip(rb, bedClip, 0.24 + stimAmp * 0.14, 0.50);

      const mattressTopY = lyingHeight - 0.142;
      const mocapLieZ = 0.78 * rb.scaleY * (rb.isToddler ? 0.55 : rb.isChild ? 0.82 : 1.0) + targetCrownX;
      const bedPitchTarget = isFloorMat
        ? 0.095 * proneBlend
        : THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(0.018, 0.045, sideLieAmt),
            0.118,
            proneBlend
          );
      const mocapAnchorY = mattressTopY + (isFloorMat ? 0.05 : 0.08);
      const breathY = Math.sin(t * 1.45 + phaseOff) * 0.0022 * lieSmooth;
      const swayX = Math.sin(t * 22) * st.spike * 0.004 * lieSmooth;
      const pitchEase = smoothstep01(THREE.MathUtils.clamp((lieSmooth - 0.08) / 0.92, 0, 1));
      rig.bodyPivot.position.set(
        swayX,
        THREE.MathUtils.lerp(chairSitY, mocapAnchorY, lieSmooth) + breathY,
        THREE.MathUtils.lerp(0, mocapLieZ, lieSmooth)
      );
      rig.bodyPivot.rotation.set(
        bedPitchTarget * pitchEase,
        0,
        -bodyRoll * lieSmooth
      );
    } else {
      const targetClip = lie > 0.28 ? 'idle_breathe' : 'sit_chair_idle';
      const clipName = rb.actions.has(targetClip) ? targetClip : 'idle_breathe';
      switchGrab3dClip(rb, clipName, lie > 0.28 ? 0.14 + stimAmp * 0.16 : 0.82, 0.44);

      const settleDip = lieSmooth > 0.84 ? -Math.sin(((lieSmooth - 0.84) / 0.16) * Math.PI) * 0.006 : 0;
      const swayX = Math.sin(t * 22) * st.spike * 0.005 * lieSmooth;
      const breathY = Math.sin(t * 1.45 + phaseOff) * 0.0025 * lieSmooth;
      const rollShiftX = Math.sin(bodyRoll) * 0.02 * lieSmooth;
      rig.bodyPivot.position.set(
        swayX + rollShiftX,
        THREE.MathUtils.lerp(chairSitY, lieFlushY, lieSmooth) + settleDip + breathY,
        THREE.MathUtils.lerp(0, lieZ, lieSmooth)
      );
      const bedBackrestLift =
        !isTiltTableBed && !isFloorMat ? (rb.isChild ? 0.055 : 0.045) * (1 - proneBlend * 0.45) : 0;
      const pitchEase = smoothstep01(THREE.MathUtils.clamp((lieSmooth - 0.08) / 0.92, 0, 1));
      rig.bodyPivot.rotation.set(
        THREE.MathUtils.lerp(0, tiltPitch + bedBackrestLift, pitchEase),
        THREE.MathUtils.lerp(0, bodyRoll, lieSmooth),
        0
      );
    }
  } else if (sit > 0.35) {
    const useWork =
      !activeBike && (seatedActivity === 'typing' || seatedActivity === 'writing');
    let sitClip = 'sit_chair_idle';
    if (useWork && rb.actions.has('work_table')) {
      sitClip = 'work_table';
    } else if (isSpeaking && isFppSession && rb.actions.has('talk')) {
      sitClip = 'talk';
    } else if (handshakeBlend > 0.2 && rb.actions.has('wave')) {
      sitClip = 'wave';
    } else if (!rb.actions.has('sit_chair_idle')) {
      sitClip = 'idle_breathe';
    }
    switchGrab3dClip(rb, sitClip, activeBike ? 1.05 : isBedEdgeSit ? 0.85 : 0.88, 0.38);
    const bikeLean = activeBike ? 0.14 : isBedEdgeSit ? 0.035 : 0;
    rig.bodyPivot.rotation.set(bikeLean, 0, 0);
    rig.bodyPivot.position.set(0, chairSitY, 0);
  } else {
    const movingNow = wb > 0.12 || activeGait || activeParallelBars;
    if (movingNow) {
      const effGait =
        activeParallelBars
          ? 'normal'
          : gaitProfile === 'normal' && age >= 60
            ? 'elderly'
            : gaitProfile;
      let clipName = rb.actions.has('native_walk') ? 'native_walk' : 'walk';
      if (effGait === 'limp' && rb.actions.has('walk_limp')) {
        clipName = 'walk_limp';
      } else if ((effGait === 'elderly' || effGait === 'parkinson' || effGait === 'stroke') && rb.actions.has('stroll')) {
        clipName = 'stroll';
      } else if ((wb < 0.56 || vehDuck > 0.15) && rb.actions.has('stroll')) {
        clipName = 'stroll';
      }
      let speedMul =
        clipName === 'native_walk'
          ? THREE.MathUtils.clamp(wb * 0.92, 0.55, 1.15)
          : clipName === 'stroll'
            ? THREE.MathUtils.clamp(wb * 0.98, 0.60, 1.05)
            : THREE.MathUtils.clamp(wb * 0.90, 0.55, 1.10);
      if (activeGait) {
        speedMul = 0.84;
      } else if (effGait === 'stroke') {
        speedMul = THREE.MathUtils.clamp(wb * 0.72, 0.52, 0.72);
      } else if (effGait === 'parkinson') {
        speedMul = THREE.MathUtils.clamp(wb * 0.70, 0.50, 0.68);
      } else if (effGait === 'limp') {
        speedMul = THREE.MathUtils.clamp(wb * 0.80, 0.58, 0.84);
      } else if (effGait === 'elderly') {
        speedMul = THREE.MathUtils.clamp(wb * 0.82, 0.58, 0.86);
      }
      switchGrab3dClip(rb, clipName, speedMul, 0.22);
    } else if (activeWallBars && rb.actions.has('physio_stretch_full')) {
      switchGrab3dClip(rb, 'physio_stretch_full', 0.86, 0.40);
    } else if ((activePulley || activeBalance) && rb.actions.has('physio_rom_test')) {
      switchGrab3dClip(rb, 'physio_rom_test', 0.88, 0.40);
    } else if (isDrinking && rb.actions.has('drink')) {
      switchGrab3dClip(rb, 'drink', 0.96, 0.30);
    } else if (handshakeBlend > 0.18 && rb.actions.has('wave')) {
      switchGrab3dClip(rb, 'wave', 0.94, 0.26);
    } else if (isSpeaking && isFppSession && rb.actions.has('talk')) {
      switchGrab3dClip(rb, 'talk', 0.95, 0.30);
    } else if (vasPain >= 7 && !hasRelief && !isFppSession && rb.actions.has('idle_hurt')) {
      switchGrab3dClip(rb, 'idle_hurt', 0.85, 0.42);
    } else {
      rb.idleModeTimer -= dt;
      if (rb.idleModeTimer <= 0) {
        const roll = seedHash(actorSeed + Math.floor(t * 0.3));
        if (roll % 7 === 0 && rb.actions.has('idle_look_around')) {
          rb.idleModeName = 'idle_look_around';
          rb.idleModeTimer = 6.5 + (roll % 3);
        } else if (roll % 2 === 0 && rb.actions.has('idle')) {
          rb.idleModeName = 'idle';
          rb.idleModeTimer = 9.0 + (roll % 6);
        } else {
          rb.idleModeName = 'idle_breathe';
          rb.idleModeTimer = 9.5 + (roll % 5);
        }
      }
      const idleClip = rb.actions.has(rb.idleModeName) ? rb.idleModeName : 'idle_breathe';
      switchGrab3dClip(rb, idleClip, 0.88, 0.45);
    }
    const stairAmt = Math.min(1, Math.abs(opts.stairClimb ?? 0));
    const stairDir = opts.stairClimb ?? 0;
    const stairBob =
      movingNow && stairAmt > 0.08
        ? Math.abs(Math.sin(opts.walkPhase ?? t * 4.2)) * 0.026 * stairAmt
        : 0;
    const idleWeightShift = !movingNow ? Math.sin(t * 0.62 + phaseOff) * 0.016 : 0;
    const stairPitch = movingNow && stairAmt > 0.08 ? stairDir * 0.085 : 0;
    const duckPitch = vehDuck * 0.36;
    const duckDrop = vehDuck * -0.14 * rb.scaleY;
    const walkPhaseNow = opts.walkPhase ?? t * 4.2;
    const effGaitBody =
      movingNow && !activeParallelBars
        ? gaitProfile === 'normal' && age >= 60
          ? 'elderly'
          : gaitProfile
        : 'normal';
    let gaitStoop = 0;
    let gaitLeanZ = 0;
    let gaitDipY = 0;
    if (effGaitBody === 'elderly') {
      gaitStoop = 0.055 * wb;
    } else if (effGaitBody === 'parkinson') {
      gaitStoop = 0.125 * wb;
      gaitDipY = -0.012 * wb;
    } else if (effGaitBody === 'stroke') {
      // Gentle lean toward unaffected right side + subtle asymmetric stance dip
      const leftStance = Math.max(0, Math.sin(walkPhaseNow));
      gaitLeanZ = (0.055 + 0.045 * leftStance) * wb;
      gaitDipY = -0.016 * leftStance * wb;
    } else if (effGaitBody === 'limp') {
      // Subtle antalgic dip on painful stance phase (understated & believable)
      const painStance = Math.max(0, Math.sin(walkPhaseNow));
      gaitLeanZ = 0.042 * painStance * wb;
      gaitDipY = -0.020 * painStance * wb;
    }
    rig.bodyPivot.rotation.set(
      stairPitch + duckPitch + gaitStoop,
      0,
      -turnLean * 0.36 + idleWeightShift * 1.1 + gaitLeanZ
    );
    rig.bodyPivot.position.set(
      idleWeightShift,
      stairBob + duckDrop + gaitDipY,
      0
    );
  }

  // Save clean procedural base Y so anti-sink sole guard adds footLiftSmooth exactly ONCE (no double-add!)
  const baseBodyPivotY = rig.bodyPivot.position.y;
  const allowSoleGuard = lie <= 0.04 && sit < 0.25 && wb < 0.08 && vehDuck < 0.08 && !isBedEdgeSit;
  if (allowSoleGuard) {
    rig.bodyPivot.position.y = baseBodyPivotY + rb.footLiftSmooth;
  } else {
    // Smoothly return footLiftSmooth to 0 during walking/seated/lying so it never fights natural stride bounce
    rb.footLiftSmooth = THREE.MathUtils.damp(rb.footLiftSmooth, 0, 14.0, dt);
    if (lie <= 0.04 && vehDuck < 0.08 && !isBedEdgeSit && Math.abs(rb.footLiftSmooth) > 1e-4) {
      rig.bodyPivot.position.y = baseBodyPivotY + rb.footLiftSmooth;
    }
  }

  // Throttle idle/seated background character skeletal updates smoothly (full rate for walking/FPP/rolling/selected)
  const isActivelyPosturing =
    (lie > 0.02 && lie < 0.98) || Math.abs(bedRollDelta) > 0.03;
  const isHighPriorityActor =
    isFppSession ||
    isSelected ||
    isActivelyPosturing ||
    wb > 0.08 ||
    activeGait ||
    activeParallelBars ||
    activeBike ||
    handshakeBlend > 0.05 ||
    stimAmp > 0.08 ||
    vehDuck > 0.05 ||
    isDrinking ||
    holdingFile ||
    pickingFile ||
    placingFile;
  rb.mixerAccumDt += dt;
  const minMixerInterval = isHighPriorityActor ? 0 : humanoidMobileMode ? 0.05 : 0.033;
  let didMixerUpdate = false;
  if (rb.mixerAccumDt >= minMixerInterval) {
    rb.mixer.update(Math.min(0.10, rb.mixerAccumDt));
    rb.mixerAccumDt = 0;
    didMixerUpdate = true;

    // Single world-matrix refresh per actor per mixer tick (eliminates ~15 redundant cascades!)
    rig.root.updateMatrixWorld(true);

    // Real-time anti-sink sole guard (only when calmly standing idle — never fights walk cycle vertical bounce!)
    if (allowSoleGuard) {
      const fLBone = rig.bones?.FootL?.bone;
      const fRBone = rig.bones?.FootR?.bone;
      if (fLBone && fRBone) {
        const fLWorldY = fLBone.matrixWorld.elements[13];
        const fRWorldY = fRBone.matrixWorld.elements[13];
        const minAnkleLocalY = Math.min(fLWorldY, fRWorldY) - rig.root.position.y;
        const soleClearance = minAnkleLocalY - rb.soleOffset * rb.scaleY;
        const rawSoleUnshifted = soleClearance - rb.footLiftSmooth;
        let targetLift = 0;
        if (rawSoleUnshifted < 0.008) {
          targetLift = Math.min(0.18, 0.008 - rawSoleUnshifted);
        } else if (rawSoleUnshifted > 0.032) {
          targetLift = -Math.min(0.05, rawSoleUnshifted - 0.012);
        }
        rb.footLiftSmooth = THREE.MathUtils.damp(
          rb.footLiftSmooth,
          targetLift,
          targetLift > rb.footLiftSmooth ? 18.0 : 12.0,
          dt
        );
        rig.bodyPivot.position.y = baseBodyPivotY + rb.footLiftSmooth;
      }
    }
  }

  const rotateBoneWorldAxis = (
    bone: THREE.Object3D | undefined,
    axisX: number,
    axisY: number,
    axisZ: number,
    angle: number,
    updateChildren = false
  ) => {
    if (!bone || !bone.parent || Math.abs(angle) < 1e-4) return;
    _localRight.set(axisX, axisY, axisZ).normalize();
    _deltaQ.setFromAxisAngle(_localRight, angle);
    bone.parent.getWorldQuaternion(_parentWorldQ);
    bone.getWorldQuaternion(_headWorldQ);
    _headWorldQ.premultiply(_deltaQ);
    bone.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
    if (updateChildren) {
      bone.updateWorldMatrix(false, true);
    }
  };

  // Helper that rotates in the actor's bodyPivot-aligned anatomical frame so every joint bend
  // works identically whether standing, seated, reclining, supine, side-lying, tilted, or prone!
  const rotateBonePivotAxis = (
    bone: THREE.Object3D | undefined,
    axis: THREE.Vector3,
    angle: number,
    updateChildren = false
  ) => {
    if (!bone || !bone.parent || Math.abs(angle) < 1e-4) return;
    _deltaQ.setFromAxisAngle(axis, angle);
    bone.parent.getWorldQuaternion(_parentWorldQ);
    bone.getWorldQuaternion(_headWorldQ);
    _headWorldQ.premultiply(_deltaQ);
    bone.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
    if (updateChildren) {
      bone.updateWorldMatrix(false, true);
    }
  };

  const rUpperArm = rig.bones?.UpperArmR?.bone;
  const rForearm = rig.bones?.LowerArmR?.bone;
  const rHand = rig.bones?.HandR?.bone;
  const lUpperArm = rig.bones?.UpperArmL?.bone;
  const lForearm = rig.bones?.LowerArmL?.bone;
  const spineBone = rig.bones?.Spine?.bone;
  const chestBone = rig.bones?.Chest?.bone;
  const uLegL = rig.bones?.UpperLegL?.bone;
  const lLegL = rig.bones?.LowerLegL?.bone;
  const uLegR = rig.bones?.UpperLegR?.bone;
  const lLegR = rig.bones?.LowerLegR?.bone;
  const footL = rig.bones?.FootL?.bone;
  const footR = rig.bones?.FootR?.bone;
  const uArmL = lUpperArm;
  const uArmR = rUpperArm;
  const lArmL = lForearm;
  const lArmR = rForearm;

  const activeDrinkRb = isDrinking && sit < 0.25 && lie < 0.05 && drinkStage !== 'none';
  const showPickFile = pickingFile && pickElapsedMs >= 500;
  const showPlaceFile = placingFile && placeElapsedMs < 520 && holdingFile;
  const activeFileRb =
    !activeDrinkRb &&
    sit < 0.25 &&
    lie < 0.05 &&
    (showPickFile || showPlaceFile || (holdingFile && !pickingFile && !placingFile));

  if (rig.handCup) {
    const inHandNow =
      activeDrinkRb && (drinkStage !== 'filling' || drinkElapsedMs >= 1200);
    rig.handCup.visible = inHandNow;
  }
  if (rig.handFile) {
    rig.handFile.visible = activeFileRb;
  }

  const headRef = rig.bones?.Head?.bone;

  // CRITICAL: Gate ALL additive procedural bone rotations strictly inside if (didMixerUpdate)
  // so rotations are applied freshly once per mixer frame and NEVER accumulate/spin between throttled ticks!
  if (didMixerUpdate) {
  // === HUMAN BIOMECHANICAL POSTURE SOLVER (fallback when real mocap lying clip isn't active + subtle modest knees while seated) ===
  if ((!usingRealMocapLying && lie > 0.02) || (sit > 0.35 && !activeBike && rb.isFemale)) {
    rig.bodyPivot.getWorldQuaternion(_pivotWorldQ);
    _pivotRight.set(1, 0, 0).applyQuaternion(_pivotWorldQ).normalize();
    _pivotUp.set(0, 1, 0).applyQuaternion(_pivotWorldQ).normalize();
    _pivotFwd.set(0, 0, 1).applyQuaternion(_pivotWorldQ).normalize();

    if (!usingRealMocapLying && lie > 0.02) {
      const transferBell = Math.sin(lieSmooth * Math.PI); // peaks mid-recline / mid-sit-up
      const settledLie = smoothstep01(THREE.MathUtils.clamp((lieSmooth - 0.35) / 0.65, 0, 1));
      const supineWt = settledLie * (1 - sideLieAmt) * (1 - proneBlend);
      const proneWt = settledLie * proneBlend;
      const sideR = settledLie * rightSideBlend;
      const sideL = settledLie * leftSideBlend;
      const sideTot = Math.min(1, sideR + sideL);

      const rollSign = Math.abs(bedRollDelta) > 0.02 ? Math.sign(bedRollDelta) : 0;
      const rollAct = THREE.MathUtils.clamp(Math.abs(bedRollDelta) / 0.55, 0, 1) * (lieSmooth > 0.72 ? 1 : 0);

      if (rollAct > 0.02) {
        rotateBonePivotAxis(spineBone, _pivotUp, rollSign * 0.14 * rollAct, true);
        rotateBonePivotAxis(chestBone, _pivotUp, rollSign * 0.22 * rollAct);
      }
      const lieBreath = Math.sin(t * 1.65 + phaseOff);
      rotateBonePivotAxis(chestBone, _pivotRight, -0.026 * lieBreath * settledLie);
      if (transferBell > 0.02) {
        rotateBonePivotAxis(spineBone, _pivotRight, 0.14 * transferBell, true);
        rotateBonePivotAxis(chestBone, _pivotRight, 0.12 * transferBell);
      }

      const supHip = autoHipFlex + Math.sin(t * 0.35 + phaseOff) * 0.02;
      const supKnee = supHip * 1.82;
      const proneHip = -0.04;
      const proneKnee = isTiltTableBed ? 0.06 : Math.min(0.46, Math.max(0.14, heightExcess * 1.15));
      const sideBottomHip = 0.42;
      const sideBottomKnee = 0.68;
      const sideTopHip = 0.74;
      const sideTopKnee = 1.04;
      const sideLHip = sideR > sideL ? sideTopHip : sideBottomHip;
      const sideLKnee = sideR > sideL ? sideTopKnee : sideBottomKnee;
      const sideRHip = sideR > sideL ? sideBottomHip : sideTopHip;
      const sideRKnee = sideR > sideL ? sideBottomKnee : sideTopKnee;
      const reclineLiftHip = 0.48 * transferBell;
      const reclineLiftKnee = 0.72 * transferBell;
      const rollPushL = rollAct * (rollSign < 0 ? 1.0 : 0.25);
      const rollPushR = rollAct * (rollSign > 0 ? 1.0 : 0.25);

      const hipL =
        supHip * supineWt + proneHip * proneWt + sideLHip * sideTot + reclineLiftHip + 0.42 * rollPushL;
      const kneeL =
        supKnee * supineWt + proneKnee * proneWt + sideLKnee * sideTot + reclineLiftKnee + 0.68 * rollPushL;
      const hipR =
        supHip * supineWt + proneHip * proneWt + sideRHip * sideTot + reclineLiftHip + 0.42 * rollPushR;
      const kneeR =
        supKnee * supineWt + proneKnee * proneWt + sideRKnee * sideTot + reclineLiftKnee + 0.68 * rollPushR;

      const legAdduct = (rb.isFemale ? 0.10 : 0.065) * (0.45 + 0.55 * Math.max(sideTot, proneWt));
      rotateBonePivotAxis(uLegL, _pivotRight, -hipL);
      rotateBonePivotAxis(uLegR, _pivotRight, -hipR);
      rotateBonePivotAxis(uLegL, _pivotFwd, -legAdduct, true);
      rotateBonePivotAxis(uLegR, _pivotFwd, legAdduct, true);
      rotateBonePivotAxis(lLegL, _pivotRight, kneeL, true);
      rotateBonePivotAxis(lLegR, _pivotRight, kneeR, true);

      const footRelax = supineWt * 0.14 + proneWt * 0.26;
      rotateBonePivotAxis(footL, _pivotRight, footRelax);
      rotateBonePivotAxis(footR, _pivotRight, footRelax);

      if (transferBell > 0.04) {
        rotateBonePivotAxis(uArmL, _pivotRight, 0.26 * transferBell);
        rotateBonePivotAxis(uArmR, _pivotRight, 0.26 * transferBell);
        rotateBonePivotAxis(uArmL, _pivotFwd, 0.18 * transferBell, true);
        rotateBonePivotAxis(uArmR, _pivotFwd, -0.18 * transferBell, true);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.48 * transferBell);
        rotateBonePivotAxis(lArmR, _pivotRight, -0.48 * transferBell);
      }
      if (supineWt > 0.04) {
        rotateBonePivotAxis(uArmL, _pivotFwd, 0.07 * supineWt);
        rotateBonePivotAxis(uArmR, _pivotFwd, -0.07 * supineWt);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.18 * supineWt, true);
        rotateBonePivotAxis(uArmR, _pivotRight, -0.18 * supineWt, true);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.42 * supineWt);
        rotateBonePivotAxis(lArmR, _pivotRight, -0.42 * supineWt);
        rotateBonePivotAxis(lArmL, _pivotUp, -0.22 * supineWt);
        rotateBonePivotAxis(lArmR, _pivotUp, 0.22 * supineWt);
      }
      if (proneWt > 0.04) {
        rotateBonePivotAxis(uArmL, _pivotFwd, 0.72 * proneWt);
        rotateBonePivotAxis(uArmR, _pivotFwd, -0.72 * proneWt);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.82 * proneWt, true);
        rotateBonePivotAxis(uArmR, _pivotRight, -0.82 * proneWt, true);
        rotateBonePivotAxis(lArmL, _pivotRight, -1.12 * proneWt);
        rotateBonePivotAxis(lArmR, _pivotRight, -1.12 * proneWt);
      }
      if (sideTot > 0.04) {
        const topIsL = sideR > sideL;
        const botArmU = topIsL ? rUpperArm : lUpperArm;
        const botArmL = topIsL ? rForearm : lForearm;
        const topArmU = topIsL ? lUpperArm : rUpperArm;
        const topArmL = topIsL ? lForearm : rForearm;
        const topDir = topIsL ? 1 : -1;
        rotateBonePivotAxis(botArmU, _pivotRight, -0.58 * sideTot);
        rotateBonePivotAxis(botArmU, _pivotFwd, -topDir * 0.12 * sideTot, true);
        rotateBonePivotAxis(botArmL, _pivotRight, -0.92 * sideTot);
        rotateBonePivotAxis(topArmU, _pivotRight, -0.46 * sideTot);
        rotateBonePivotAxis(topArmU, _pivotFwd, -topDir * 0.24 * sideTot, true);
        rotateBonePivotAxis(topArmL, _pivotRight, -1.04 * sideTot);
      }
      if (rollAct > 0.04) {
        const reachArmU = rollSign < 0 ? lUpperArm : rUpperArm;
        const reachArmL = rollSign < 0 ? lForearm : rForearm;
        const rDir = rollSign < 0 ? -1 : 1;
        rotateBonePivotAxis(reachArmU, _pivotRight, -0.78 * rollAct);
        rotateBonePivotAxis(reachArmU, _pivotFwd, rDir * 0.42 * rollAct, true);
        rotateBonePivotAxis(reachArmL, _pivotRight, -0.68 * rollAct);
      }
    } else if (sit > 0.35 && !activeBike && rb.isFemale) {
      // Gentle modest knee alignment while preserving Grab3D's natural seated torso & arms
      rotateBonePivotAxis(uLegL, _pivotFwd, -0.045);
      rotateBonePivotAxis(uLegR, _pivotFwd, 0.045);
    }
  }

  // Subtle natural calm breathing & gentle clinical gait overlays layered cleanly once per mixer tick
  if (usingRealMocapLying && lie > 0.28) {
    rig.bodyPivot.getWorldQuaternion(_pivotWorldQ);
    _pivotRight.set(1, 0, 0).applyQuaternion(_pivotWorldQ).normalize();
    const calmBreath = Math.sin(t * 1.45 + phaseOff);
    rotateBonePivotAxis(chestBone, _pivotRight, -0.020 * calmBreath * lieSmooth);
  } else if (lie <= 0.02 && sit <= 0.35 && (wb > 0.08 || activeGait) && !activeParallelBars) {
    const effGaitLimb =
      gaitProfile === 'normal' && age >= 60 ? 'elderly' : gaitProfile;
    if (effGaitLimb !== 'normal') {
      rig.bodyPivot.getWorldQuaternion(_pivotWorldQ);
      _pivotRight.set(1, 0, 0).applyQuaternion(_pivotWorldQ).normalize();
      _pivotFwd.set(0, 0, 1).applyQuaternion(_pivotWorldQ).normalize();
      const wp = opts.walkPhase ?? t * 4.2;
      if (effGaitLimb === 'stroke') {
        rotateBonePivotAxis(uArmL, _pivotFwd, -0.14 * wb);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.18 * wb, true);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.68 * wb);
        const swingL = Math.max(0, Math.sin(wp + Math.PI));
        rotateBonePivotAxis(uLegL, _pivotFwd, -0.09 * swingL * wb);
      } else if (effGaitLimb === 'parkinson') {
        rotateBonePivotAxis(spineBone, _pivotRight, 0.06 * wb);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.14 * wb, true);
        rotateBonePivotAxis(uArmR, _pivotRight, -0.14 * wb, true);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.34 * wb);
        rotateBonePivotAxis(lArmR, _pivotRight, -0.34 * wb);
      } else if (effGaitLimb === 'elderly') {
        rotateBonePivotAxis(spineBone, _pivotRight, 0.04 * wb);
      } else if (effGaitLimb === 'limp') {
        const painSwing = Math.max(0, Math.sin(wp));
        rotateBonePivotAxis(spineBone, _pivotFwd, 0.035 * painSwing * wb);
      }
    }
  } else if (lie <= 0.02 && wb <= 0.08 && !activeGait && !activeWallBars && !activePulley && !activeBalance) {
    // Gentle subtle breathing lift on calm standing & seated idle characters
    rig.bodyPivot.getWorldQuaternion(_pivotWorldQ);
    _pivotRight.set(1, 0, 0).applyQuaternion(_pivotWorldQ).normalize();
    const idleBreath = Math.sin(t * 1.65 + phaseOff);
    rotateBonePivotAxis(chestBone, _pivotRight, -0.016 * idleBreath);
  }

  // Realistic world-axis hand props & articulated drinking / typing / file-carrying on Grab3D rigs

  let drinkHeadBackPitch = 0;
  if (activeDrinkRb && rUpperArm && rForearm && rHand) {
    rig.root.updateMatrixWorld(true);
    const fwdX = Math.sin(facingRad);
    const fwdZ = Math.cos(facingRad);
    const rightX = Math.cos(facingRad);
    const rightZ = -Math.sin(facingRad);

    let armRaise = 0;
    let elbowBend = 0;
    let cupTilt = 0;
    let waterLevel = 1.0;

    if (drinkStage === 'filling') {
      const f = smoothstep01(THREE.MathUtils.clamp(drinkElapsedMs / 600, 0, 1));
      const pickupF = drinkElapsedMs >= 1150 ? smoothstep01((drinkElapsedMs - 1150) / 300) : 0;
      armRaise = 0.58 * f + 0.14 * pickupF;
      elbowBend = 0.42 * f + 0.25 * pickupF;
      cupTilt = 0;
      waterLevel = THREE.MathUtils.clamp(drinkElapsedMs / 1220, 0.12, 1);
    } else if (drinkStage === 'sipping') {
      // Two natural sipping beats with visible water drain & slight head tilt back
      const sipLocal = THREE.MathUtils.clamp((drinkElapsedMs - 1450) / 2000, 0, 1);
      const liftUp = smoothstep01(Math.min(1, sipLocal / 0.22));
      const putDown = sipLocal > 0.84 ? 1 - smoothstep01((sipLocal - 0.84) / 0.16) : 1;
      const sipBeat = 0.72 + 0.28 * Math.sin(sipLocal * Math.PI * 2.0 - Math.PI * 0.5);
      const amp = liftUp * putDown;
      armRaise = THREE.MathUtils.lerp(0.68, 1.06, amp);
      elbowBend = THREE.MathUtils.lerp(0.62, 1.56, amp * (0.85 + 0.15 * sipBeat));
      cupTilt = amp * (0.72 + 0.34 * sipBeat);
      drinkHeadBackPitch = -0.26 * amp * (0.65 + 0.35 * sipBeat);
      waterLevel = THREE.MathUtils.lerp(0.96, 0.14, smoothstep01(sipLocal));
    } else if (drinkStage === 'returning') {
      const rF = THREE.MathUtils.clamp((drinkElapsedMs - 3450) / 400, 0, 1);
      armRaise = THREE.MathUtils.lerp(0.62, 0.28, rF);
      elbowBend = THREE.MathUtils.lerp(0.55, 0.25, rF);
      cupTilt = 0.08 * (1 - rF);
      waterLevel = 0.12;
      // Gently swing arm slightly left toward the return basket
      rotateBoneWorldAxis(rUpperArm, 0, 1, 0, -0.34 * Math.sin(rF * Math.PI * 0.85));
    }

    // Layer natural right-arm raise & elbow bend toward mouth in actor's facing frame
    rotateBoneWorldAxis(rUpperArm, rightX, 0, rightZ, -armRaise);
    rotateBoneWorldAxis(rUpperArm, fwdX, 0, fwdZ, -0.14 * armRaise);
    rotateBoneWorldAxis(rForearm, rightX, 0, rightZ, -elbowBend);

    // Keep the 3D cup upright in world space, tilted smoothly toward the lips during sipping!
    if (rig.handCup && rb.handCupPivot && rig.handCup.visible) {
      rHand.getWorldQuaternion(_parentWorldQ);
      rig.handCup.quaternion.copy(_parentWorldQ.invert()).multiply(rig.root.quaternion);
      const cupOffsetX = 0.015;
      const cupOffsetY = drinkStage === 'sipping' ? 0.045 : 0.02;
      const cupOffsetZ = 0.04;
      _tmpVec.set(cupOffsetX, cupOffsetY, cupOffsetZ);
      rig.handCup.position.set(0, 0, 0);
      rig.handCup.position.add(_tmpVec.multiplyScalar(0.35 * rb.handScaleComp));
      // Negative X tilts top of cup back toward face (+Z is forward, -Z is mouth)
      rb.handCupPivot.rotation.set(-cupTilt, 0, 0);
      if (rb.handCupWater) {
        rb.handCupWater.scale.y = Math.max(0.06, waterLevel);
      }
    }
  } else if ((activeFileRb || pickingFile || placingFile) && rUpperArm && rForearm && rHand) {
    rig.root.updateMatrixWorld(true);
    const rightX = Math.cos(facingRad);
    const rightZ = -Math.sin(facingRad);
    const reachAmt =
      pickingFile
        ? 0.45 + 0.35 * Math.sin(Math.min(1, pickElapsedMs / 900) * Math.PI)
        : placingFile
          ? 0.4 + 0.25 * (1 - Math.min(1, placeElapsedMs / 700))
          : 0.42;
    rotateBoneWorldAxis(rUpperArm, rightX, 0, rightZ, -reachAmt);
    rotateBoneWorldAxis(rForearm, rightX, 0, rightZ, -0.78);
    if (rig.handFile && rig.handFile.visible) {
      rHand.getWorldQuaternion(_parentWorldQ);
      rig.handFile.quaternion.copy(_parentWorldQ.invert()).multiply(rig.root.quaternion);
      rig.handFile.rotation.x += 0.22;
      rig.handFile.position.set(0.01 * rb.handScaleComp, -0.02 * rb.handScaleComp, 0.04 * rb.handScaleComp);
    }
  } else if (sit > 0.4 && lie <= 0.02 && !activeBike && seatedActivity === 'typing' && rForearm && lForearm) {
    // Synchronized subtle alternating keyboard typing motion on top of work_table clip
    const rightX = Math.cos(facingRad);
    const rightZ = -Math.sin(facingRad);
    const tapR = Math.sin(t * 10.5 + phaseOff) * 0.065;
    const tapL = Math.sin(t * 10.5 + phaseOff + 1.9) * 0.065;
    rotateBoneWorldAxis(rForearm, rightX, 0, rightZ, tapR);
    rotateBoneWorldAxis(lForearm, rightX, 0, rightZ, tapL);
  } else if (sit > 0.4 && lie <= 0.02 && !activeBike && seatedActivity === 'writing' && rForearm) {
    const rightX = Math.cos(facingRad);
    const rightZ = -Math.sin(facingRad);
    const writeX = Math.sin(t * 5.2 + phaseOff) * 0.045;
    const writeY = Math.cos(t * 3.1 + phaseOff) * 0.06;
    rotateBoneWorldAxis(rForearm, rightX, 0, rightZ, writeX);
    rotateBoneWorldAxis(rForearm, 0, 1, 0, writeY);
  }

  // Grab3D High Detail characters have no facial morph targets; head posture & eye-contact are layered on the Head bone.
  const gTarget = attentionActive && attentionTargetWorld ? attentionTargetWorld : lookTargetWorld;
  if (headRef && headRef.parent) {
    let applyYaw = 0;
    let applyPitch = 0;
    if (lie > 0.55 && proneBlend > 0.25) {
      // Gently turn head sideways around spine axis so cheek rests calmly on pillow (never nose-down into mattress!)
      rig.bodyPivot.getWorldQuaternion(_pivotWorldQ);
      _pivotFwd.set(0, 0, 1).applyQuaternion(_pivotWorldQ).normalize();
      const headTurnDir = bodyRoll >= 0 ? 1 : -1;
      rotateBonePivotAxis(headRef, _pivotFwd, headTurnDir * 0.78 * proneBlend);
    } else if (usingRealMocapLying && lie > 0.55) {
      // Calm resting head alignment on pillow with tiny slow breathing stillness
    } else if (lie > 0.55 && sideLieAmt >= 0.2) {
      // Keep neck neutrally aligned on the pillow in side-lying
    } else if (lie > 0.55) {
      applyYaw = Math.sin(t * 0.35 + phaseOff) * 0.12;
      _localRight.set(0, 1, 0).applyQuaternion(rig.root.quaternion);
      _deltaQ.setFromAxisAngle(_localRight, applyYaw);
      headRef.parent.getWorldQuaternion(_parentWorldQ);
      headRef.getWorldQuaternion(_headWorldQ);
      _headWorldQ.premultiply(_deltaQ);
      headRef.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
    } else if (isDrinking && drinkStage === 'sipping' && Math.abs(drinkHeadBackPitch) > 0.005) {
      headRef.parent.getWorldQuaternion(_parentWorldQ);
      headRef.getWorldQuaternion(_headWorldQ);
      _localRight.set(Math.cos(facingRad), 0, -Math.sin(facingRad)).normalize();
      _deltaQ.setFromAxisAngle(_localRight, drinkHeadBackPitch);
      _headWorldQ.premultiply(_deltaQ);
      headRef.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
    } else if (gTarget && lie < 0.35 && (isFppSession || handshakeBlend > 0.1 || attentionActive || Boolean(lookTargetWorld))) {
      rig.root.getWorldPosition(_tmpVec);
      const eyeY = _tmpVec.y + (rb.isToddler ? 0.62 : rb.isChild ? 0.96 : sit > 0.35 ? 1.12 : 1.38);
      _lookTarget.set(gTarget.x - _tmpVec.x, gTarget.y - eyeY, gTarget.z - _tmpVec.z);
      if (_lookTarget.lengthSq() > 0.04) {
        const targetYaw = Math.atan2(_lookTarget.x, _lookTarget.z);
        applyYaw = THREE.MathUtils.clamp(wrapAngle(targetYaw - facingRad), -0.68, 0.68) * 0.62;
        const horiz = Math.hypot(_lookTarget.x, _lookTarget.z);
        applyPitch =
          THREE.MathUtils.clamp(-Math.atan2(_lookTarget.y, Math.max(0.2, horiz)), -0.34, 0.36) *
          0.55;
        headRef.parent.getWorldQuaternion(_parentWorldQ);
        headRef.getWorldQuaternion(_headWorldQ);
        _deltaQ.setFromAxisAngle(_worldUp, applyYaw);
        _headWorldQ.premultiply(_deltaQ);
        if (Math.abs(applyPitch) > 0.004) {
          _localRight.set(Math.cos(facingRad), 0, -Math.sin(facingRad)).normalize();
          _deltaQ.setFromAxisAngle(_localRight, applyPitch);
          _headWorldQ.premultiply(_deltaQ);
        }
        headRef.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
      }
    } else if (lie < 0.15 && !isFppSession && !isDrinking && didMixerUpdate && (!humanoidMobileMode || isHighPriorityActor)) {
      // Spontaneous subtle head look-around (only on mixer update frames so it never jitters or wastes CPU)
      const lookYaw =
        Math.sin(t * 0.42 + phaseOff) * 0.16 + Math.sin(t * 0.17 + phaseOff * 2.1) * 0.10;
      const lookPitch = Math.sin(t * 0.29 + phaseOff * 1.4) * 0.045;
      headRef.parent.getWorldQuaternion(_parentWorldQ);
      headRef.getWorldQuaternion(_headWorldQ);
      _deltaQ.setFromAxisAngle(_worldUp, lookYaw);
      _headWorldQ.premultiply(_deltaQ);
      _localRight.set(Math.cos(facingRad), 0, -Math.sin(facingRad)).normalize();
      _deltaQ.setFromAxisAngle(_localRight, lookPitch);
      _headWorldQ.premultiply(_deltaQ);
      headRef.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
    }
  }
  } // end if (didMixerUpdate) bone overlay guard

  // Two-way real-time GRAVITY + Mattress/Backrest/Pillow Contact Solver (runs AFTER clips, rolls & head turns!):
  // Exact single-source-of-truth physics: lifts UP if sinking AND pulls DOWN by gravity if floating/flying!
  if (lie > 0.28 && !isTiltTableBed) {
    const gravWeight = smoothstep01(THREE.MathUtils.clamp((lie - 0.28) / 0.42, 0, 1));
    const needsContactSolve =
      didMixerUpdate || Math.abs(bedRollDelta) > 0.02 || lie < 0.98;
    if (needsContactSolve) {
      if (!didMixerUpdate) {
        rig.root.updateMatrixWorld(true);
      }
      const rootX = rig.root.position.x;
      const rootY = rig.root.position.y;
      const rootZ = rig.root.position.z;
      const fwdX = Math.sin(facingRad);
      const fwdZ = Math.cos(facingRad);
      const mattressTopY = lyingHeight - 0.142;
      const isMatSurface = mattressTopY < 0.25;

      // Exact surface profile matching models3d.ts clinic bed geometry (flat deck, angled backrest, contoured pillow)
      const getBedSurfaceY = (alongZ: number): number => {
        if (isMatSurface) return mattressTopY;
        if (alongZ < -0.54) return mattressTopY + 0.058;
        if (alongZ < -0.26) {
          const rampT = THREE.MathUtils.clamp((-0.26 - alongZ) / 0.28, 0, 1);
          return mattressTopY + 0.030 * rampT;
        }
        return mattressTopY;
      };

      const bodyRadScale = rb.isToddler ? 0.72 : rb.isChild ? 0.86 : 1.0;
      const contactBones: Array<{ bone: THREE.Object3D | undefined; r: number }> = [
        { bone: headRef, r: (proneBlend > 0.4 ? 0.088 : 0.095) * rb.scaleY * (rb.isToddler ? 0.92 : 1.0) },
        { bone: rig.bones?.Chest?.bone, r: 0.088 * rb.scaleXZ * bodyRadScale },
        { bone: rig.bones?.Hips?.bone, r: 0.088 * rb.scaleXZ * bodyRadScale },
        { bone: rig.bones?.UpperArmL?.bone, r: 0.065 * rb.scaleXZ * bodyRadScale },
        { bone: rig.bones?.UpperArmR?.bone, r: 0.065 * rb.scaleXZ * bodyRadScale },
        { bone: rig.bones?.FootL?.bone, r: 0.045 * rb.scaleY * bodyRadScale },
        { bone: rig.bones?.FootR?.bone, r: 0.045 * rb.scaleY * bodyRadScale },
      ];

      let minGap = Infinity;
      for (let i = 0; i < contactBones.length; i++) {
        const cb = contactBones[i];
        if (!cb.bone) continue;
        const e = cb.bone.matrixWorld.elements;
        const localY = e[13] - rootY;
        const alongZ = (e[12] - rootX) * fwdX + (e[14] - rootZ) * fwdZ;
        const surfaceY = getBedSurfaceY(alongZ);
        const gap = localY - surfaceY - cb.r;
        if (gap < minGap) {
          minGap = gap;
        }
      }

      if (Number.isFinite(minGap)) {
        rb.bedGravityY = THREE.MathUtils.clamp(-minGap, -0.38, 0.38);
      }
    }
    rig.bodyPivot.position.y += rb.bedGravityY * gravWeight;
  } else {
    rb.bedGravityY = 0;
  }
}

function seedHash(n: number): number {
  const x = Math.sin(Math.abs(n) * 12.9898 + 78.233) * 43758.5453;
  return Math.floor((x - Math.floor(x)) * 1000);
}

export function createHumanoid3D(appearance: HumanoidAppearance): HumanoidRig {
  // Prefer rigged Grab3D High Detail GLB avatars when loaded
  const g3dRig = createGrab3dHumanoidRig(appearance);
  if (g3dRig) {
    return g3dRig;
  }

  const g = getGeoms();
  const mats: THREE.Material[] = [];
  const seed = Math.abs(appearance.variantSeed ?? 0);
  const rawFallbackH = appearance.heightScale ?? (appearance.age && appearance.age < 15 ? 0.78 : 0.96);
  const hScale = appearance.age && appearance.age < 15
    ? THREE.MathUtils.clamp(rawFallbackH * 0.94, 0.68, 0.80)
    : THREE.MathUtils.clamp(rawFallbackH * 0.88, 0.78, 0.90);
  const bScale = appearance.buildScale ?? 1;
  const outfit = resolveOutfitStyle(appearance);
  const isRobe =
    outfit === 'jalabiya' ||
    outfit === 'abaya' ||
    outfit === 'abaya_open' ||
    outfit === 'dress' ||
    outfit === 'sudanese_thobe';
  const medWear = appearance.medicalWear ?? 'none';
  const isLabCoat = medWear === 'lab_coat';
  const isScrubs = medWear === 'scrubs';
  const isShortSleeve =
    isScrubs || (!isLabCoat && !isRobe && appearance.shirtStyle === 'tshirt');

  const skinColor = resolveSkinHex(appearance.skinTone, seed);
  const skinMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72, metalness: 0.0 })
  );
  const hairMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: appearance.hairColor || '#1e1b18', roughness: 0.85 })
  );
  const shirtHex = isLabCoat ? '#f4f6f9' : isScrubs ? appearance.shirtColor || '#0284c7' : appearance.shirtColor || '#ece9e1';
  const shirtMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.82, metalness: 0.0 })
  );
  const innerShirtMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color: isLabCoat ? '#0284c7' : shirtHex,
      roughness: 0.84,
    })
  );
  const pantsMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color: isRobe ? shirtHex : isScrubs ? '#0c4a6e' : isLabCoat ? '#1e293b' : appearance.pantsColor || '#1e293b',
      roughness: 0.84,
    })
  );
  const shoeMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color: isLabCoat || isScrubs ? '#e2e8f0' : '#29221d',
      roughness: 0.58,
      metalness: 0.08,
    })
  );
  const eyeWhiteMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28 })
  );
  const pupilMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: '#1a120b', roughness: 0.25 })
  );
  const mouthMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: '#4d2b24', roughness: 0.75 })
  );
  const accentMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color:
        appearance.headwearStyle === 'turban' || outfit === 'jalabiya'
          ? '#f1ece1'
          : isRobe
            ? appearance.pantsColor || appearance.shirtColor
            : '#d6d3cb',
      roughness: 0.86,
      side: THREE.DoubleSide,
    })
  );

  const root = new THREE.Group();
  root.userData.ownedMats = mats;

  // Ground contact shadow
  if (appearance.contactShadowTex) {
    const shMat = trackMat(
      mats,
      new THREE.MeshBasicMaterial({
        map: appearance.contactShadowTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    const sh = new THREE.Mesh(g.shadowDisc, shMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.008;
    root.add(sh);
  }

  // Selection ring
  const ringMat = trackMat(
    mats,
    new THREE.MeshBasicMaterial({
      color: appearance.isStaff ? 0x0ea5e9 : 0x22c55e,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const selectRing = new THREE.Mesh(g.selectRing, ringMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.016;
  selectRing.visible = false;
  root.add(selectRing);

  // Invisible raycast hit cylinder
  const hitMat = trackMat(
    mats,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  const hitMesh = new THREE.Mesh(g.hitCyl, hitMat);
  hitMesh.position.y = 0.72 * hScale;
  root.add(hitMesh);

  // Main articulated body hierarchy
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.set(hScale * bScale, hScale, hScale * bScale);
  root.add(bodyPivot);

  const hipHeight = 0.67;
  const hips = new THREE.Group();
  hips.position.set(0, hipHeight, 0);
  bodyPivot.add(hips);

  const pelvisMesh = new THREE.Mesh(g.pelvis, pantsMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  hips.add(pelvisMesh);

  // Optional lower robe / jalabiya / abaya skirt attached to hips
  let robeLowerMesh: THREE.Mesh | null = null;
  if (isRobe) {
    robeLowerMesh = new THREE.Mesh(g.robeLower, shirtMat);
    robeLowerMesh.position.y = -0.25;
    robeLowerMesh.castShadow = true;
    robeLowerMesh.receiveShadow = true;
    hips.add(robeLowerMesh);
    const robeMid = new THREE.Mesh(g.robeMid, shirtMat);
    robeMid.position.y = 0.05;
    robeMid.castShadow = true;
    hips.add(robeMid);
  } else if (isLabCoat) {
    const coatFlap = new THREE.Mesh(g.coatFlap, shirtMat);
    coatFlap.position.y = -0.14;
    coatFlap.rotation.y = Math.PI;
    coatFlap.castShadow = true;
    hips.add(coatFlap);
  }

  // Spine -> Chest -> Neck -> Head
  const spine = new THREE.Group();
  spine.position.set(0, 0.075, 0);
  hips.add(spine);

  const torsoMesh = new THREE.Mesh(g.torso, isLabCoat ? innerShirtMat : shirtMat);
  torsoMesh.position.y = 0.155;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  spine.add(torsoMesh);

  if (isLabCoat) {
    const coatOuter = new THREE.Mesh(g.coatFlap, shirtMat);
    coatOuter.position.set(0, 0.14, 0);
    coatOuter.rotation.y = Math.PI;
    coatOuter.scale.set(1.03, 0.92, 1.03);
    coatOuter.castShadow = true;
    spine.add(coatOuter);
  }

  const chest = new THREE.Group();
  chest.position.set(0, 0.25, 0);
  spine.add(chest);

  const chestMesh = new THREE.Mesh(g.chest, isLabCoat ? shirtMat : shirtMat);
  chestMesh.scale.set(1.04, 0.85, 0.72);
  chestMesh.position.y = 0.02;
  chestMesh.castShadow = true;
  chest.add(chestMesh);

  // Staff ID badge
  if (appearance.isStaff) {
    const badgeMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.4 })
    );
    const badge = new THREE.Mesh(g.badge, badgeMat);
    badge.position.set(0.068, 0.03, 0.095);
    chest.add(badge);
  }

  // Optional stethoscope (never on receptionist!)
  if ((appearance.hasStethoscope || (appearance.isPlayer && (isLabCoat || isScrubs))) && appearance.role !== 'receptionist') {
    const stethMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.25 })
    );
    const chromeMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.85 })
    );
    const loop = new THREE.Mesh(g.stethLoop, stethMat);
    loop.position.set(0, 0.09, 0.035);
    loop.rotation.x = Math.PI * 0.48;
    loop.rotation.z = -Math.PI * 0.2;
    chest.add(loop);
    const tube = new THREE.Mesh(g.stethTube, stethMat);
    tube.position.set(0.045, 0.0, 0.095);
    chest.add(tube);
    const headPiece = new THREE.Mesh(g.stethHead, chromeMat);
    headPiece.rotation.x = Math.PI / 2;
    headPiece.position.set(0.045, -0.072, 0.101);
    chest.add(headPiece);
  }

  const neck = new THREE.Group();
  neck.position.set(0, 0.115, 0);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(g.neck, skinMat);
  neckMesh.position.y = 0.045;
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.135, 0);
  neck.add(head);

  const headMesh = new THREE.Mesh(g.head, skinMat);
  headMesh.scale.set(0.95, 1.06, 0.98);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Ears & nose
  const earL = new THREE.Mesh(g.ear, skinMat);
  earL.position.set(0.098, 0.005, -0.005);
  const earR = new THREE.Mesh(g.ear, skinMat);
  earR.position.set(-0.098, 0.005, -0.005);
  const nose = new THREE.Mesh(g.nose, skinMat);
  nose.position.set(0, -0.006, 0.104);
  head.add(earL, earR, nose);

  // Eyes, blinking lids, brows, mouth
  const eyeL = new THREE.Mesh(g.eye, eyeWhiteMat);
  eyeL.position.set(0.036, 0.02, 0.088);
  const pupilL = new THREE.Mesh(g.pupil, pupilMat);
  pupilL.position.set(0, 0, 0.012);
  eyeL.add(pupilL);

  const eyeR = new THREE.Mesh(g.eye, eyeWhiteMat);
  eyeR.position.set(-0.036, 0.02, 0.088);
  const pupilR = new THREE.Mesh(g.pupil, pupilMat);
  pupilR.position.set(0, 0, 0.012);
  eyeR.add(pupilR);

  const lidL = new THREE.Mesh(g.lid, skinMat);
  lidL.position.set(0.036, 0.031, 0.097);
  const lidR = new THREE.Mesh(g.lid, skinMat);
  lidR.position.set(-0.036, 0.031, 0.097);

  const browL = new THREE.Mesh(g.brow, hairMat);
  browL.position.set(0.036, 0.046, 0.095);
  const browR = new THREE.Mesh(g.brow, hairMat);
  browR.position.set(-0.036, 0.046, 0.095);

  const mouthSeam = new THREE.Mesh(g.mouth, mouthMat);
  mouthSeam.position.set(0, -0.038, 0.095);

  head.add(eyeL, eyeR, lidL, lidR, browL, browR, mouthSeam);

  // Headwear & hair
  const hw = appearance.headwearStyle ?? 'none';
  let niqabVeil: THREE.Object3D | undefined;
  if (appearance.hasHijab || appearance.hasNiqab) {
    const dome = new THREE.Mesh(g.hijabDome, accentMat);
    dome.position.set(0, 0.012, -0.004);
    dome.scale.set(1.01, 1.04, 1.02);
    dome.castShadow = true;
    const drape = new THREE.Mesh(g.hijabDrape, accentMat);
    drape.position.set(0, -0.085, -0.01);
    drape.castShadow = true;
    head.add(dome, drape);
    if (appearance.hasNiqab) {
      const veil = new THREE.Mesh(g.niqab, accentMat);
      veil.position.set(0, -0.042, 0.072);
      head.add(veil);
      niqabVeil = veil;
      mouthSeam.visible = false;
      nose.visible = false;
    }
  } else if (appearance.hasTurban || hw === 'turban') {
    const tRing = new THREE.Mesh(g.turbanRing, accentMat);
    tRing.rotation.x = Math.PI / 2 - 0.08;
    tRing.position.set(0, 0.056, 0);
    tRing.castShadow = true;
    const tTop = new THREE.Mesh(g.turbanTop, accentMat);
    tTop.position.set(0, 0.052, 0);
    tTop.castShadow = true;
    head.add(tRing, tTop);
  } else if (hw === 'taqiyah') {
    const cap = new THREE.Mesh(g.taqiyah, accentMat);
    cap.position.set(0, 0.078, 0);
    cap.castShadow = true;
    head.add(cap);
  } else if (hw === 'cap') {
    const capMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: appearance.pantsColor || '#334155', roughness: 0.78 })
    );
    const crown = new THREE.Mesh(g.capCrown, capMat);
    crown.position.set(0, 0.032, 0);
    crown.castShadow = true;
    const brim = new THREE.Mesh(g.capBrim, capMat);
    brim.position.set(0, 0.052, 0.11);
    brim.rotation.x = 0.08;
    head.add(crown, brim);
  } else {
    const hair = new THREE.Mesh(g.hairCap, hairMat);
    hair.position.set(0, 0.022, -0.008);
    hair.castShadow = true;
    head.add(hair);
    if (appearance.isFemale) {
      const backHair = new THREE.Mesh(g.hairBack, hairMat);
      backHair.position.set(0, -0.02, -0.088);
      head.add(backHair);
    }
  }

  // Facial hair
  const fh = appearance.facialHairStyle ?? (appearance.hasBeard ? 'full_beard' : 'none');
  if (fh !== 'none' && !appearance.isFemale) {
    if (fh === 'full_beard' || fh === 'goatee') {
      const beard = new THREE.Mesh(g.beard, hairMat);
      beard.position.set(0, -0.026, 0.018);
      beard.scale.set(fh === 'goatee' ? 0.56 : 0.96, fh === 'full_beard' ? 1.05 : 0.88, 0.98);
      head.add(beard);
    }
    if (fh === 'mustache' || fh === 'full_beard') {
      const must = new THREE.Mesh(g.mustache, hairMat);
      must.position.set(0, -0.023, 0.097);
      head.add(must);
    }
  }

  // Eyewear
  if (appearance.eyewearStyle && appearance.eyewearStyle !== 'none') {
    const frameMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({
        color: appearance.eyewearColor || '#1e293b',
        roughness: 0.32,
        metalness: 0.55,
      })
    );
    const glL = new THREE.Mesh(g.glassesFrame, frameMat);
    glL.position.set(0.036, 0.02, 0.105);
    const glR = new THREE.Mesh(g.glassesFrame, frameMat);
    glR.position.set(-0.036, 0.02, 0.105);
    const bridge = new THREE.Mesh(g.glassesBridge, frameMat);
    bridge.position.set(0, 0.022, 0.106);
    head.add(glL, glR, bridge);
  }

  // Arms
  const makeArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.145, 0.072, 0);
    chest.add(shoulder);

    const upperArm = new THREE.Group();
    shoulder.add(upperArm);

    const cap = new THREE.Mesh(g.shoulderCap, isLabCoat ? shirtMat : shirtMat);
    upperArm.add(cap);

    const uMat = isShortSleeve ? skinMat : shirtMat;
    const uMesh = new THREE.Mesh(g.upperArm, uMat);
    uMesh.position.y = -0.12;
    uMesh.castShadow = true;
    upperArm.add(uMesh);

    if (isShortSleeve) {
      const sl = new THREE.Mesh(g.sleeveShort, shirtMat);
      sl.position.y = -0.055;
      sl.castShadow = true;
      upperArm.add(sl);
    }

    const lowerArm = new THREE.Group();
    lowerArm.position.set(0, -0.235, 0);
    upperArm.add(lowerArm);

    const lMesh = new THREE.Mesh(g.lowerArm, isLabCoat || isRobe ? shirtMat : skinMat);
    lMesh.position.y = -0.115;
    lMesh.castShadow = true;
    lowerArm.add(lMesh);

    const hand = new THREE.Group();
    hand.position.set(0, -0.235, 0);
    lowerArm.add(hand);

    const hMesh = new THREE.Mesh(g.hand, skinMat);
    hMesh.scale.set(0.85, 1.05, 0.65);
    hMesh.castShadow = true;
    hand.add(hMesh);

    return { shoulder, upperArm, lowerArm, hand };
  };

  const armL = makeArm(1);
  const armR = makeArm(-1);

  // Legs
  const makeLeg = (side: 1 | -1) => {
    const upperLeg = new THREE.Group();
    upperLeg.position.set(side * 0.068, -0.055, 0);
    hips.add(upperLeg);

    const uMesh = new THREE.Mesh(g.upperLeg, pantsMat);
    uMesh.position.y = -0.155;
    uMesh.castShadow = true;
    upperLeg.add(uMesh);

    const lowerLeg = new THREE.Group();
    lowerLeg.position.set(0, -0.305, 0);
    upperLeg.add(lowerLeg);

    const lMesh = new THREE.Mesh(g.lowerLeg, pantsMat);
    lMesh.position.y = -0.15;
    lMesh.castShadow = true;
    lowerLeg.add(lMesh);

    const foot = new THREE.Group();
    foot.position.set(0, -0.295, 0.015);
    lowerLeg.add(foot);

    const sMesh = new THREE.Mesh(g.shoe, shoeMat);
    sMesh.position.set(0, -0.01, 0.025);
    sMesh.castShadow = true;
    foot.add(sMesh);

    return { upperLeg, lowerLeg, foot };
  };

  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  // Drink cup prop (right hand) with draining inner water cylinder
  const cupMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 })
  );
  const cupWaterMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.22,
      roughness: 0.16,
      transparent: true,
      opacity: 0.86,
    })
  );
  const handCup = new THREE.Group();
  const cupMesh = new THREE.Mesh(g.cupBody, cupMat);
  cupMesh.position.set(0, -0.02, 0.045);
  const cWaterGeo = new THREE.CylinderGeometry(0.028, 0.02, 0.056, 10);
  cWaterGeo.translate(0, 0.028, 0);
  const handCupWater = new THREE.Mesh(cWaterGeo, cupWaterMat);
  handCupWater.position.set(0, -0.048, 0.045);
  handCup.add(cupMesh, handCupWater);
  handCup.visible = false;
  armR.hand.add(handCup);

  // File folder prop (right hand)
  const fileMat = trackMat(
    mats,
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.58 })
  );
  const handFile = new THREE.Group();
  const fileMesh = new THREE.Mesh(g.fileFolder, fileMat);
  fileMesh.position.set(0.02, -0.05, 0.08);
  fileMesh.rotation.y = Math.PI * 0.15;
  handFile.add(fileMesh);
  handFile.visible = false;
  armR.hand.add(handFile);

  // Orthosis (clinical brace)
  let orthosisMesh: THREE.Object3D | undefined;
  const orthoType = appearance.orthosisType ?? 'none';
  if (orthoType !== 'none') {
    const braceMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.62 })
    );
    if (orthoType === 'cervical_collar') {
      const m = new THREE.Mesh(g.orthCollar, braceMat);
      m.rotation.x = Math.PI / 2;
      m.position.y = 0.05;
      neck.add(m);
      orthosisMesh = m;
    } else if (orthoType === 'knee_brace') {
      const m = new THREE.Mesh(g.orthWrap, braceMat);
      m.position.y = -0.3;
      legR.upperLeg.add(m);
      orthosisMesh = m;
    } else if (orthoType === 'ankle_brace') {
      const m = new THREE.Mesh(g.orthWrap, braceMat);
      m.scale.set(0.78, 0.9, 0.78);
      m.position.y = -0.24;
      legR.lowerLeg.add(m);
      orthosisMesh = m;
    } else if (orthoType === 'shoulder_kinesio') {
      const kinesioMat = trackMat(
        mats,
        new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.78 })
      );
      const m = new THREE.Mesh(g.orthSling, kinesioMat);
      m.scale.set(0.85, 0.65, 0.6);
      m.position.set(-0.14, 0.06, 0.01);
      chest.add(m);
      orthosisMesh = m;
    } else {
      const m = new THREE.Mesh(g.orthWrap, braceMat);
      m.scale.set(0.7, 0.85, 0.7);
      m.position.y = -0.18;
      armR.lowerArm.add(m);
      orthosisMesh = m;
    }
  }

  // Mobility aid (cane or crutches)
  let mobilityAidGroup: THREE.Object3D | undefined;
  if (appearance.mobilityAid === 'cane') {
    const grp = new THREE.Group();
    const shaftMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.55 })
    );
    const shaft = new THREE.Mesh(g.caneShaft, shaftMat);
    shaft.position.set(-0.22, 0.33, 0.1);
    const handle = new THREE.Mesh(g.caneHandle, shaftMat);
    handle.position.set(-0.22, 0.66, 0.12);
    grp.add(shaft, handle);
    bodyPivot.add(grp);
    mobilityAidGroup = grp;
  } else if (appearance.mobilityAid === 'crutches') {
    const grp = new THREE.Group();
    const metalMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.34, metalness: 0.7 })
    );
    const padMat = trackMat(
      mats,
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75 })
    );
    for (const s of [-1, 1] as const) {
      const tube = new THREE.Mesh(g.crutchTube, metalMat);
      tube.position.set(s * 0.22, 0.45, 0.04);
      const pad = new THREE.Mesh(g.crutchPad, padMat);
      pad.position.set(s * 0.22, 0.9, 0.04);
      grp.add(tube, pad);
    }
    bodyPivot.add(grp);
    mobilityAidGroup = grp;
  }

  const bones: Record<string, SkinnedBoneRef> = {
    Hips: makeBoneRef(hips),
    Spine: makeBoneRef(spine),
    Chest: makeBoneRef(chest),
    Neck: makeBoneRef(neck),
    Head: makeBoneRef(head),
    ShoulderL: makeBoneRef(armL.shoulder),
    UpperArmL: makeBoneRef(armL.upperArm),
    LowerArmL: makeBoneRef(armL.lowerArm),
    HandL: makeBoneRef(armL.hand),
    ShoulderR: makeBoneRef(armR.shoulder),
    UpperArmR: makeBoneRef(armR.upperArm),
    LowerArmR: makeBoneRef(armR.lowerArm),
    HandR: makeBoneRef(armR.hand),
    UpperLegL: makeBoneRef(legL.upperLeg),
    LowerLegL: makeBoneRef(legL.lowerLeg),
    FootL: makeBoneRef(legL.foot),
    UpperLegR: makeBoneRef(legR.upperLeg),
    LowerLegR: makeBoneRef(legR.lowerLeg),
    FootR: makeBoneRef(legR.foot),
  };

  if (robeLowerMesh) {
    bodyPivot.userData.robeLower = robeLowerMesh;
  }

  return {
    root,
    bodyPivot,
    selectRing,
    hitMesh,
    handCup,
    handCupWater,
    handFile,
    orthosisMesh,
    mobilityAidGroup,
    blinkLids: [lidL, lidR],
    brows: [browL, browR],
    mouthSeam,
    niqabVeil,
    isSkinnedGlb: false,
    hipHeight: hipHeight * hScale,
    heightScale: hScale,
    bones,
  };
}

export function animateHumanoid3D(
  rig: HumanoidRig,
  opts: {
    pose: CharacterPose;
    walkPhase: number;
    isMoving: boolean;
    walkBlend?: number;
    sitBlend?: number;
    lieBlend?: number;
    doorPush?: number;
    vehicleDuck?: number;
    seatHeight?: number;
    lyingHeight?: number;
    bedBodyZOffset?: number;
    bedHeadLimitX?: number;
    bedFootLimitX?: number;
    bedPillowX?: number;
    bedRollDelta?: number;
    tiltPitch?: number;
    bodyRoll?: number;
    proneBlend?: number;
    rightSideBlend?: number;
    leftSideBlend?: number;
    facingRad: number;
    timeSec: number;
    isSelected: boolean;
    inTreatment?: boolean;
    activeGait?: boolean;
    gaitSpeed?: number;
    activeBike?: boolean;
    bikeRpm?: number;
    activeParallelBars?: boolean;
    activeWallBars?: boolean;
    activePulley?: boolean;
    activeBalance?: boolean;
    isDrinking?: boolean;
    drinkStage?: 'none' | 'filling' | 'sipping' | 'returning';
    drinkElapsedMs?: number;
    holdingFile?: boolean;
    pickingFile?: boolean;
    pickElapsedMs?: number;
    placingFile?: boolean;
    placeElapsedMs?: number;
    actorSeed?: number;
    seatedActivity?: 'idle' | 'typing' | 'writing' | 'glance' | 'rest';
    stairClimb?: number;
    turnLean?: number;
    lookTargetWorld?: { x: number; y: number; z: number } | null;
    attentionTargetWorld?: { x: number; y: number; z: number } | null;
    attentionActive?: boolean;
    clinicalPainRegion?: 'neck' | 'shoulder' | 'back' | 'knee' | 'ankle' | 'wrist' | 'general';
    isSpeaking?: boolean;
    isFppSession?: boolean;
    vasPain?: number;
    hasRelief?: boolean;
    handshakeBlend?: number;
    handshakeOsc?: number;
    handshakeSmile?: number;
    stimLevel?: number;
    stimPulse?: number;
    stimSpike?: number;
    stimKind?: 'electrical' | 'percussion' | 'thermal' | 'cold' | 'stretch';
    age?: number;
    hasMobilityAid?: boolean;
    gaitProfile?: 'normal' | 'elderly' | 'stroke' | 'parkinson' | 'limp';
    stimRegion?:
      | 'upper_l'
      | 'upper_r'
      | 'neck'
      | 'torso'
      | 'thigh_l'
      | 'thigh_r'
      | 'shin_l'
      | 'shin_r'
      | 'general';
  }
) {
  const {
    pose,
    walkPhase,
    isMoving,
    walkBlend,
    sitBlend,
    lieBlend,
    doorPush = 0,
    seatHeight = 0.375,
    lyingHeight = 0.51,
    bedBodyZOffset,
    bedHeadLimitX,
    bedFootLimitX,
    bedPillowX,
    tiltPitch = -Math.PI / 2,
    bodyRoll = 0,
    proneBlend = 0,
    rightSideBlend = 0,
    leftSideBlend = 0,
    facingRad,
    timeSec: t,
    isSelected,
    activeGait = false,
    activeBike = false,
    bikeRpm = 0,
    activeParallelBars = false,
    activeWallBars = false,
    activePulley = false,
    activeBalance = false,
    isDrinking = false,
    drinkStage = 'none',
    drinkElapsedMs = 0,
    holdingFile = false,
    pickingFile = false,
    pickElapsedMs = 0,
    placingFile = false,
    placeElapsedMs = 0,
    actorSeed = 0,
    seatedActivity = 'idle',
    turnLean = 0,
    lookTargetWorld,
    attentionTargetWorld,
    attentionActive = false,
    isSpeaking = false,
    isFppSession = false,
    vasPain = 0,
    hasRelief = false,
    handshakeBlend = 0,
    handshakeOsc = 0,
    handshakeSmile = 0,
    stimLevel = 0,
    stimPulse = 0,
    stimSpike = 0,
  } = opts;

  if (rig.isSkinnedGlb && rig.g3dState) {
    animateGrab3dHumanoid(rig, opts);
    return;
  }

  const hScale = rig.heightScale ?? 1;
  const bones = rig.bones;
  if (!bones) return;

  const wb = walkBlend ?? (isMoving ? 1 : 0);
  const sit = sitBlend ?? (pose === 'seated' ? 1 : 0);
  const lie = lieBlend ?? (pose === 'lying' ? 1 : 0);
  const phaseOff = (actorSeed % 97) * 0.13;
  const breath = Math.sin(t * 2.1 + phaseOff);

  // Smooth stimulation state for subtle tactile feedback
  if (!rig.stimState) {
    rig.stimState = { lastTimeSec: t, level: 0, spike: 0, pulse: 0, squirmPhase: phaseOff, sideDir: 1 };
  }
  const st = rig.stimState;
  const sdt = Math.min(0.08, Math.max(0.001, t - st.lastTimeSec));
  st.lastTimeSec = t;
  st.level = THREE.MathUtils.damp(st.level, stimLevel, 8, sdt);
  st.spike = Math.max(stimSpike, st.spike * Math.exp(-sdt * 7));
  st.pulse = stimPulse;
  const stimAmp = st.level * 0.6 + st.spike * 0.4;

  // Selection ring pulse
  rig.selectRing.visible = isSelected;
  if (isSelected) {
    const s = 1 + Math.sin(t * 5.2) * 0.06;
    rig.selectRing.scale.set(s, s, 1);
  }

  // Blinking eyelids
  if (rig.blinkLids) {
    const blinkCycle = (t * 0.42 + phaseOff * 1.7) % 1;
    const isBlink = blinkCycle > 0.94 && blinkCycle < 0.99;
    const dy = isBlink ? 0.021 : 0.031;
    rig.blinkLids[0].position.y = dy;
    rig.blinkLids[1].position.y = dy;
  }

  // Brows & mouth
  const discomfort = Math.min(1, vasPain / 10) * (hasRelief ? 0.35 : 1) + stimAmp * 0.4;
  if (rig.brows) {
    const browY = 0.046 + handshakeSmile * 0.003 - discomfort * 0.004;
    rig.brows[0].position.y = browY;
    rig.brows[1].position.y = browY;
  }
  if (rig.mouthSeam) {
    const talk = isSpeaking ? Math.abs(Math.sin(t * 14 + phaseOff)) * 0.004 : 0;
    rig.mouthSeam.position.y = -0.038 - talk;
    rig.mouthSeam.scale.set(1 + handshakeSmile * 0.14 - discomfort * 0.08, 1 + talk * 45, 1);
  }
  if (rig.niqabVeil) {
    const v = isSpeaking ? Math.abs(Math.sin(t * 10 + phaseOff)) * 0.03 : 0;
    rig.niqabVeil.rotation.x = -v;
  }

  // Props visibility
  const activeDrink = isDrinking && sit < 0.25 && lie < 0.05;
  if (rig.handCup) {
    const showCup = activeDrink && drinkStage !== 'none' && (drinkStage !== 'filling' || drinkElapsedMs >= 1200);
    rig.handCup.visible = showCup;
    if (rig.handCupWater && showCup) {
      const wScale =
        drinkStage === 'filling'
          ? 1
          : drinkStage === 'sipping'
            ? THREE.MathUtils.lerp(0.96, 0.14, THREE.MathUtils.clamp((drinkElapsedMs - 1450) / 2000, 0, 1))
            : 0.12;
      rig.handCupWater.scale.y = Math.max(0.06, wScale);
    }
  }
  if (rig.handFile) {
    const pickShow = pickingFile && pickElapsedMs >= 500;
    const placeShow = placingFile && placeElapsedMs < 520 && holdingFile;
    rig.handFile.visible = !activeDrink && sit < 0.25 && lie < 0.05 && (pickShow || placeShow || (holdingFile && !pickingFile && !placingFile));
  }
  if (rig.orthosisMesh) rig.orthosisMesh.visible = !isFppSession;
  if (rig.mobilityAidGroup) {
    rig.mobilityAidGroup.visible = !isFppSession && lie < 0.12 && sit < 0.3 && !activeDrink && !holdingFile;
  }

  // Reset root heading
  rig.root.rotation.y = facingRad;

  const hips = bones.Hips.bone;
  const spine = bones.Spine.bone;
  const chest = bones.Chest.bone;
  const neck = bones.Neck.bone;
  const head = bones.Head.bone;
  const uArmL = bones.UpperArmL.bone;
  const lArmL = bones.LowerArmL.bone;
  const uArmR = bones.UpperArmR.bone;
  const lArmR = bones.LowerArmR.bone;
  const uLegL = bones.UpperLegL.bone;
  const lLegL = bones.LowerLegL.bone;
  const uLegR = bones.UpperLegR.bone;
  const lLegR = bones.LowerLegR.bone;
  const robeLower = rig.bodyPivot.userData.robeLower as THREE.Mesh | undefined;

  if (lie > 0.45) {
    // Lying pose on treatment bed / mat / tilt table with exact crown-clamped head placement & bent knees
    const effCrown = 1.48 * hScale;
    const effHeadLim = bedHeadLimitX ?? -0.838;
    const effFootLim = bedFootLimitX ?? 0.838;
    const effPillow = bedPillowX ?? -0.66;
    const targetCrownX = Math.max(effHeadLim + 0.05, Math.min(effPillow - 0.08, effFootLim - 1.2));
    const lieZ = bedBodyZOffset ?? effCrown + targetCrownX;
    const sideAmt = Math.min(1, rightSideBlend + leftSideBlend);
    const excess = Math.max(0, effCrown - Math.max(1.16, effFootLim - targetCrownX - 0.03));
    const fbHip = Math.min(0.65, Math.max(0.14, Math.sqrt(excess / 0.55)));
    const supWt = (1 - sideAmt) * (1 - proneBlend);
    const fbIsFloorMat = lyingHeight < 0.28 && bedBodyZOffset === undefined;
    rig.bodyPivot.position.set(0, lyingHeight - (fbIsFloorMat ? 0.045 : 0.008) + sideAmt * 0.04 + proneBlend * 0.02, lieZ);
    rig.bodyPivot.rotation.set(tiltPitch + (fbIsFloorMat || bedBodyZOffset !== undefined ? 0 : 0.06), bodyRoll, 0);
    hips.position.set(0, 0.67, 0);
    hips.rotation.set(0, 0, 0);
    spine.rotation.set(breath * 0.015, 0, 0);
    chest.rotation.set(breath * 0.02 + stimAmp * 0.04, 0, Math.sin(t * 24) * st.spike * 0.025);
    neck.rotation.set(0.08, 0, 0);
    head.rotation.set(
      0.06,
      proneBlend > 0.4 ? (bodyRoll >= 0 ? 0.85 : -0.85) * proneBlend : Math.sin(t * 0.32 + phaseOff) * 0.14,
      0
    );
    uArmL.rotation.set(-0.18 * supWt - 0.6 * proneBlend - 0.45 * sideAmt, 0, 0.12 + 0.55 * proneBlend);
    lArmL.rotation.set(-0.42 * supWt - 1.05 * proneBlend - 0.85 * sideAmt, 0, 0);
    uArmR.rotation.set(-0.18 * supWt - 0.6 * proneBlend - 0.45 * sideAmt, 0, -0.12 - 0.55 * proneBlend);
    lArmR.rotation.set(-0.42 * supWt - 1.05 * proneBlend - 0.85 * sideAmt, 0, 0);
    const lHip = sideAmt > 0.25 ? (rightSideBlend > leftSideBlend ? 0.68 : 0.38) : fbHip * supWt;
    const rHip = sideAmt > 0.25 ? (rightSideBlend > leftSideBlend ? 0.38 : 0.68) : fbHip * supWt;
    uLegL.rotation.set(-lHip + stimAmp * 0.03, 0, -0.05);
    lLegL.rotation.set(sideAmt > 0.25 ? lHip * 1.45 : proneBlend > 0.4 ? 0.22 : lHip * 1.8, 0, 0);
    uLegR.rotation.set(-rHip - stimAmp * 0.03, 0, 0.05);
    lLegR.rotation.set(sideAmt > 0.25 ? rHip * 1.45 : proneBlend > 0.4 ? 0.22 : rHip * 1.8, 0, 0);
    if (robeLower) robeLower.rotation.x = -(lHip + rHip) * 0.42;
    return;
  }

  // Upright or seated body pivot
  const vehDuckFallback = Math.max(0, Math.min(1, opts.vehicleDuck ?? 0));
  rig.bodyPivot.rotation.set(vehDuckFallback * 0.34, 0, -turnLean * 0.45);
  const standBob = wb > 0.05 && sit < 0.2 ? Math.abs(Math.sin(walkPhase)) * 0.028 * wb : 0;
  const seatDrop = Math.max(-0.035, (seatHeight - 0.425) * sit);
  rig.bodyPivot.position.set(0, standBob + seatDrop - vehDuckFallback * 0.12 * hScale, 0);

  if (sit > 0.45) {
    // Seated posture (waiting bench, reception desk, wheelchair, exercise bike)
    hips.position.set(0, 0.46, 0);
    hips.rotation.set(0, 0, 0);
    const leanFwd = seatedActivity === 'typing' || seatedActivity === 'writing' ? 0.1 : activeBike ? 0.16 : 0.02;
    spine.rotation.set(leanFwd + breath * 0.012, 0, 0);
    chest.rotation.set(breath * 0.015, Math.sin(t * 0.55 + phaseOff) * 0.03, 0);

    if (activeBike) {
      const ped = t * Math.max(2.5, bikeRpm * 0.14);
      uLegL.rotation.set(-1.35 + Math.sin(ped) * 0.42, 0, 0.04);
      lLegL.rotation.set(1.25 - Math.sin(ped) * 0.45, 0, 0);
      uLegR.rotation.set(-1.35 - Math.sin(ped) * 0.42, 0, -0.04);
      lLegR.rotation.set(1.25 + Math.sin(ped) * 0.45, 0, 0);
      uArmL.rotation.set(-0.68, 0, 0.12);
      lArmL.rotation.set(-0.4, 0, 0);
      uArmR.rotation.set(-0.68, 0, -0.12);
      lArmR.rotation.set(-0.4, 0, 0);
    } else {
      uLegL.rotation.set(-1.46, 0, -0.06);
      lLegL.rotation.set(1.42, 0, 0);
      uLegR.rotation.set(-1.46, 0, 0.06);
      lLegR.rotation.set(1.42, 0, 0);
      if (seatedActivity === 'typing' || seatedActivity === 'writing') {
        const w = Math.sin(t * 9 + phaseOff) * 0.05;
        uArmL.rotation.set(-0.55, 0, 0.12);
        lArmL.rotation.set(-0.92 + w, 0, 0);
        uArmR.rotation.set(-0.58, 0, -0.12);
        lArmR.rotation.set(-0.95 - w, 0, 0);
      } else {
        uArmL.rotation.set(-0.34, 0, 0.12);
        lArmL.rotation.set(-0.85, 0, 0);
        uArmR.rotation.set(-0.34, 0, -0.12);
        lArmR.rotation.set(-0.85, 0, 0);
      }
    }
    if (robeLower) robeLower.rotation.x = -1.1;
  } else {
    // Standing / walking / gym activities
    hips.position.set(0, 0.67, 0);
    hips.rotation.set(0, 0, 0);
    const swing =
      activeGait || activeParallelBars
        ? Math.sin(walkPhase) * 0.42
        : wb > 0.02
          ? Math.sin(walkPhase) * 0.56 * wb
          : 0;
    const kneeL = Math.max(0, -Math.sin(walkPhase + 0.4)) * 0.62 * (activeGait ? 0.8 : wb);
    const kneeR = Math.max(0, Math.sin(walkPhase + 0.4)) * 0.62 * (activeGait ? 0.8 : wb);

    const swayZ = activeBalance ? Math.sin(t * 2.6 + phaseOff) * 0.08 : 0;
    spine.rotation.set(wb * 0.04 + doorPush * 0.14, -swing * 0.12, swayZ);
    chest.rotation.set(breath * 0.015, swing * 0.14, 0);

    uLegL.rotation.set(-swing, 0, 0.02);
    lLegL.rotation.set(kneeL, 0, 0);
    uLegR.rotation.set(swing, 0, -0.02);
    lLegR.rotation.set(kneeR, 0, 0);

    if (activeParallelBars) {
      uArmL.rotation.set(-0.3, 0, 0.34);
      lArmL.rotation.set(-0.55, 0, 0);
      uArmR.rotation.set(-0.3, 0, -0.34);
      lArmR.rotation.set(-0.55, 0, 0);
    } else if (activeWallBars) {
      const reach = Math.sin(t * 2.0 + phaseOff) * 0.16;
      uArmL.rotation.set(-1.35 + reach, 0, 0.14);
      lArmL.rotation.set(-0.4, 0, 0);
      uArmR.rotation.set(-1.35 - reach, 0, -0.14);
      lArmR.rotation.set(-0.4, 0, 0);
    } else if (activePulley) {
      const pull = Math.sin(t * 2.4 + phaseOff) * 0.45;
      uArmL.rotation.set(-1.2 + pull, 0, 0.16);
      lArmL.rotation.set(-0.5, 0, 0);
      uArmR.rotation.set(-1.2 - pull, 0, -0.16);
      lArmR.rotation.set(-0.5, 0, 0);
    } else {
      uArmL.rotation.set(swing * 0.72, 0, 0.08 + swayZ * 1.6);
      lArmL.rotation.set(-Math.max(0.08, -swing * 0.45) - doorPush * 0.4, 0, 0);

      if (activeDrink) {
        const sipLift =
          drinkStage === 'sipping'
            ? 1
            : drinkStage === 'filling'
              ? smoothstep01(drinkElapsedMs / 900) * 0.45
              : 0.3;
        uArmR.rotation.set(-0.45 - sipLift * 0.7, 0, -0.14);
        lArmR.rotation.set(-0.55 - sipLift * 0.9, 0, 0);
      } else if (handshakeBlend > 0.02) {
        uArmR.rotation.set(-0.82 * handshakeBlend + handshakeOsc * 0.12, 0, -0.12);
        lArmR.rotation.set(-0.42 * handshakeBlend, 0, 0);
      } else if (holdingFile || pickingFile || placingFile) {
        uArmR.rotation.set(-0.52, 0, -0.12);
        lArmR.rotation.set(-0.92, 0, 0);
      } else {
        uArmR.rotation.set(-swing * 0.72, 0, -0.08 - swayZ * 1.6);
        lArmR.rotation.set(-Math.max(0.08, swing * 0.45) - doorPush * 0.4, 0, 0);
      }
    }

    if (robeLower) robeLower.rotation.x = 0;
  }

  // Head subtle idle / gaze toward target
  let headYaw = Math.sin(t * 0.42 + phaseOff) * 0.09;
  let headPitch = Math.sin(t * 0.27 + phaseOff) * 0.035;
  const gTarget = attentionActive && attentionTargetWorld ? attentionTargetWorld : lookTargetWorld;
  if (gTarget) {
    rig.root.getWorldPosition(_tmpVec);
    _lookTarget.set(gTarget.x - _tmpVec.x, gTarget.y - (_tmpVec.y + 1.18 * hScale), gTarget.z - _tmpVec.z);
    if (_lookTarget.lengthSq() > 0.04) {
      const targetWorldYaw = Math.atan2(_lookTarget.x, _lookTarget.z);
      chest.getWorldQuaternion(_parentWorldQ);
      _baseAxis.set(0, 0, 1).applyQuaternion(_parentWorldQ);
      const bodyYaw = Math.atan2(_baseAxis.x, _baseAxis.z);
      headYaw = THREE.MathUtils.clamp(wrapAngle(targetWorldYaw - bodyYaw), -0.78, 0.78);
      const horiz = Math.hypot(_lookTarget.x, _lookTarget.z);
      headPitch = THREE.MathUtils.clamp(-Math.atan2(_lookTarget.y, Math.max(0.15, horiz)), -0.35, 0.35);
    }
  }
  neck.rotation.set(headPitch * 0.3, headYaw * 0.35, 0);
  head.rotation.set(headPitch * 0.7, headYaw * 0.65, 0);
}

export function disposeHumanoid3D(rig: HumanoidRig) {
  if (rig.g3dState) {
    rig.g3dState.mixer.stopAllAction();
    rig.g3dState.mixer.uncacheRoot(rig.g3dState.mixer.getRoot());
  }
  const mats = rig.root.userData.ownedMats as THREE.Material[] | undefined;
  if (mats) {
    for (let i = 0; i < mats.length; i++) {
      mats[i].dispose();
    }
  }
}
