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

interface RocketboxState {
  avatarKey: string;
  genderKey: 'male' | 'female';
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  activeClipName: string;
  lastTimeSec: number;
  morphMeshes: Array<{
    mesh: THREE.SkinnedMesh;
    dict: Record<string, number>;
    influences: number[];
  }>;
  phaseOffset: number;
  isChild: boolean;
  pelvisY: number;
  gentleScale: number;
  baseRoll: number;
  idleModeTimer: number;
  idleModeName: string;
  mixerAccumDt: number;
  morphSkipTick: number;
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
  rbState?: RocketboxState;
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

interface SkinTonePreset {
  darken: number;
  gamma: number;
  warm: [number, number, number];
}

// Lighter, natural warm skin-tone spectrum closer to original character textures (natural -> light wheat -> soft Sudanese brown)
const RB_SKIN_PRESETS: SkinTonePreset[] = [
  { darken: 1.0, gamma: 1.0, warm: [1.02, 0.99, 0.96] },   // natural original warm tone
  { darken: 0.96, gamma: 1.05, warm: [1.03, 0.98, 0.94] }, // light warm wheat
  { darken: 0.91, gamma: 1.12, warm: [1.04, 0.97, 0.92] }, // golden caramel brown
  { darken: 0.86, gamma: 1.2, warm: [1.05, 0.96, 0.89] },  // soft Sudanese brown
  { darken: 0.8, gamma: 1.28, warm: [1.05, 0.95, 0.87] },  // medium warm brown
  { darken: 0.74, gamma: 1.36, warm: [1.04, 0.94, 0.85] }, // warm chestnut brown
];

// Modest, dignified wardrobe palettes
const JALABIYA_PALETTE = [
  '#f8f7f2', // crisp white
  '#f0eadb', // warm cream
  '#e7e3d6', // soft ivory sand
  '#dce7f2', // pale sky
  '#dde8e0', // soft sage
  '#e2e6ec', // light dove grey
  '#efe4d1', // warm wheat
  '#e8e2ee', // pale mist
];

const ABAYA_PALETTE = [
  '#0d0f14', // classic jet black crepe
  '#14171f', // soft obsidian black
  '#1a1d28', // deep midnight charcoal
  '#171419', // warm espresso black
  '#121922', // deep navy-black silk
  '#1e161d', // rich plum-black abaya
];

const SUDANESE_TOUB_PALETTE = [
  '#f4efe4', // classic ivory/white Sudanese toub
  '#7a1e34', // rich maroon toub
  '#0e645c', // Nile emerald-teal toub
  '#1e3f73', // royal indigo toub
  '#b5751f', // warm saffron gold toub
  '#63275a', // dignified plum toub
  '#9e3e29', // henna terracotta toub
];

const CASUAL_CLOTH_PALETTE = [
  '#2c4f7c', // denim blue
  '#3e5c4a', // muted olive
  '#6f2e3a', // burgundy
  '#2a5c66', // deep teal
  '#8c6a4a', // warm camel
  '#454b57', // charcoal slate
  '#5d476b', // dusky plum
  '#8f523b', // terracotta
  '#69634c', // khaki moss
  '#335b8a', // steel blue
  '#7d6238', // ochre brown
  '#394e61', // slate indigo
];

function pickSkinPresetForAppearance(appearance: HumanoidAppearance, seed: number): SkinTonePreset {
  const h = seedHash(seed + 17);
  if (appearance.skinTone) {
    const c = new THREE.Color(appearance.skinTone);
    const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    if (lum < 0.14) return RB_SKIN_PRESETS[5];
    if (lum < 0.24) return RB_SKIN_PRESETS[4];
    if (lum < 0.36) return RB_SKIN_PRESETS[3];
    if (lum < 0.5) return RB_SKIN_PRESETS[2];
    if (lum < 0.62) return RB_SKIN_PRESETS[1];
    return RB_SKIN_PRESETS[0];
  }
  // Favor lighter natural original tones to soft Sudanese brown
  const weighted = [0, 0, 1, 1, 2, 2, 3, 4];
  return RB_SKIN_PRESETS[weighted[h % weighted.length]];
}

type GarmentMode =
  | 'default'
  | 'black_abaya'
  | 'abaya_open'
  | 'scrubs'
  | 'lab_coat'
  | 'shirt_pants'
  | 'sudanese_toub';

const GARMENT_MODE_ID: Record<GarmentMode, number> = {
  default: 0,
  black_abaya: 1,
  abaya_open: 2,
  scrubs: 3,
  lab_coat: 4,
  shirt_pants: 5,
  sudanese_toub: 0,
};

function pickOutfitTintForAvatar(
  avatarKey: string,
  appearance: HumanoidAppearance,
  seed: number
): {
  color: THREE.Color;
  secondaryColor: THREE.Color;
  trimColor: THREE.Color;
  strength: number;
  isWhiteGarment: boolean;
  clothMode: GarmentMode;
  patternType: number;
} {
  const h = seedHash(seed + 53);
  const outfit = resolveOutfitStyle(appearance);
  const trimPalette = [
    '#334155', // tonal slate satin piping
    '#9a8466', // muted bronze embroidery
    '#64748b', // pearl silver trim
    '#1f5c63', // deep Nile teal piping
    '#6e364c', // dignified plum-rose trim
  ];

  // 1) Receptionist wears a refined, modest everyday abaya (NEVER doctor coat/scrubs!)
  if (appearance.isStaff && appearance.role === 'receptionist') {
    return {
      color: new THREE.Color('#181c26'),
      secondaryColor: new THREE.Color('#0f131a'),
      trimColor: new THREE.Color('#9e8660'),
      strength: 0.96,
      isWhiteGarment: false,
      clothMode: 'black_abaya',
      patternType: 2,
    };
  }

  // 2) Player Medical Scrubs — ALWAYS crisp medical blue by default (never white!)
  if (appearance.isPlayer && appearance.medicalWear === 'scrubs') {
    const scrubHex =
      appearance.scrubColorOverride && /^#[0-9a-fA-F]{6}$/.test(appearance.scrubColorOverride)
        ? appearance.scrubColorOverride
        : '#0284c7';
    const topCol = new THREE.Color(scrubHex);
    const pantsCol = topCol.clone().multiplyScalar(0.56);
    if (pantsCol.r > 0.35 && pantsCol.g > 0.35 && pantsCol.b > 0.35) {
      pantsCol.set('#0f3b68');
    }
    return {
      color: topCol,
      secondaryColor: pantsCol,
      trimColor: new THREE.Color('#0c4a6e'),
      strength: 0.96,
      isWhiteGarment: false,
      clothMode: 'scrubs',
      patternType: 0,
    };
  }

  // 3) Player / Staff Doctor Lab Coat — clean crisp white coat over contrasting DARK trousers!
  if ((appearance.isPlayer || appearance.isStaff) && appearance.medicalWear === 'lab_coat') {
    const innerHex =
      appearance.isPlayer &&
      appearance.scrubColorOverride &&
      /^#[0-9a-fA-F]{6}$/.test(appearance.scrubColorOverride)
        ? appearance.scrubColorOverride
        : '#0284c7';
    return {
      color: new THREE.Color('#f1f5f9'),
      secondaryColor: new THREE.Color('#1e293b'), // rich dark slate-navy pants clearly visible on clinic tiles!
      trimColor: new THREE.Color(innerHex),
      strength: 0.95,
      isWhiteGarment: true,
      clothMode: 'lab_coat',
      patternType: 0,
    };
  }

  // 4) Player Open Light Abaya layered over real shirt & dark tailored trousers
  if (appearance.isFemale && appearance.isPlayer && outfit === 'abaya_open') {
    const outerHex = appearance.shirtColor || '#c9b8a0';
    return {
      color: new THREE.Color(outerHex),
      secondaryColor: new THREE.Color('#1e293b'), // tailored navy-slate inner pants
      trimColor: new THREE.Color('#f8fafc'), // crisp ivory inner blouse/shirt
      strength: 0.96,
      isWhiteGarment: false,
      clothMode: 'abaya_open',
      patternType: 1,
    };
  }

  // 5) Player Shirt & Trousers — crisp collared shirt + dark leather belt + dark tailored trousers
  if (appearance.isPlayer && appearance.medicalWear === 'none' && outfit === 'casual') {
    const shirtHex =
      appearance.shirtColor && appearance.shirtColor !== '#f2f4f7'
        ? appearance.shirtColor
        : '#dbeafe';
    return {
      color: new THREE.Color(shirtHex),
      secondaryColor: new THREE.Color(appearance.pantsColor || '#1e293b'),
      trimColor: new THREE.Color('#3b2618'), // leather belt
      strength: 0.96,
      isWhiteGarment: false,
      clothMode: 'shirt_pants',
      patternType: 0,
    };
  }

  // 6) Classic Black Abaya for female patients & player closed abaya / niqab outfits
  if (
    appearance.isFemale &&
    !appearance.isStaff &&
    (outfit === 'abaya' || avatarKey === 'rb_female_abaya' || avatarKey === 'rb_female_niqab' || appearance.hasNiqab) &&
    outfit !== 'sudanese_thobe' &&
    outfit !== 'abaya_open'
  ) {
    const hex = appearance.isPlayer ? '#11141c' : ABAYA_PALETTE[h % ABAYA_PALETTE.length];
    const patIdx = appearance.isPlayer ? 2 : h % 5;
    return {
      color: new THREE.Color(hex),
      secondaryColor: new THREE.Color('#0b0d12'),
      trimColor: new THREE.Color(trimPalette[(h >> 2) % trimPalette.length]),
      strength: 0.96,
      isWhiteGarment: false,
      clothMode: 'black_abaya',
      patternType: patIdx,
    };
  }

  // 7) Authentic Sudanese Toub for older women
  if (
    appearance.isFemale &&
    !appearance.isStaff &&
    !appearance.isPlayer &&
    (outfit === 'sudanese_thobe' || avatarKey === 'rb_female_elder')
  ) {
    const hex =
      appearance.shirtColor && outfit === 'sudanese_thobe'
        ? appearance.shirtColor
        : SUDANESE_TOUB_PALETTE[h % SUDANESE_TOUB_PALETTE.length];
    return {
      color: new THREE.Color(hex),
      secondaryColor: new THREE.Color('#1e293b'),
      trimColor: new THREE.Color('#e6c88a'),
      strength: 0.88,
      isWhiteGarment: hex.toLowerCase() === '#f4efe4' || hex.toLowerCase() === '#f6f2e7',
      clothMode: 'sudanese_toub',
      patternType: h % 3,
    };
  }

  if (avatarKey === 'rb_male_jalabiya') {
    const hex = JALABIYA_PALETTE[h % JALABIYA_PALETTE.length];
    return {
      color: new THREE.Color(hex),
      secondaryColor: new THREE.Color(hex),
      trimColor: new THREE.Color('#d6d0c4'),
      strength: 0.56,
      isWhiteGarment: true,
      clothMode: 'default',
      patternType: 0,
    };
  }

  // Casual shirt & trousers patient diversity
  let pickedHex = CASUAL_CLOTH_PALETTE[h % CASUAL_CLOTH_PALETTE.length];
  if (appearance.shirtColor && h % 2 === 0) {
    const c = new THREE.Color(appearance.shirtColor);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    if (hsl.l > 0.14 && hsl.l < 0.78 && hsl.s < 0.82) {
      pickedHex = appearance.shirtColor;
    }
  }
  return {
    color: new THREE.Color(pickedHex),
    secondaryColor: new THREE.Color(appearance.pantsColor || '#1e293b'),
    trimColor: new THREE.Color('#3b2618'),
    strength: 0.76,
    isWhiteGarment: false,
    clothMode: outfit === 'casual' && !appearance.isStaff ? 'shirt_pants' : 'default',
    patternType: h % 3,
  };
}

/**
 * Patches cloned Rocketbox StandardMaterials with a fast dual-pass fragment shader:
 * - Skin pixels (warm chromatic R > G > B): natural warm melanin shift preserving pores & highlights.
 * - Real bind-pose normalized coordinates (`vRbNormPos`) let garments drape 100% locked to the body
 *   with ZERO clipping across walk/sit/lie animations:
 *   * `black_abaya`: varied abaya fabric shades + preserved fold shading + Fresnel crepe sheen + 5 woven/embroidered patterns
 *   * `abaya_open`: outer light open abaya framing a crisp inner blouse/shirt + dark tailored trousers + belt
 *   * `scrubs`: authentic medical blue top + deep navy-blue medical pants (never white!)
 *   * `lab_coat`: crisp white lab coat + inner blue shirt V-neck + dark slate/navy trousers clearly distinct from tiles
 *   * `shirt_pants`: crisp collared shirt + button placket + leather belt + contrasting dark trousers
 */
function applyRocketboxToneShader(
  mat: THREE.MeshStandardMaterial,
  opts: {
    part: 'head' | 'body' | 'combined';
    skin: SkinTonePreset;
    clothColor: THREE.Color;
    secondaryColor: THREE.Color;
    trimColor: THREE.Color;
    clothStrength: number;
    isWhiteGarment: boolean;
    clothMode?: GarmentMode;
    patternType?: number;
    tintCloth: boolean;
    boxMin: THREE.Vector3;
    boxSize: THREE.Vector3;
  }
) {
  const {
    part,
    skin,
    clothColor,
    secondaryColor,
    trimColor,
    clothStrength,
    isWhiteGarment,
    clothMode = 'default',
    patternType = 0,
    tintCloth,
    boxMin,
    boxSize,
  } = opts;
  const cacheKey = `rb-smart-tone-${part}-v4`;
  const minLum = part === 'head' ? 0.12 : 0.22;
  const doCloth = tintCloth && part !== 'head' ? 1.0 : 0.0;
  const whiteFlag = isWhiteGarment ? 1.0 : 0.0;
  const modeId = GARMENT_MODE_ID[clothMode] ?? 0;
  const upperBand = part === 'combined' ? 0.0 : 1.0;

  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSkinDarken = { value: skin.darken };
    shader.uniforms.uSkinGamma = { value: skin.gamma };
    shader.uniforms.uSkinWarm = { value: new THREE.Vector3(skin.warm[0], skin.warm[1], skin.warm[2]) };
    shader.uniforms.uSkinMinLum = { value: minLum };
    shader.uniforms.uClothColor = { value: clothColor.clone() };
    shader.uniforms.uSecondaryColor = { value: secondaryColor.clone() };
    shader.uniforms.uTrimColor = { value: trimColor.clone() };
    shader.uniforms.uClothStrength = { value: clothStrength };
    shader.uniforms.uDoCloth = { value: doCloth };
    shader.uniforms.uWhiteGarment = { value: whiteFlag };
    shader.uniforms.uGarmentMode = { value: modeId };
    shader.uniforms.uPatternType = { value: patternType };
    shader.uniforms.uUpperBand = { value: upperBand };
    shader.uniforms.uRbBoxMin = { value: boxMin.clone() };
    shader.uniforms.uRbBoxSize = { value: boxSize.clone() };

    shader.vertexShader =
      `uniform vec3 uRbBoxMin;
uniform vec3 uRbBoxSize;
varying vec3 vRbNormPos;
varying vec3 vRbViewNorm;
` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
vRbViewNorm = normalize(normalMatrix * objectNormal);`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vRbNormPos = (position - uRbBoxMin) / max(uRbBoxSize, vec3(0.0001));`
    );

    shader.fragmentShader =
      `uniform float uSkinDarken;
uniform float uSkinGamma;
uniform vec3 uSkinWarm;
uniform float uSkinMinLum;
uniform vec3 uClothColor;
uniform vec3 uSecondaryColor;
uniform vec3 uTrimColor;
uniform float uClothStrength;
uniform float uDoCloth;
uniform float uWhiteGarment;
uniform float uGarmentMode;
uniform float uPatternType;
uniform float uUpperBand;
varying vec3 vRbNormPos;
varying vec3 vRbViewNorm;
` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
{
  // Fast sRGB approximation
  vec3 rbSrgb = sqrt(max(diffuseColor.rgb, vec3(0.0)));
  float rbLum = dot(rbSrgb, vec3(0.299, 0.587, 0.114));
  float rbRG = rbSrgb.r - rbSrgb.g;
  float rbRB = rbSrgb.r - rbSrgb.b;
  float rbGB = rbSrgb.g - rbSrgb.b;

  // Accurate human skin mask: strictly excludes sclera, teeth, hair, scarves, uniforms
  float rbSkinHue = smoothstep(0.015, 0.055, rbRG) * smoothstep(0.095, 0.165, rbRB) * smoothstep(-0.02, 0.03, rbGB);
  float rbSkinLum = smoothstep(uSkinMinLum - 0.05, uSkinMinLum + 0.07, rbLum) * smoothstep(0.92, 0.80, rbLum);
  float rbSkinMask = rbSkinHue * rbSkinLum;

  // Natural warm skin shift preserving real pore texture & specular highlights
  float rbNeed = smoothstep(0.22, 0.78, rbLum);
  float rbG = clamp((uSkinGamma - 1.0) * 0.65 * rbNeed, 0.0, 0.42);
  vec3 rbDarkSkin = mix(rbSrgb, rbSrgb * rbSrgb, rbG) * mix(1.0, uSkinDarken, rbNeed) * mix(vec3(1.0), uSkinWarm, rbNeed);
  vec3 rbOut = mix(rbSrgb, rbDarkSkin, rbSkinMask);

  // Subtle fabric Fresnel rim sheen for genuine cloth depth
  float rbFresnel = pow(1.0 - clamp(abs(normalize(vRbViewNorm).z), 0.0, 1.0), 2.35);

  if (uDoCloth > 0.5) {
    float rbY = clamp(vRbNormPos.y, 0.0, 1.0);
    float rbX = clamp(vRbNormPos.x, 0.0, 1.0);
    float rbZ = clamp(vRbNormPos.z, 0.0, 1.0);
    float rbMidDist = abs(rbX - 0.5);
    float rbIsFront = smoothstep(0.46, 0.56, rbZ);
    // Real fabric fold & crease shading extracted from original Rocketbox albedo
    float rbShade = clamp(mix(0.48, 1.24, smoothstep(0.06, 0.78, rbLum)), 0.40, 1.28);
    float rbFineWeave = sin(rbX * 260.0 + rbY * 140.0) * sin(rbY * 240.0 - rbX * 90.0) * 0.022;
    float rbClothMask = (1.0 - rbSkinMask) * smoothstep(0.025, 0.085, rbLum);
    vec3 rbClothTarget = rbOut;

    if (uGarmentMode > 0.5 && uGarmentMode < 1.5) {
      // === MODE 1: REALISTIC CLOSED ABAYA WITH 5 WOVEN / EMBROIDERED PATTERNS ===
      float rbNotShoe = smoothstep(0.065, 0.10, rbY);
      vec3 rbBase = uClothColor * (0.72 + rbLum * 1.12 + rbFineWeave) + vec3(0.075, 0.082, 0.095) * rbFresnel;
      // Preserve gentle shadow crevices along waist & skirt pleats
      float rbPleat = 0.90 + 0.10 * sin(rbX * 68.0 + rbY * 4.5);
      rbBase *= rbPleat;

      float rbTrimMask = 0.0;
      float rbCuff = smoothstep(0.015, 0.004, abs(rbY - 0.54)) * step(0.24, rbMidDist);
      float rbHem = smoothstep(0.115, 0.095, rbY) * smoothstep(0.075, 0.095, rbY);

      if (uPatternType > 0.5 && uPatternType < 1.5) {
        // Pattern 1: Subtle woven diamond jacquard damask + satin hem
        float rbDia = abs(sin((rbX + rbY * 0.42) * 115.0) * sin((rbX - rbY * 0.42) * 115.0));
        rbBase += uTrimColor * smoothstep(0.72, 0.96, rbDia) * 0.16;
        rbTrimMask = max(rbHem * 0.8, rbCuff * 0.7);
      } else if (uPatternType > 1.5 && uPatternType < 2.5) {
        // Pattern 2: Classic gold/bronze front placket embroidery + collar & cuff bands
        float rbPlacket = rbIsFront * smoothstep(0.018, 0.005, abs(rbMidDist - 0.022)) * step(0.16, rbY) * step(rbY, 0.84);
        float rbPlacketDot = rbIsFront * smoothstep(0.012, 0.004, rbMidDist) * smoothstep(0.4, 0.8, sin(rbY * 180.0)) * step(0.22, rbY) * step(rbY, 0.80);
        float rbCollar = smoothstep(0.014, 0.004, abs(rbY - 0.835)) * step(rbMidDist, 0.095);
        rbTrimMask = max(max(rbPlacket, rbPlacketDot * 0.85), max(rbCollar, max(rbCuff * 0.9, rbHem * 0.75)));
      } else if (uPatternType > 2.5 && uPatternType < 3.5) {
        // Pattern 3: Modest tonal side-piping + lower-hem wave embroidery
        float rbSidePipe = smoothstep(0.012, 0.004, abs(rbMidDist - 0.125)) * step(0.12, rbY) * step(rbY, 0.78);
        float rbWaveY = 0.145 + sin(rbX * 62.0) * 0.012;
        float rbWave = smoothstep(0.011, 0.003, abs(rbY - rbWaveY)) * step(0.08, rbY);
        rbTrimMask = max(rbSidePipe * 0.85, max(rbWave, rbCuff * 0.75));
      } else if (uPatternType > 3.5) {
        // Pattern 4: Refined vertical pleated stripe weave + double sleeve cuff lines
        float rbStripe = smoothstep(0.55, 0.95, abs(sin(rbX * 150.0)));
        rbBase += vec3(0.032, 0.036, 0.044) * rbStripe;
        float rbCuff2 = smoothstep(0.012, 0.004, abs(rbY - 0.565)) * step(0.24, rbMidDist);
        rbTrimMask = max(rbCuff, max(rbCuff2, rbHem * 0.65));
      } else {
        // Pattern 0: Minimalist silk satin front piping & sleeve cuff band
        float rbPiping = rbIsFront * smoothstep(0.011, 0.003, rbMidDist) * step(0.15, rbY) * step(rbY, 0.83);
        rbTrimMask = max(rbPiping * 0.65, rbCuff * 0.7);
      }

      vec3 rbAbayaFin = mix(rbBase, uTrimColor * (0.68 + rbLum * 0.65), rbTrimMask * rbNotShoe);
      rbClothTarget = mix(rbSrgb, rbAbayaFin, rbNotShoe);
    } else if (uGarmentMode > 1.5 && uGarmentMode < 2.5) {
      // === MODE 2: LIGHT OPEN ABAYA LAYERED OVER BLOUSE/SHIRT + DARK TROUSERS ===
      float rbNotShoe = smoothstep(0.075, 0.105, rbY);
      float rbInnerPanel = rbIsFront * smoothstep(0.095, 0.078, rbMidDist) * step(0.10, rbY) * step(rbY, 0.845);
      float rbLapelEdge = rbIsFront * smoothstep(0.012, 0.003, abs(rbMidDist - 0.088)) * step(0.10, rbY) * step(rbY, 0.845);
      float rbBelt = smoothstep(0.015, 0.006, abs(rbY - 0.535));
      vec3 rbInnerCol = mix(uSecondaryColor * rbShade, uTrimColor * rbShade * 1.05, smoothstep(0.525, 0.55, rbY));
      rbInnerCol = mix(rbInnerCol, vec3(0.20, 0.13, 0.09), rbBelt);
      // Button placket down inner blouse
      float rbPlacketLine = smoothstep(0.006, 0.002, rbMidDist) * step(0.55, rbY) * step(rbY, 0.83);
      rbInnerCol = mix(rbInnerCol, vec3(0.72, 0.76, 0.82), rbPlacketLine * 0.55);

      vec3 rbOuterCol = uClothColor * (rbShade + rbFineWeave) + vec3(0.055) * rbFresnel;
      vec3 rbOpenFin = mix(rbOuterCol, rbInnerCol, rbInnerPanel);
      // Crisp darker open-abaya vertical lapel edge framing the inner outfit
      rbOpenFin = mix(rbOpenFin, uClothColor * 0.62, rbLapelEdge * 0.9);
      rbClothTarget = mix(rbSrgb, rbOpenFin, rbNotShoe);
    } else if (uGarmentMode > 2.5 && uGarmentMode < 3.5) {
      // === MODE 3: MEDICAL BLUE SCRUBS (TOP + DEEP NAVY-BLUE PANTS, NEVER WHITE!) ===
      float rbNotShoe = smoothstep(0.075, 0.105, rbY);
      float rbIsTop = smoothstep(0.515, 0.545, rbY);
      vec3 rbTop = uClothColor * (rbShade * 0.98 + rbFineWeave) + vec3(0.04, 0.06, 0.08) * rbFresnel;
      // Subtle crisp darker V-neck scrub collar seam & left chest pocket trim
      float rbVNeck = rbIsFront * smoothstep(0.011, 0.003, abs(rbY - (0.765 + rbMidDist * 0.95))) * step(rbMidDist, 0.065) * step(0.73, rbY);
      float rbPocket = rbIsFront * smoothstep(0.008, 0.002, abs(rbY - 0.715)) * step(0.525, rbX) * step(rbX, 0.595);
      rbTop = mix(rbTop, uSecondaryColor * 0.85, max(rbVNeck, rbPocket * 0.7));
      vec3 rbPants = uSecondaryColor * (rbShade * 0.96 + rbFineWeave);
      vec3 rbScrubsFin = mix(rbPants, rbTop, rbIsTop);
      // Soft dark waist drawstring seam
      float rbWaist = smoothstep(0.014, 0.005, abs(rbY - 0.525));
      rbScrubsFin = mix(rbScrubsFin, uSecondaryColor * 0.65, rbWaist * 0.6);
      rbClothTarget = mix(rbSrgb, rbScrubsFin, rbNotShoe);
    } else if (uGarmentMode > 3.5 && uGarmentMode < 4.5) {
      // === MODE 4: DOCTOR WHITE LAB COAT + BLUE INNER SHIRT + DARK CONTRASTING PANTS ===
      float rbIsShoe = 1.0 - smoothstep(0.065, 0.095, rbY);
      float rbIsPants = smoothstep(0.075, 0.10, rbY) * (1.0 - smoothstep(0.425, 0.455, rbY));
      float rbIsCoat = smoothstep(0.425, 0.455, rbY);
      // Keep coat clean crisp alabaster white (not overly grey) with real folds
      vec3 rbCoatCol = mix(rbSrgb, uClothColor * clamp(0.76 + rbLum * 0.42, 0.68, 1.08), 0.72);
      // Crisp inner medical-blue shirt V peeking inside the white lab coat collar
      float rbShirtV = rbIsFront * smoothstep(0.062 - (0.84 - rbY) * 0.25, 0.048 - (0.84 - rbY) * 0.25, rbMidDist) * step(0.68, rbY) * step(rbY, 0.84);
      rbCoatCol = mix(rbCoatCol, uTrimColor * rbShade, max(0.0, rbShirtV) * 0.92);
      // Rich dark slate/navy doctor trousers below coat hem so legs stand out sharply from clinic tiles!
      vec3 rbPantsCol = uSecondaryColor * clamp(0.62 + rbLum * 0.78, 0.46, 1.18);
      vec3 rbShoeCol = vec3(0.10, 0.11, 0.14) * (0.75 + rbLum * 0.55);
      vec3 rbDocFin = mix(rbCoatCol, rbPantsCol, rbIsPants);
      rbDocFin = mix(rbDocFin, rbShoeCol, rbIsShoe);
      rbClothTarget = rbDocFin;
    } else if (uGarmentMode > 4.5 && uGarmentMode < 5.5) {
      // === MODE 5: CRISP COLLARED SHIRT + LEATHER BELT + DARK TAILORED TROUSERS ===
      float rbIsShoe = 1.0 - smoothstep(0.065, 0.095, rbY);
      float rbIsTop = smoothstep(0.54, 0.56, rbY);
      float rbBelt = smoothstep(0.017, 0.007, abs(rbY - 0.542));
      float rbBuckle = rbIsFront * rbBelt * smoothstep(0.022, 0.01, rbMidDist);
      vec3 rbShirtCol = uClothColor * (rbShade * 0.98 + rbFineWeave) + vec3(0.03) * rbFresnel;
      // Subtle center button placket
      float rbPlacket = rbIsFront * smoothstep(0.007, 0.002, rbMidDist) * step(0.56, rbY) * step(rbY, 0.835);
      rbShirtCol = mix(rbShirtCol, uClothColor * 0.80, rbPlacket * 0.55);
      vec3 rbPantsCol = uSecondaryColor * (rbShade * 0.95 + rbFineWeave);
      vec3 rbShoeCol = vec3(0.13, 0.10, 0.09) * (0.78 + rbLum * 0.5);
      vec3 rbCasualFin = mix(rbPantsCol, rbShirtCol, rbIsTop);
      rbCasualFin = mix(rbCasualFin, uTrimColor, rbBelt * 0.94);
      rbCasualFin = mix(rbCasualFin, vec3(0.76, 0.78, 0.82), rbBuckle);
      rbCasualFin = mix(rbCasualFin, rbShoeCol, rbIsShoe);
      rbClothTarget = rbCasualFin;
    } else {
      // === MODE 0: DEFAULT / JALABIYA / SUDANESE TOUB ===
      vec3 rbStdCol = mix(
        uClothColor * clamp(rbLum * 2.05, 0.16, 1.32),
        rbSrgb * uClothColor * 1.05,
        uWhiteGarment
      ) + vec3(0.035) * rbFresnel;
      float rbBand = mix(1.0, smoothstep(0.96, 0.82, rbLum), 1.0 - uWhiteGarment);
      rbClothTarget = mix(rbOut, rbStdCol, rbBand);
    }

    rbOut = mix(rbOut, rbClothTarget, rbClothMask * uClothStrength);
    if (uUpperBand < 0.5) {
      rbOut = mix(rbSrgb, rbOut, smoothstep(0.03, 0.09, rbLum));
    }
  }

  diffuseColor.rgb = rbOut * rbOut;
}
`
    );
  };
  mat.needsUpdate = true;
}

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

const RB_REF_PELVIS_Y = {
  male: 0.8952,
  female: 0.9194,
} as const;

const RB_BONE_MAP: Record<string, string> = {
  Hips: 'Bip01 Pelvis',
  Spine: 'Bip01 Spine',
  Chest: 'Bip01 Spine2',
  Neck: 'Bip01 Neck',
  Head: 'Bip01 Head',
  ShoulderL: 'Bip01 L Clavicle',
  UpperArmL: 'Bip01 L UpperArm',
  LowerArmL: 'Bip01 L Forearm',
  HandL: 'Bip01 L Hand',
  ShoulderR: 'Bip01 R Clavicle',
  UpperArmR: 'Bip01 R UpperArm',
  LowerArmR: 'Bip01 R Forearm',
  HandR: 'Bip01 R Hand',
  UpperLegL: 'Bip01 L Thigh',
  LowerLegL: 'Bip01 L Calf',
  FootL: 'Bip01 L Foot',
  UpperLegR: 'Bip01 R Thigh',
  LowerLegR: 'Bip01 R Calf',
  FootR: 'Bip01 R Foot',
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

function getNormalizedRocketboxClips(
  genderKey: 'male' | 'female',
  pelvisY: number
): Map<string, THREE.AnimationClip> | null {
  const animKey = genderKey === 'female' ? 'rb_anims_female' : 'rb_anims_male';
  const extraKey = genderKey === 'female' ? 'rb_anims_extra_female' : 'rb_anims_extra_male';
  const baseClips = glbRegistry.getAnimations(animKey);
  const extraClips = glbRegistry.getAnimations(extraKey);
  if ((!baseClips || baseClips.length === 0) && (!extraClips || extraClips.length === 0)) return null;

  const refY = RB_REF_PELVIS_Y[genderKey];
  const yScale = refY > 0.2 ? Math.max(0.55, Math.min(1.25, pelvisY / refY)) : 1;
  const hasExtra = extraClips && extraClips.length > 0 ? 1 : 0;
  const cacheKey = `${genderKey}_${Math.round(yScale * 50)}_x${hasExtra}`;
  const cached = normalizedClipCache.get(cacheKey);
  if (cached) return cached;

  const allRaw = [...(baseClips || []), ...(extraClips || [])];
  const map = new Map<string, THREE.AnimationClip>();
  for (const src of allRaw) {
    const clip = src.clone();
    const isLocomotion =
      clip.name === 'walk' ||
      clip.name === 'stroll' ||
      clip.name === 'walk_limp' ||
      clip.name === 'walk_formal' ||
      clip.name === 'walk_female' ||
      clip.name === 'walk_backwards' ||
      clip.name === 'crouch_walk' ||
      clip.name === 'crawl';
    for (let i = 0; i < clip.tracks.length; i++) {
      const tr = clip.tracks[i];
      if (!tr.name.endsWith('.position') || !/Pelvis/i.test(tr.name)) continue;
      const vals = tr.values;
      if (vals.length < 3) continue;
      const x0 = vals[0];
      const z0 = vals[2];
      for (let j = 0; j < vals.length; j += 3) {
        if (isLocomotion) {
          // Strip horizontal root motion so the clinic engine drives world coordinates cleanly
          vals[j] = x0;
          vals[j + 2] = z0;
        }
        // Keep children & shorter/taller skeletons planted exactly on y = 0
        vals[j + 1] = vals[j + 1] * yScale;
      }
    }
    map.set(clip.name, clip);
  }
  normalizedClipCache.set(cacheKey, map);
  return map;
}

export function pickRocketboxAvatarKey(appearance: HumanoidAppearance): {
  key: string;
  genderKey: 'male' | 'female';
  isChild: boolean;
} {
  const seed = Math.abs(appearance.variantSeed ?? 0);
  const age = appearance.age ?? 30;
  const isFemale = Boolean(appearance.isFemale);
  const outfit = resolveOutfitStyle(appearance);

  // Staff / Player Doctor (respecting player Abaya / Light Abaya / Niqab / Casual outfits!)
  if (appearance.isPlayer) {
    if (isFemale) {
      if (appearance.hasNiqab) {
        const key = glbRegistry.hasModel('rb_female_niqab')
          ? 'rb_female_niqab'
          : glbRegistry.hasModel('rb_female_abaya')
            ? 'rb_female_abaya'
            : 'rb_female_hijab';
        return { key, genderKey: 'female', isChild: false };
      }
      if (outfit === 'abaya' || outfit === 'abaya_open') {
        const key = glbRegistry.hasModel('rb_female_abaya')
          ? 'rb_female_abaya'
          : 'rb_female_hijab';
        return { key, genderKey: 'female', isChild: false };
      }
      if (appearance.medicalWear === 'none') {
        const key = glbRegistry.hasModel('rb_female_hijab')
          ? 'rb_female_hijab'
          : glbRegistry.hasModel('rb_female_abaya')
            ? 'rb_female_abaya'
            : 'rb_doc_female';
        return { key, genderKey: 'female', isChild: false };
      }
      if (appearance.medicalWear === 'scrubs' && glbRegistry.hasModel('rb_scrubs_female')) {
        return { key: 'rb_scrubs_female', genderKey: 'female', isChild: false };
      }
      const key = glbRegistry.hasModel('rb_doc_female')
        ? 'rb_doc_female'
        : 'rb_female_hijab';
      return { key, genderKey: 'female', isChild: false };
    }
    if (appearance.medicalWear === 'none') {
      const key = glbRegistry.hasModel('rb_male_casual')
        ? 'rb_male_casual'
        : glbRegistry.hasModel('rb_male_young_1')
          ? 'rb_male_young_1'
          : 'rb_male_jalabiya';
      return { key, genderKey: 'male', isChild: false };
    }
    const key = glbRegistry.hasModel('rb_doc_male')
      ? 'rb_doc_male'
      : 'rb_male_jalabiya';
    return { key, genderKey: 'male', isChild: false };
  }

  if (appearance.isStaff) {
    if (isFemale) {
      // Receptionist wears a dignified modest everyday abaya (NOT doctor scrubs/lab coat!)
      if (appearance.role === 'receptionist') {
        const key = glbRegistry.hasModel('rb_female_abaya')
          ? 'rb_female_abaya'
          : glbRegistry.hasModel('rb_female_hijab')
            ? 'rb_female_hijab'
            : 'rb_doc_female';
        return { key, genderKey: 'female', isChild: false };
      }
      const preferScrubs = appearance.medicalWear === 'scrubs';
      const key =
        preferScrubs && glbRegistry.hasModel('rb_scrubs_female')
          ? 'rb_scrubs_female'
          : glbRegistry.hasModel('rb_doc_female')
            ? 'rb_doc_female'
            : 'rb_female_hijab';
      return { key, genderKey: 'female', isChild: false };
    }
    const key =
      age >= 48 && glbRegistry.hasModel('rb_doc_elder')
        ? 'rb_doc_elder'
        : glbRegistry.hasModel('rb_doc_male')
          ? 'rb_doc_male'
          : 'rb_male_jalabiya';
    return { key, genderKey: 'male', isChild: false };
  }

  // Children (pediatric patients)
  if (age < 15) {
    if (isFemale) {
      const key = glbRegistry.hasModel('rb_girl_hijab') ? 'rb_girl_hijab' : 'rb_female_hijab';
      return { key, genderKey: 'female', isChild: key === 'rb_girl_hijab' };
    }
    const boyPool = ['rb_boy_1', 'rb_boy_2'].filter((k) => glbRegistry.hasModel(k));
    const key = boyPool.length > 0 ? boyPool[seed % boyPool.length] : 'rb_boy_1';
    return { key, genderKey: 'male', isChild: key.startsWith('rb_boy_') };
  }

  // Adult & Elderly Women:
  // - Elderly women: Sudanese Toub (using elder female model)
  // - Adult women: Classic black Abaya (using abaya model first)
  if (isFemale) {
    if (appearance.hasNiqab && glbRegistry.hasModel('rb_female_niqab')) {
      return { key: 'rb_female_niqab', genderKey: 'female', isChild: false };
    }
    if ((outfit === 'sudanese_thobe' || age >= 48) && glbRegistry.hasModel('rb_female_elder')) {
      return { key: 'rb_female_elder', genderKey: 'female', isChild: false };
    }
    if (glbRegistry.hasModel('rb_female_abaya')) {
      return { key: 'rb_female_abaya', genderKey: 'female', isChild: false };
    }
    const fPool = ['rb_female_hijab', 'rb_female_elder'].filter((k) =>
      glbRegistry.hasModel(k)
    );
    const key = fPool.length > 0 ? fPool[seed % fPool.length] : 'rb_female_hijab';
    return { key, genderKey: 'female', isChild: false };
  }

  // Adult & Elderly Men:
  // - Jalabiya (with turban/taqiyah)
  // - Shirt & trousers (casual model pool)
  if (outfit === 'jalabiya' || appearance.hasTurban || appearance.headwearStyle === 'turban') {
    if (glbRegistry.hasModel('rb_male_jalabiya')) {
      return { key: 'rb_male_jalabiya', genderKey: 'male', isChild: false };
    }
  }
  const mCasualPool = ['rb_male_casual', 'rb_male_young_1', 'rb_male_young_2'].filter((k) =>
    glbRegistry.hasModel(k)
  );
  if (outfit === 'casual' && mCasualPool.length > 0) {
    return { key: mCasualPool[seed % mCasualPool.length], genderKey: 'male', isChild: false };
  }
  if (age >= 52 && glbRegistry.hasModel('rb_male_elder')) {
    return {
      key: seed % 3 === 0 && glbRegistry.hasModel('rb_male_jalabiya') ? 'rb_male_jalabiya' : 'rb_male_elder',
      genderKey: 'male',
      isChild: false,
    };
  }
  const mPool = [...mCasualPool, 'rb_male_jalabiya', 'rb_male_elder'].filter(
    (k) => glbRegistry.hasModel(k)
  );
  const key = mPool.length > 0 ? mPool[seed % mPool.length] : 'rb_male_jalabiya';
  return { key, genderKey: 'male', isChild: false };
}

export function isRocketboxReadyForAppearance(appearance: HumanoidAppearance): boolean {
  const { key, genderKey } = pickRocketboxAvatarKey(appearance);
  const animKey = genderKey === 'female' ? 'rb_anims_female' : 'rb_anims_male';
  return glbRegistry.hasModel(key) && glbRegistry.getAnimations(animKey).length > 0;
}

function createRocketboxHumanoidRig(appearance: HumanoidAppearance): HumanoidRig | null {
  const pick = pickRocketboxAvatarKey(appearance);
  const template = glbRegistry.getModel(pick.key);
  const animKey = pick.genderKey === 'female' ? 'rb_anims_female' : 'rb_anims_male';
  if (!template || glbRegistry.getAnimations(animKey).length === 0) {
    return null;
  }

  const g = getGeoms();
  const mats: THREE.Material[] = [];
  const seed = Math.abs(appearance.variantSeed ?? 0);

  const root = new THREE.Group();
  root.userData.ownedMats = mats;

  // Ground contact shadow
  if (appearance.contactShadowTex) {
    const shMat = trackMat(
      mats,
      new THREE.MeshBasicMaterial({
        map: appearance.contactShadowTex,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    const sh = new THREE.Mesh(g.shadowDisc, shMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.008;
    sh.scale.setScalar(pick.isChild ? 0.78 : 1.0);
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
  hitMesh.position.y = pick.isChild ? 0.48 : 0.72;
  hitMesh.scale.y = pick.isChild ? 0.68 : 0.98;
  root.add(hitMesh);

  // Body pivot carries cloned SkeletonUtils Rocketbox mesh with authentic body height & build variation
  // Proportionally scaled so every adult & child fits comfortably inside every clinic bed and device
  const bodyPivot = new THREE.Group();
  const cloned = SkeletonUtils.clone(template);
  const rawH = appearance.heightScale ?? (pick.isChild ? 0.78 : 0.95 + ((seed % 7) * 0.017));
  const scaleY = pick.isChild
    ? THREE.MathUtils.clamp((rawH / 0.78) * 0.78, 0.72, 0.82)
    : THREE.MathUtils.clamp(rawH * 0.87, 0.80, 0.89);
  const rawBuild = appearance.buildScale ?? (0.94 + ((seed % 9) * 0.016));
  const scaleXZ = scaleY * THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp(rawBuild, 0.88, 1.15), 0.72);
  const gentleScale = scaleY;
  bodyPivot.scale.set(scaleXZ, scaleY, scaleXZ);
  bodyPivot.add(cloned);
  root.add(bodyPivot);

  const bones: Record<string, SkinnedBoneRef> = {};
  const nameToObj = new Map<string, THREE.Object3D>();
  const morphMeshes: RocketboxState['morphMeshes'] = [];
  const skinPreset = pickSkinPresetForAppearance(appearance, seed);
  const baseClothCfg = pickOutfitTintForAvatar(pick.key, appearance, seed);
  const outfit = resolveOutfitStyle(appearance);
  const isReceptionist = Boolean(appearance.isStaff && appearance.role === 'receptionist');
  const clothCfg = baseClothCfg;
  // Enable tailored garment shader on patients, ALL player outfits (incl. blue scrubs & dark doctor pants!),
  // staff doctor trousers, AND receptionist modest abaya!
  const tintPatientCloth = true;

  cloned.traverse((obj) => {
    if (obj.name && !nameToObj.has(obj.name)) {
      nameToObj.set(obj.name, obj);
    }
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      // Preserve crisp grounded character shadows on desktop & modern phones; skip only on truly low-memory phones
      m.castShadow = !humanoidSkipShadows;
      m.receiveShadow = !humanoidSkipShadows;

      const meshNameLow = (m.name || '').toLowerCase();
      if (
        ((appearance.isPlayer && appearance.hasStethoscope === false) || isReceptionist) &&
        (meshNameLow.includes('stetoskop') || meshNameLow.includes('stethoscope'))
      ) {
        m.visible = false;
      }

      if (!m.geometry.boundingBox) {
        m.geometry.computeBoundingBox();
      }
      const gBox = m.geometry.boundingBox;
      const boxMin = gBox ? gBox.min.clone() : new THREE.Vector3(-0.5, 0, -0.2);
      const boxSize = gBox
        ? gBox.getSize(new THREE.Vector3())
        : new THREE.Vector3(1, 1.7, 0.4);

      // Clone material per actor (sharing textures/geometries) so every patient has unique skin & outfit tones
      const patchMat = (srcMat: THREE.Material): THREE.Material => {
        if (!(srcMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          return srcMat;
        }
        const mName = (srcMat.name || '').toLowerCase();
        // Keep transparent hair/eyelashes & medical stethoscopes untouched
        if (mName.includes('stetoskop') || mName.includes('stethoscope')) {
          if ((appearance.isPlayer && appearance.hasStethoscope === false) || isReceptionist) {
            m.visible = false;
          }
          return srcMat;
        }
        if (mName.includes('opacity')) {
          return srcMat;
        }
        const clonedMat = (srcMat as THREE.MeshStandardMaterial).clone();
        trackMat(mats, clonedMat);
        const part: 'head' | 'body' | 'combined' = mName.includes('head')
          ? 'head'
          : mName.includes('body')
            ? 'body'
            : 'combined';
        applyRocketboxToneShader(clonedMat, {
          part,
          skin: skinPreset,
          clothColor: clothCfg.color,
          secondaryColor: clothCfg.secondaryColor,
          trimColor: clothCfg.trimColor,
          clothStrength: clothCfg.strength,
          isWhiteGarment: clothCfg.isWhiteGarment,
          clothMode: clothCfg.clothMode,
          patternType: clothCfg.patternType,
          tintCloth: tintPatientCloth,
          boxMin,
          boxSize,
        });
        // Subtle natural matte finish for skin/fabric under clinic lights
        if (part === 'head') {
          clonedMat.roughness = Math.max(clonedMat.roughness, 0.62);
        } else if (part === 'body') {
          clonedMat.roughness = Math.max(clonedMat.roughness, clothCfg.clothMode === 'black_abaya' ? 0.68 : 0.72);
        }
        return clonedMat;
      };

      if (Array.isArray(m.material)) {
        m.material = m.material.map(patchMat);
      } else if (m.material) {
        m.material = patchMat(m.material);
      }

      if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = m as THREE.SkinnedMesh;
        sm.frustumCulled = false;
        if (sm.morphTargetDictionary && sm.morphTargetInfluences) {
          morphMeshes.push({
            mesh: sm,
            dict: sm.morphTargetDictionary,
            influences: sm.morphTargetInfluences,
          });
        }
      }
    }
  });

  for (const [stdKey, bipName] of Object.entries(RB_BONE_MAP)) {
    const boneObj = nameToObj.get(bipName);
    if (boneObj) {
      bones[stdKey] = makeBoneRef(boneObj);
    }
  }

  // Subtle draped Sudanese Toub shoulder-wrap sash with gold border for elderly women wearing Toub
  if (clothCfg.clothMode === 'sudanese_toub' && !pick.isChild) {
    const spineBone = nameToObj.get('Bip01 Spine2') || nameToObj.get('Bip01 Spine1');
    if (spineBone) {
      const toubMat = trackMat(
        mats,
        new THREE.MeshStandardMaterial({
          color: clothCfg.color.clone(),
          roughness: 0.78,
          metalness: 0.02,
          side: THREE.DoubleSide,
        })
      );
      const borderMat = trackMat(
        mats,
        new THREE.MeshStandardMaterial({
          color: 0xe6c88a,
          roughness: 0.56,
          metalness: 0.22,
          side: THREE.DoubleSide,
        })
      );
      const sashGroup = new THREE.Group();
      const drapeGeo = new THREE.TorusGeometry(0.185, 0.042, 6, 18, Math.PI * 1.48);
      const drape = new THREE.Mesh(drapeGeo, toubMat);
      drape.rotation.set(Math.PI * 0.5 + 0.34, 0.42, -0.35);
      drape.scale.set(1.12, 0.85, 1.45);
      drape.position.set(0.02, 0.02, 0.0);
      const trimGeo = new THREE.TorusGeometry(0.188, 0.009, 5, 18, Math.PI * 1.42);
      const trim = new THREE.Mesh(trimGeo, borderMat);
      trim.rotation.copy(drape.rotation);
      trim.scale.copy(drape.scale);
      trim.position.set(0.02, -0.02, 0.008);
      sashGroup.add(drape, trim);
      sashGroup.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = !humanoidSkipShadows;
          c.receiveShadow = !humanoidSkipShadows;
        }
      });
      spineBone.add(sashGroup);
    }
  }

  // Authentic draped modest Hijab wrap + full-coverage matte-black Niqab veil (fitted to head mesh bounds to prevent clipping!)
  if (
    appearance.isFemale &&
    (appearance.hasNiqab ||
      isReceptionist ||
      (appearance.isPlayer && (outfit === 'abaya' || outfit === 'abaya_open' || appearance.hasHijab)))
  ) {
    const headBone = nameToObj.get('Bip01 Head');
    if (headBone) {
      cloned.updateMatrixWorld(true);
      const headWorldPos = new THREE.Vector3();
      const headWorldQuat = new THREE.Quaternion();
      headBone.getWorldPosition(headWorldPos);
      headBone.getWorldQuaternion(headWorldQuat);
      const invHeadQ = headWorldQuat.clone().invert();

      const veilColor =
        appearance.hasNiqab || outfit === 'abaya' || isReceptionist
          ? isReceptionist
            ? 0x1e2432
            : 0x0f1218
          : outfit === 'abaya_open'
            ? 0xd6c7b2
            : 0xe6eef6;
      const veilMat = trackMat(
        mats,
        new THREE.MeshStandardMaterial({
          color: veilColor,
          roughness: 0.84,
          metalness: 0.04,
          side: THREE.DoubleSide,
        })
      );

      const headwearGroup = new THREE.Group();

      // Draped headscarf / tarha hood sized with generous clearance so zero hair/scalp pokes through
      if (appearance.hasNiqab || outfit === 'abaya' || outfit === 'abaya_open' || isReceptionist) {
        const capGeo = new THREE.SphereGeometry(0.128, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.66);
        const cap = new THREE.Mesh(capGeo, veilMat);
        cap.position.set(0, 0.018, -0.016);
        cap.scale.set(1.06, 1.07, 1.15);
        headwearGroup.add(cap);

        // Soft curved shoulder-drape shawl hugging behind the head & around neck cleanly
        const drapeBackGeo = new THREE.CylinderGeometry(0.126, 0.168, 0.25, 18, 1, true, Math.PI * 0.24, Math.PI * 1.52);
        const drapeBack = new THREE.Mesh(drapeBackGeo, veilMat);
        drapeBack.position.set(0, -0.095, -0.022);
        headwearGroup.add(drapeBack);
      }

      // Layered matte-black Niqab face veil (nose-to-chest drape + upper forehead eyeband) with clean nose clearance
      if (appearance.hasNiqab) {
        const browBandGeo = new THREE.CylinderGeometry(0.119, 0.121, 0.046, 20, 1, true, -Math.PI * 0.45, Math.PI * 0.90);
        const browBand = new THREE.Mesh(browBandGeo, veilMat);
        browBand.position.set(0, 0.056, 0.008);
        headwearGroup.add(browBand);

        const faceVeilGeo = new THREE.CylinderGeometry(0.114, 0.146, 0.19, 22, 1, true, -Math.PI * 0.48, Math.PI * 0.96);
        const faceVeil = new THREE.Mesh(faceVeilGeo, veilMat);
        faceVeil.position.set(0, -0.075, 0.022);
        faceVeil.scale.set(1.0, 1.0, 1.04);
        headwearGroup.add(faceVeil);
      }

      if (headwearGroup.children.length > 0) {
        const anchorWorldPos = headWorldPos.clone().add(new THREE.Vector3(0, 0.092, 0.0));
        headwearGroup.position.copy(headBone.worldToLocal(anchorWorldPos));
        headwearGroup.quaternion.copy(invHeadQ);
        headwearGroup.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = !humanoidSkipShadows;
            c.receiveShadow = !humanoidSkipShadows;
          }
        });
        headBone.add(headwearGroup);
      }
    }
  }

  // Optional eyewear mounted cleanly onto Rocketbox head bone in model-forward (+Z) space
  if (appearance.eyewearStyle && appearance.eyewearStyle !== 'none' && appearance.isPlayer) {
    const headBone = nameToObj.get('Bip01 Head');
    if (headBone) {
      cloned.updateMatrixWorld(true);
      const frameColor = appearance.eyewearColor || '#1e293b';
      const isSunglasses = appearance.eyewearStyle === 'sunglasses';
      const frameMat = trackMat(
        mats,
        new THREE.MeshStandardMaterial({
          color: frameColor,
          roughness: 0.28,
          metalness: 0.62,
        })
      );
      const lensMat = trackMat(
        mats,
        new THREE.MeshStandardMaterial({
          color: isSunglasses ? 0x0f172a : 0xdbeafe,
          roughness: isSunglasses ? 0.14 : 0.08,
          metalness: isSunglasses ? 0.35 : 0.08,
          transparent: true,
          opacity: isSunglasses ? 0.86 : 0.22,
        })
      );
      const glassesGroup = new THREE.Group();
      const rimGeo =
        appearance.eyewearStyle === 'round'
          ? new THREE.TorusGeometry(0.021, 0.0032, 6, 16)
          : new THREE.BoxGeometry(0.044, 0.028, 0.006);
      const lensGeo =
        appearance.eyewearStyle === 'round'
          ? new THREE.CircleGeometry(0.0195, 14)
          : new THREE.PlaneGeometry(0.036, 0.021);
      const bridgeGeo = new THREE.BoxGeometry(0.018, 0.0045, 0.005);
      const templeGeo = new THREE.BoxGeometry(0.0038, 0.0045, 0.095);

      const leftRim = new THREE.Mesh(rimGeo, frameMat);
      leftRim.position.set(0.029, 0, 0);
      const rightRim = new THREE.Mesh(rimGeo, frameMat);
      rightRim.position.set(-0.029, 0, 0);
      const leftLens = new THREE.Mesh(lensGeo, lensMat);
      leftLens.position.set(0.029, 0, 0.0035);
      const rightLens = new THREE.Mesh(lensGeo, lensMat);
      rightLens.position.set(-0.029, 0, 0.0035);
      const bridge = new THREE.Mesh(bridgeGeo, frameMat);
      bridge.position.set(0, appearance.eyewearStyle === 'half_rim' ? 0.011 : 0.003, 0.002);
      const leftTemple = new THREE.Mesh(templeGeo, frameMat);
      leftTemple.position.set(0.051, 0.004, -0.046);
      const rightTemple = new THREE.Mesh(templeGeo, frameMat);
      rightTemple.position.set(-0.051, 0.004, -0.046);
      glassesGroup.add(leftRim, rightRim, leftLens, rightLens, bridge, leftTemple, rightTemple);

      // Compute head-local placement so lenses always sit straight across the eyes facing cloned +Z
      const headWorldPos = new THREE.Vector3();
      const headWorldQuat = new THREE.Quaternion();
      headBone.getWorldPosition(headWorldPos);
      headBone.getWorldQuaternion(headWorldQuat);
      const invHeadQ = headWorldQuat.clone().invert();
      const eyeWorldPos = headWorldPos.clone().add(
        new THREE.Vector3(0, pick.genderKey === 'female' ? 0.072 : 0.082, pick.genderKey === 'female' ? 0.098 : 0.106)
      );
      glassesGroup.position.copy(headBone.worldToLocal(eyeWorldPos));
      glassesGroup.quaternion.copy(invHeadQ);
      headBone.add(glassesGroup);
    }
  }

  const pelvisObj = nameToObj.get('Bip01 Pelvis');
  const pelvisY = pelvisObj ? Math.max(0.45, pelvisObj.position.y) : RB_REF_PELVIS_Y[pick.genderKey];

  // Measure real bind-pose shoe sole thickness beneath ankle joint so feet never sink into tiles
  cloned.updateMatrixWorld(true);
  const bindBox = new THREE.Box3().setFromObject(cloned);
  const footLObj = nameToObj.get('Bip01 L Foot');
  const footRObj = nameToObj.get('Bip01 R Foot');
  const fLY = footLObj ? footLObj.getWorldPosition(_tmpVec).y : bindBox.min.y + 0.08 * scaleY;
  const fRY = footRObj ? footRObj.getWorldPosition(_tmpVec).y : fLY;
  const ankleMinY = Math.min(fLY, fRY);
  const soleOffset = Number.isFinite(bindBox.min.y)
    ? THREE.MathUtils.clamp((ankleMinY - bindBox.min.y) / Math.max(0.5, scaleY), 0.055, 0.135)
    : pick.isChild
      ? 0.068
      : 0.088;
  // Measure actual scaled avatar crown height directly from the live Bip01 Head bone
  // (immune to SkinnedMesh bind-pose Box3 inflation!) so ZERO heads clip past bed headboards or sink into pillows.
  const headBoneForCrown = nameToObj.get('Bip01 Head');
  const headBoneWorldY = headBoneForCrown ? headBoneForCrown.getWorldPosition(_tmpVec).y : NaN;
  const bindBoxCrownHeight =
    Number.isFinite(bindBox.max.y) && Number.isFinite(bindBox.min.y)
      ? bindBox.max.y - bindBox.min.y
      : NaN;
  const boneCrownHeight = Number.isFinite(headBoneWorldY)
    ? headBoneWorldY + (pick.isChild ? 0.145 : 0.165) * scaleY
    : NaN;
  const rawCrownHeight = Number.isFinite(boneCrownHeight)
    ? boneCrownHeight
    : Number.isFinite(bindBoxCrownHeight)
      ? bindBoxCrownHeight
      : pick.isChild
        ? 1.32 * scaleY
        : 1.70 * scaleY;
  const crownY = THREE.MathUtils.clamp(
    rawCrownHeight,
    pick.isChild ? 0.90 : 1.28,
    pick.isChild ? 1.24 : 1.62
  );

  const clipsMap = getNormalizedRocketboxClips(pick.genderKey, pelvisY);
  const mixer = new THREE.AnimationMixer(cloned);
  const actions = new Map<string, THREE.AnimationAction>();
  if (clipsMap) {
    for (const [name, clip] of clipsMap.entries()) {
      const act = mixer.clipAction(clip);
      if (name === 'wave' || name === 'yawn' || name === 'knock_door' || name === 'idle_look_around') {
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

  // Realistic 3D water cup + draining water cylinder & clinical patient file attached to Bip01 R Hand
  let handCup: THREE.Group | undefined;
  let handCupPivot: THREE.Group | undefined;
  let handCupWater: THREE.Mesh | undefined;
  let handFile: THREE.Group | undefined;
  const rHandBone = nameToObj.get('Bip01 R Hand');
  if (rHandBone) {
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
    handCupPivot = new THREE.Group();
    const cBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.092, 14), cupShellMat);
    cBody.position.y = 0.0;
    const cRim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0042, 6, 16), cupRimMat);
    cRim.rotation.x = Math.PI / 2;
    cRim.position.y = 0.046;
    const cWaterGeo = new THREE.CylinderGeometry(0.031, 0.023, 0.072, 12);
    cWaterGeo.translate(0, 0.036, 0); // pivot at cup bottom so scale.y drains naturally downward!
    handCupWater = new THREE.Mesh(cWaterGeo, cupWaterMat);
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
    const fCover = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.29), fileCoverMat);
    const fSheets = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.012, 0.265), filePaperMat);
    fSheets.position.set(0.006, 0.01, 0.004);
    const fTab = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.019, 0.032), fileTabMat);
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
    hipHeight: pelvisY * gentleScale,
    heightScale: (pick.isChild ? 0.78 : 1.0) * gentleScale,
    bones,
    rbState: {
      avatarKey: pick.key,
      genderKey: pick.genderKey,
      mixer,
      actions,
      activeClipName: defaultClip,
      lastTimeSec: -1,
      morphMeshes,
      phaseOffset: (seed % 97) * 0.13,
      isChild: pick.isChild,
      pelvisY,
      gentleScale,
      baseRoll: 0,
      idleModeTimer: 3.5 + (seed % 7) * 1.4,
      idleModeName: defaultClip || 'idle_breathe',
      mixerAccumDt: 0,
      morphSkipTick: seed % 4,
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

function setMorph(
  morphMeshes: RocketboxState['morphMeshes'],
  name: string,
  val: number
) {
  for (let i = 0; i < morphMeshes.length; i++) {
    const mm = morphMeshes[i];
    const idx = mm.dict[name];
    if (idx !== undefined) {
      mm.influences[idx] = val;
    }
  }
}

function switchRocketboxClip(
  rb: RocketboxState,
  targetName: string,
  timeScale = 1,
  fadeSec = 0.26
) {
  const next = rb.actions.get(targetName);
  if (!next) return;
  if (rb.activeClipName !== targetName) {
    const prev = rb.actions.get(rb.activeClipName);
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(timeScale).fadeIn(fadeSec).play();
    if (prev) {
      prev.fadeOut(fadeSec);
    }
    rb.activeClipName = targetName;
  } else {
    next.setEffectiveTimeScale(timeScale);
  }
}

function animateRocketboxHumanoid(
  rig: HumanoidRig,
  opts: Parameters<typeof animateHumanoid3D>[1]
) {
  const rb = rig.rbState!;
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
  const chairSitY = THREE.MathUtils.clamp(seatHeight - 0.445 * (rb.scaleY / 0.95), -0.04, 0.14);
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
  const crownY = rb.crownY || (rb.isChild ? 1.08 : 1.44);
  const effHeadLim = bedHeadLimitX ?? -0.838;
  const effFootLim = bedFootLimitX ?? 0.838;
  const effPillowX = bedPillowX ?? -0.66;
  const targetCrownX = isTiltTableBed
    ? effHeadLim + 0.06
    : Math.max(effHeadLim + 0.05, Math.min(effPillowX - 0.09, effFootLim - 1.24));
  const usableBedLen = Math.max(1.18, effFootLim - targetCrownX - 0.03);
  const heightExcess = Math.max(0, crownY - usableBedLen);
  // Geometric leg-arch shortening ΔL = 0.50 * crownY * (1 - cos(hipFlex)):
  // solves exact natural soft hip flexion needed so heels rest cleanly INSIDE the footboard!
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
      // ONE calm, flat, unified lying pose (lie_sleep) rotated smoothly around the patient's OWN spine axis!
      // Eliminates mid-roll clip swapping arcs, left-side +0.28 jumps, and restless floor-standup fidgeting.
      const bedClip = rb.actions.has('lie_sleep') ? 'lie_sleep' : 'bed_supine_idle';
      switchRocketboxClip(rb, bedClip, 0.06 + stimAmp * 0.08, 0.55);

      const mattressTopY = lyingHeight - 0.142;
      const mocapLieZ = 0.78 * rb.scaleY + targetCrownX;
      // Smooth pitch along bed axis so head rests on pillow & feet stay flush across supine, side-lying, and prone!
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
      // Dampen standing idle_breathe mocap sway while lying/rolling (tilt_table or early blend-in)
      const targetClip = lie > 0.28 ? 'idle_breathe' : 'sit_chair_idle';
      const clipName = rb.actions.has(targetClip) ? targetClip : 'idle_breathe';
      switchRocketboxClip(rb, clipName, lie > 0.28 ? 0.14 + stimAmp * 0.16 : 0.82, 0.44);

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
    } else if (isSpeaking && isFppSession && rb.actions.has('sit_talk')) {
      sitClip = 'sit_talk';
    } else if (isSpeaking && isFppSession && rb.actions.has('talk')) {
      sitClip = 'talk';
    } else if (handshakeBlend > 0.2 && rb.actions.has('wave')) {
      sitClip = 'wave';
    } else if (!rb.actions.has('sit_chair_idle')) {
      sitClip = 'idle_breathe';
    }
    switchRocketboxClip(rb, sitClip, activeBike ? 1.15 : isBedEdgeSit ? 0.86 : 0.92, 0.32);
    const bikeLean = activeBike ? 0.14 : isBedEdgeSit ? 0.045 : 0;
    const seatedShiftPitch = !activeBike && !isBedEdgeSit ? Math.sin(t * 0.55 + phaseOff) * 0.02 : 0;
    const seatedShiftRoll = !activeBike && !isBedEdgeSit ? Math.sin(t * 0.37 + phaseOff * 1.7) * 0.02 : 0;
    rig.bodyPivot.rotation.set(bikeLean + seatedShiftPitch, 0, seatedShiftRoll);
    rig.bodyPivot.position.set(0, chairSitY + rb.footLiftSmooth, 0);
  } else {
    const movingNow = wb > 0.12 || activeGait || activeParallelBars;
    if (movingNow) {
      // Use clean native Rocketbox walk/stroll clips (no forced retargeted walk_limp or walk_female quirks!).
      const effGait =
        activeParallelBars
          ? 'normal'
          : gaitProfile === 'normal' && age >= 60
            ? 'elderly'
            : gaitProfile;
      const useStroll =
        rb.actions.has('stroll') &&
        (effGait !== 'normal' || wb < 0.55 || vehDuck > 0.15);
      const clipName = useStroll ? 'stroll' : 'walk';
      let speedMul = Math.max(0.82, Math.min(1.18, wb));
      if (activeGait) {
        speedMul = 0.86;
      } else if (effGait === 'stroke') {
        speedMul = Math.max(0.60, Math.min(0.76, wb * 0.70));
      } else if (effGait === 'parkinson') {
        speedMul = Math.max(0.58, Math.min(0.74, wb * 0.68));
      } else if (effGait === 'limp') {
        speedMul = Math.max(0.68, Math.min(0.88, wb * 0.80));
      } else if (effGait === 'elderly') {
        speedMul = Math.max(0.72, Math.min(0.92, wb * 0.84));
      } else if (useStroll) {
        speedMul = Math.max(0.76, Math.min(1.06, wb * 0.94));
      }
      switchRocketboxClip(rb, clipName, speedMul, 0.28);
    } else if (activeWallBars && rb.actions.has('physio_stretch_full')) {
      switchRocketboxClip(rb, 'physio_stretch_full', 0.92, 0.36);
    } else if ((activePulley || activeBalance) && rb.actions.has('physio_rom_test')) {
      switchRocketboxClip(rb, 'physio_rom_test', 0.95, 0.36);
    } else if (isDrinking && rb.actions.has('drink')) {
      switchRocketboxClip(rb, 'drink', 1.0, 0.28);
    } else if (handshakeBlend > 0.18 && rb.actions.has('wave')) {
      switchRocketboxClip(rb, 'wave', 0.96, 0.22);
    } else if (isSpeaking && isFppSession && rb.actions.has('talk')) {
      switchRocketboxClip(rb, 'talk', 1.0, 0.26);
    } else if (vasPain >= 7 && !hasRelief && !isFppSession && rb.actions.has('idle_hurt')) {
      switchRocketboxClip(rb, 'idle_hurt', 0.92, 0.36);
    } else {
      // Natural idle cycling so waiting patients look around, breathe, shift weight, and occasionally yawn
      rb.idleModeTimer -= dt;
      if (rb.idleModeTimer <= 0) {
        const roll = seedHash(actorSeed + Math.floor(t * 7));
        if (roll % 4 === 0 && rb.actions.has('idle_look_around')) {
          rb.idleModeName = 'idle_look_around';
          rb.idleModeTimer = 3.8 + (roll % 3);
        } else if (roll % 11 === 0 && !isFppSession && rb.actions.has('yawn')) {
          rb.idleModeName = 'yawn';
          rb.idleModeTimer = 3.2;
        } else if (roll % 2 === 0 && rb.actions.has('idle')) {
          rb.idleModeName = 'idle';
          rb.idleModeTimer = 4.2 + (roll % 5);
        } else {
          rb.idleModeName = 'idle_breathe';
          rb.idleModeTimer = 4.8 + (roll % 4);
        }
      }
      const idleClip = rb.actions.has(rb.idleModeName) ? rb.idleModeName : 'idle_breathe';
      switchRocketboxClip(rb, idleClip, 0.92, 0.36);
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
      stairBob + duckDrop + gaitDipY + rb.footLiftSmooth,
      0
    );
  }

  // Throttle idle/seated background character skeletal updates on mobile (~18 Hz) while keeping walking/FPP/rolling at full rate
  const isActivelyPosturing =
    (lie > 0.02 && lie < 0.98) || Math.abs(bedRollDelta) > 0.03;
  const isHighPriorityActor =
    isFppSession ||
    isSelected ||
    isActivelyPosturing ||
    wb > 0.12 ||
    activeGait ||
    activeParallelBars ||
    activeBike ||
    handshakeBlend > 0.05 ||
    stimAmp > 0.08 ||
    vehDuck > 0.05;
  rb.mixerAccumDt += dt;
  const minMixerInterval = humanoidMobileMode && !isHighPriorityActor ? 0.055 : 0;
  if (rb.mixerAccumDt >= minMixerInterval) {
    rb.mixer.update(Math.min(0.12, rb.mixerAccumDt));
    rb.mixerAccumDt = 0;

    // Bulletproof real-time anti-sink sole guard: guarantees feet ALWAYS rest ON or ABOVE the floor tile!
    if (lie <= 0.04 && vehDuck < 0.08 && !isBedEdgeSit) {
      const fLBone = rig.bones?.FootL?.bone;
      const fRBone = rig.bones?.FootR?.bone;
      if (fLBone && fRBone) {
        rig.root.updateMatrixWorld(false);
        fLBone.updateWorldMatrix(true, false);
        fRBone.updateWorldMatrix(true, false);
        const fLWorldY = fLBone.matrixWorld.elements[13];
        const fRWorldY = fRBone.matrixWorld.elements[13];
        const minAnkleLocalY = Math.min(fLWorldY, fRWorldY) - rig.root.position.y;
        const soleClearance = minAnkleLocalY - rb.soleOffset * rb.scaleY;
        const currentShift = rb.footLiftSmooth;
        const rawSoleUnshifted = soleClearance - currentShift;
        let targetLift = 0;
        if (rawSoleUnshifted < 0.008) {
          targetLift = Math.min(0.22, 0.008 - rawSoleUnshifted);
        } else if (sit < 0.25 && wb < 0.12 && rawSoleUnshifted > 0.032) {
          targetLift = -Math.min(0.05, rawSoleUnshifted - 0.012);
        }
        rb.footLiftSmooth = THREE.MathUtils.damp(
          rb.footLiftSmooth,
          targetLift,
          targetLift > rb.footLiftSmooth ? 22.0 : 12.0,
          dt
        );
        if (sit > 0.35) {
          rig.bodyPivot.position.y = chairSitY + rb.footLiftSmooth;
        } else {
          rig.bodyPivot.position.y =
            (wb > 0.12 && Math.abs(opts.stairClimb ?? 0) > 0.08
              ? Math.abs(Math.sin(opts.walkPhase ?? t * 4.2)) * 0.026 * Math.min(1, Math.abs(opts.stairClimb ?? 0))
              : 0) + rb.footLiftSmooth;
        }
      }
    } else if (vehDuck >= 0.08 || lie > 0.04 || isBedEdgeSit) {
      rb.footLiftSmooth = THREE.MathUtils.damp(rb.footLiftSmooth, 0, 12.0, dt);
    }
  }

  const rotateBoneWorldAxis = (
    bone: THREE.Object3D | undefined,
    axisX: number,
    axisY: number,
    axisZ: number,
    angle: number
  ) => {
    if (!bone || !bone.parent || Math.abs(angle) < 1e-4) return;
    _localRight.set(axisX, axisY, axisZ).normalize();
    _deltaQ.setFromAxisAngle(_localRight, angle);
    bone.parent.getWorldQuaternion(_parentWorldQ);
    bone.getWorldQuaternion(_headWorldQ);
    _headWorldQ.premultiply(_deltaQ);
    bone.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
    bone.updateWorldMatrix(false, true);
  };

  // Helper that rotates in the actor's bodyPivot-aligned anatomical frame so every joint bend
  // works identically whether standing, seated, reclining, supine, side-lying, tilted, or prone!
  const rotateBonePivotAxis = (
    bone: THREE.Object3D | undefined,
    axis: THREE.Vector3,
    angle: number
  ) => {
    if (!bone || !bone.parent || Math.abs(angle) < 1e-4) return;
    _deltaQ.setFromAxisAngle(axis, angle);
    bone.parent.getWorldQuaternion(_parentWorldQ);
    bone.getWorldQuaternion(_headWorldQ);
    _headWorldQ.premultiply(_deltaQ);
    bone.quaternion.copy(_parentWorldQ.invert()).multiply(_headWorldQ);
    bone.updateWorldMatrix(false, true);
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

  // === HUMAN BIOMECHANICAL POSTURE SOLVER (fallback when real mocap lying clip isn't active + modest neat sitting) ===
  if ((!usingRealMocapLying && lie > 0.02) || (sit > 0.35 && !activeBike)) {
    rig.root.updateMatrixWorld(true);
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

      // Active human roll intensity (0 when settled, ~1 while actively turning on the bed!)
      const rollSign = Math.abs(bedRollDelta) > 0.02 ? Math.sign(bedRollDelta) : 0;
      const rollAct = THREE.MathUtils.clamp(Math.abs(bedRollDelta) / 0.55, 0, 1) * (lieSmooth > 0.72 ? 1 : 0);

      // 1. Spine/chest lead-twist during rolling + natural chest breathing
      if (rollAct > 0.02) {
        rotateBonePivotAxis(spineBone, _pivotUp, rollSign * 0.14 * rollAct);
        rotateBonePivotAxis(chestBone, _pivotUp, rollSign * 0.22 * rollAct);
      }
      const lieBreath = Math.sin(t * 1.85 + phaseOff);
      rotateBonePivotAxis(chestBone, _pivotRight, -0.028 * lieBreath * settledLie);
      // Slight chin tuck during reclining/sitting-up so head never flops back unnaturally
      if (transferBell > 0.02) {
        rotateBonePivotAxis(spineBone, _pivotRight, 0.14 * transferBell);
        rotateBonePivotAxis(chestBone, _pivotRight, 0.12 * transferBell);
      }

      // 2. Legs & knees — NEVER stiff mannequin sticks, NEVER poking through footboard!
      // Supine: adaptive soft comfort knee bend keeping heels strictly inside bed footboard
      // Side-lying: cozy asymmetric recovery tuck (top leg bent deeper than bottom leg!)
      // Prone: neatly together with gentle soft knee flex lifting toes slightly off footboard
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

      // Active roll push-off leg bends (top leg bends & pushes off naturally while turning!)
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

      // Close thighs gently together (especially modest for female/abaya outfits!)
      const legAdduct = (rb.isFemale ? 0.11 : 0.075) * (0.45 + 0.55 * Math.max(sideTot, proneWt));
      rotateBonePivotAxis(uLegL, _pivotRight, -hipL);
      rotateBonePivotAxis(uLegR, _pivotRight, -hipR);
      rotateBonePivotAxis(uLegL, _pivotFwd, -legAdduct);
      rotateBonePivotAxis(uLegR, _pivotFwd, legAdduct);
      rotateBonePivotAxis(lLegL, _pivotRight, kneeL);
      rotateBonePivotAxis(lLegR, _pivotRight, kneeR);

      // Gentle ankle relaxation on bed (keeps feet natural, not stiff rigid planks)
      const footRelax = supineWt * 0.14 + proneWt * 0.26;
      rotateBonePivotAxis(footL, _pivotRight, footRelax);
      rotateBonePivotAxis(footR, _pivotRight, footRelax);

      // 3. Arms — brace behind/beside hips during transfer, rest naturally when settled, reach across while rolling!
      if (transferBell > 0.04) {
        // Plant both hands beside hips for support while easing back or pushing up
        rotateBonePivotAxis(uArmL, _pivotRight, 0.26 * transferBell);
        rotateBonePivotAxis(uArmR, _pivotRight, 0.26 * transferBell);
        rotateBonePivotAxis(uArmL, _pivotFwd, 0.18 * transferBell);
        rotateBonePivotAxis(uArmR, _pivotFwd, -0.18 * transferBell);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.48 * transferBell);
        rotateBonePivotAxis(lArmR, _pivotRight, -0.48 * transferBell);
      }
      if (supineWt > 0.04) {
        // Relaxed arms resting lightly beside torso / lower ribs with soft elbow bend (never hanging off bed!)
        rotateBonePivotAxis(uArmL, _pivotFwd, 0.07 * supineWt);
        rotateBonePivotAxis(uArmR, _pivotFwd, -0.07 * supineWt);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.18 * supineWt);
        rotateBonePivotAxis(uArmR, _pivotRight, -0.18 * supineWt);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.42 * supineWt);
        rotateBonePivotAxis(lArmR, _pivotRight, -0.42 * supineWt);
        // Subtle inward hand rest toward abdomen for comfort
        rotateBonePivotAxis(lArmL, _pivotUp, -0.22 * supineWt);
        rotateBonePivotAxis(lArmR, _pivotUp, 0.22 * supineWt);
      }
      if (proneWt > 0.04) {
        // Prone arms comfortably bent forward cradling sides of head/pillow (NOT stabbing into bed!)
        rotateBonePivotAxis(uArmL, _pivotFwd, 0.72 * proneWt);
        rotateBonePivotAxis(uArmR, _pivotFwd, -0.72 * proneWt);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.82 * proneWt);
        rotateBonePivotAxis(uArmR, _pivotRight, -0.82 * proneWt);
        rotateBonePivotAxis(lArmL, _pivotRight, -1.12 * proneWt);
        rotateBonePivotAxis(lArmR, _pivotRight, -1.12 * proneWt);
      }
      if (sideTot > 0.04) {
        // Recovery side-lying: bottom arm tucked gently near pillow, top arm draped across waist/chest
        const topIsL = sideR > sideL;
        const botArmU = topIsL ? rUpperArm : lUpperArm;
        const botArmL = topIsL ? rForearm : lForearm;
        const topArmU = topIsL ? lUpperArm : rUpperArm;
        const topArmL = topIsL ? lForearm : rForearm;
        const topDir = topIsL ? 1 : -1;
        rotateBonePivotAxis(botArmU, _pivotRight, -0.58 * sideTot);
        rotateBonePivotAxis(botArmU, _pivotFwd, -topDir * 0.12 * sideTot);
        rotateBonePivotAxis(botArmL, _pivotRight, -0.92 * sideTot);
        rotateBonePivotAxis(topArmU, _pivotRight, -0.46 * sideTot);
        rotateBonePivotAxis(topArmU, _pivotFwd, -topDir * 0.24 * sideTot);
        rotateBonePivotAxis(topArmL, _pivotRight, -1.04 * sideTot);
      }
      if (rollAct > 0.04) {
        // Opposite arm reaches forward across chest initiating the roll naturally!
        const reachArmU = rollSign < 0 ? lUpperArm : rUpperArm;
        const reachArmL = rollSign < 0 ? lForearm : rForearm;
        const rDir = rollSign < 0 ? -1 : 1;
        rotateBonePivotAxis(reachArmU, _pivotRight, -0.78 * rollAct);
        rotateBonePivotAxis(reachArmU, _pivotFwd, rDir * 0.42 * rollAct);
        rotateBonePivotAxis(reachArmL, _pivotRight, -0.68 * rollAct);
      }
    } else if (sit > 0.35 && !activeBike) {
      // Natural modest seated leg alignment (closes splayed legs cleanly on chairs, desk & bed edge!)
      const seatAdduct = rb.isFemale ? 0.12 : 0.075;
      rotateBonePivotAxis(uLegL, _pivotFwd, -seatAdduct);
      rotateBonePivotAxis(uLegR, _pivotFwd, seatAdduct);
      // Slight relaxed lap rest for hands when sitting calmly (not typing, writing, or shaking hands)
      const calmSit =
        seatedActivity !== 'typing' &&
        seatedActivity !== 'writing' &&
        handshakeBlend < 0.15;
      if (calmSit) {
        rotateBonePivotAxis(uArmL, _pivotRight, -0.22);
        rotateBonePivotAxis(uArmR, _pivotRight, -0.22);
        rotateBonePivotAxis(uArmL, _pivotFwd, -0.06);
        rotateBonePivotAxis(uArmR, _pivotFwd, 0.06);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.34);
        rotateBonePivotAxis(lArmR, _pivotRight, -0.34);
      }
    }
  }

  // Subtle calm clinical gait & gentle lying breathing overlays on top of native Rocketbox clips
  if (usingRealMocapLying && lie > 0.28) {
    rig.root.updateMatrixWorld(true);
    rig.bodyPivot.getWorldQuaternion(_pivotWorldQ);
    _pivotRight.set(1, 0, 0).applyQuaternion(_pivotWorldQ).normalize();
    const calmBreath = Math.sin(t * 1.45 + phaseOff);
    rotateBonePivotAxis(chestBone, _pivotRight, -0.015 * calmBreath * lieSmooth);
  } else if (lie <= 0.02 && sit <= 0.35 && (wb > 0.12 || activeGait) && !activeParallelBars) {
    const effGaitLimb =
      gaitProfile === 'normal' && age >= 60 ? 'elderly' : gaitProfile;
    if (effGaitLimb !== 'normal') {
      rig.root.updateMatrixWorld(true);
      rig.bodyPivot.getWorldQuaternion(_pivotWorldQ);
      _pivotRight.set(1, 0, 0).applyQuaternion(_pivotWorldQ).normalize();
      _pivotFwd.set(0, 0, 1).applyQuaternion(_pivotWorldQ).normalize();
      const wp = opts.walkPhase ?? t * 4.2;
      if (effGaitLimb === 'stroke') {
        // Left-sided hemiparetic synergy: flexed left elbow held near trunk + mild left-leg circumduction
        rotateBonePivotAxis(uArmL, _pivotFwd, -0.14 * wb);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.18 * wb);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.88 * wb);
        const swingL = Math.max(0, Math.sin(wp + Math.PI));
        rotateBonePivotAxis(uLegL, _pivotFwd, -0.12 * swingL * wb);
      } else if (effGaitLimb === 'parkinson') {
        // Subtle stooped trunk & mildly flexed elbows
        rotateBonePivotAxis(spineBone, _pivotRight, 0.07 * wb);
        rotateBonePivotAxis(uArmL, _pivotRight, -0.18 * wb);
        rotateBonePivotAxis(uArmR, _pivotRight, -0.18 * wb);
        rotateBonePivotAxis(lArmL, _pivotRight, -0.44 * wb);
        rotateBonePivotAxis(lArmR, _pivotRight, -0.44 * wb);
      } else if (effGaitLimb === 'elderly') {
        rotateBonePivotAxis(spineBone, _pivotRight, 0.045 * wb);
      } else if (effGaitLimb === 'limp') {
        // Mild guarded limp on affected leg
        const painSwing = Math.max(0, Math.sin(wp));
        rotateBonePivotAxis(spineBone, _pivotFwd, 0.04 * painSwing * wb);
      }
    }
  }

  // Realistic world-axis hand props & articulated drinking / typing / file-carrying on Rocketbox rigs
  const activeDrinkRb = isDrinking && sit < 0.25 && lie < 0.05 && drinkStage !== 'none';
  const showPickFile = pickingFile && pickElapsedMs >= 500;
  const showPlaceFile = placingFile && placeElapsedMs < 520 && holdingFile;
  const activeFileRb =
    !activeDrinkRb &&
    sit < 0.25 &&
    lie < 0.05 &&
    (showPickFile || showPlaceFile || (holdingFile && !pickingFile && !placingFile));

  if (rig.handCup) {
    // During 'filling' (0..1240ms) the cup sits on the drip tray under the spout; once full (~1240ms)
    // the drinker grasps the cup in hand, lifts it to mouth to sip, drains water, then returns it!
    const inHandNow =
      activeDrinkRb && (drinkStage !== 'filling' || drinkElapsedMs >= 1200);
    rig.handCup.visible = inHandNow;
  }
  if (rig.handFile) {
    rig.handFile.visible = activeFileRb;
  }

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
      rig.handCup.position.add(_tmpVec.multiplyScalar(0.35));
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
      rig.handFile.position.set(0.01, -0.02, 0.04);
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

  // Layer ARKit facial blendshapes (skip heavy per-vertex morph math for distant/background actors on mobile)
  const updateMorphs =
    rb.morphMeshes.length > 0 &&
    (!humanoidMobileMode || isFppSession || isSelected || isSpeaking || handshakeBlend > 0.05 || stimAmp > 0.1);
  if (updateMorphs) {
    rb.morphSkipTick = (rb.morphSkipTick + 1) & 3;
    const doMorphNow = isFppSession || isSpeaking || !humanoidMobileMode || rb.morphSkipTick === 0;
    if (doMorphNow) {
      const blinkCycle = (t * 0.38 + phaseOff * 1.9) % 1;
      const blinkVal =
        blinkCycle > 0.94 && blinkCycle < 0.985
          ? Math.sin(((blinkCycle - 0.94) / 0.045) * Math.PI)
          : 0;
      const discomfort =
        Math.min(1, vasPain / 10) * (hasRelief ? 0.22 : 0.68) + stimAmp * 0.42;
      const smileVal = THREE.MathUtils.clamp(
        handshakeSmile * 0.9 + (hasRelief ? 0.26 : 0) - discomfort * 0.28,
        0,
        0.95
      );
      const frownVal = THREE.MathUtils.clamp(discomfort * 0.62 - handshakeSmile * 0.45, 0, 0.78);
      const talkOpen = isSpeaking
        ? Math.max(0, Math.sin(t * 13.5 + phaseOff)) * 0.42
        : 0;

      setMorph(rb.morphMeshes, 'AK_09_EyeBlinkLeft', blinkVal);
      setMorph(rb.morphMeshes, 'AK_10_EyeBlinkRight', blinkVal);
      setMorph(rb.morphMeshes, 'AK_44_MouthSmileLeft', smileVal);
      setMorph(rb.morphMeshes, 'AK_45_MouthSmileRight', smileVal);
      setMorph(rb.morphMeshes, 'AK_01_BrowDownLeft', frownVal * 0.78);
      setMorph(rb.morphMeshes, 'AK_02_BrowDownRight', frownVal * 0.78);
      setMorph(rb.morphMeshes, 'AK_30_MouthFrownLeft', frownVal * 0.65);
      setMorph(rb.morphMeshes, 'AK_31_MouthFrownRight', frownVal * 0.65);
      setMorph(rb.morphMeshes, 'AK_25_JawOpen', talkOpen);
      setMorph(rb.morphMeshes, 'AA_VI_10_aa', talkOpen * 0.7);
    }
  }

  // Natural axis-agnostic head posture & eye-contact layered cleanly on top of Bip01 bones
  const headRef = rig.bones?.Head?.bone;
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
      const eyeY = _tmpVec.y + (rb.isChild ? 0.96 : sit > 0.35 ? 1.12 : 1.38);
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
    } else if (lie < 0.15 && !isFppSession && !isDrinking) {
      // Spontaneous subtle head look-around so waiting/seated/standing patients feel naturally aware
      const lookYaw =
        Math.sin(t * 0.42 + phaseOff) * 0.24 + Math.sin(t * 0.17 + phaseOff * 2.1) * 0.14;
      const lookPitch = Math.sin(t * 0.29 + phaseOff * 1.4) * 0.07;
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

  // Two-way real-time GRAVITY + Mattress/Backrest/Pillow Contact Solver (runs AFTER clips, rolls & head turns!):
  // Exact single-source-of-truth physics: lifts UP if sinking AND pulls DOWN by gravity if floating/flying!
  if (lie > 0.28 && !isTiltTableBed) {
    rig.root.updateMatrixWorld(true);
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

    const contactBones: Array<{ bone: THREE.Object3D | undefined; r: number }> = [
      { bone: headRef, r: (proneBlend > 0.4 ? 0.088 : 0.095) * rb.scaleY },
      { bone: rig.bones?.Chest?.bone, r: 0.088 * rb.scaleXZ },
      { bone: rig.bones?.Hips?.bone, r: 0.088 * rb.scaleXZ },
      { bone: rig.bones?.UpperArmL?.bone, r: 0.065 * rb.scaleXZ },
      { bone: rig.bones?.UpperArmR?.bone, r: 0.065 * rb.scaleXZ },
      { bone: rig.bones?.FootL?.bone, r: 0.045 * rb.scaleY },
      { bone: rig.bones?.FootR?.bone, r: 0.045 * rb.scaleY },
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
      const exactDeltaY = THREE.MathUtils.clamp(-minGap, -0.38, 0.38);
      const gravWeight = smoothstep01(THREE.MathUtils.clamp((lie - 0.28) / 0.42, 0, 1));
      rb.bedGravityY = exactDeltaY;
      rig.bodyPivot.position.y += exactDeltaY * gravWeight;
    }
  } else {
    rb.bedGravityY = 0;
  }
}

function seedHash(n: number): number {
  const x = Math.sin(Math.abs(n) * 12.9898 + 78.233) * 43758.5453;
  return Math.floor((x - Math.floor(x)) * 1000);
}

export function createHumanoid3D(appearance: HumanoidAppearance): HumanoidRig {
  // Prefer rigged Microsoft Rocketbox GLB avatars when loaded!
  const rbRig = createRocketboxHumanoidRig(appearance);
  if (rbRig) {
    return rbRig;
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

  if (rig.isSkinnedGlb && rig.rbState) {
    animateRocketboxHumanoid(rig, opts);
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
  if (rig.rbState) {
    rig.rbState.mixer.stopAllAction();
    rig.rbState.mixer.uncacheRoot(rig.rbState.mixer.getRoot());
  }
  const mats = rig.root.userData.ownedMats as THREE.Material[] | undefined;
  if (mats) {
    for (let i = 0; i < mats.length; i++) {
      mats[i].dispose();
    }
  }
}
