import * as THREE from 'three';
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

interface MorphMeshRef {
  mesh: THREE.SkinnedMesh;
  dict: Record<string, number>;
}

type FppFocusMode =
  | 'therapist'
  | 'room_scan'
  | 'probe_watch'
  | 'pain_check'
  | 'thoughtful_away'
  | 'calm_rest';

interface RealisticFppBehaviorState {
  lastTimeSec: number;
  focusMode: FppFocusMode;
  nextModeAt: number;
  modeYaw: number;
  modePitch: number;
  modeRoll: number;
  nextGlanceAt: number;
  glanceUntil: number;
  glanceYaw: number;
  glancePitch: number;
  nextSaccadeAt: number;
  sacYaw: number;
  sacPitch: number;
  nextNodAt: number;
  nodUntil: number;
  nodStrength: number;
  nextSighAt: number;
  sighUntil: number;
  breathPhase: number;
  nextShiftAt: number;
  shiftUntil: number;
  shiftLean: number;
  shiftTurn: number;
  shiftArmR: number;
  shiftArmL: number;
  shiftElbowR: number;
  shiftKnee: number;
  nextHalfBlinkAt: number;
  halfBlinkUntil: number;
  nextLipPressAt: number;
  lipPressUntil: number;
  curHeadYaw: number;
  curHeadPitch: number;
  curHeadRoll: number;
  curEyeYaw: number;
  curEyePitch: number;
  curGestureAmp: number;
  curLean: number;
  curTurn: number;
  curArmR: number;
  curArmL: number;
  curElbowR: number;
  curKnee: number;
}

interface HumanoidStimState {
  lastTimeSec: number;
  level: number;
  spike: number;
  pulse: number;
  squirmPhase: number;
  sideDir: number;
}

export interface HumanoidRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  selectRing: THREE.Mesh;
  hitMesh: THREE.Mesh;
  handCup?: THREE.Group;
  handFile?: THREE.Group;
  orthosisMesh?: THREE.Object3D;
  mobilityAidGroup?: THREE.Object3D;
  blinkLids?: [THREE.Mesh, THREE.Mesh];
  brows?: [THREE.Mesh, THREE.Mesh];
  mouthLower?: THREE.Mesh;
  mouthSeam?: THREE.Mesh;
  eyePivots?: [THREE.Group, THREE.Group];
  niqabVeil?: THREE.Object3D;
  isSkinnedGlb: boolean;
  isRealisticScan?: boolean;
  isRocketboxScan?: boolean;
  morphMeshes?: MorphMeshRef[];
  smoothedMorphs?: Record<string, number>;
  hasActiveMorphs?: boolean;
  fppBehavior?: RealisticFppBehaviorState;
  stimState?: HumanoidStimState;
  hipHeight?: number;
  heightScale?: number;
  bones?: Record<string, SkinnedBoneRef>;
  smoothedSeated?: {
    torsoX: number;
    torsoY: number;
    torsoZ: number;
    chestX: number;
    armLSwing: number;
    armRSwing: number;
    armLAdduct: number;
    armRAdduct: number;
    elbowL: number;
    elbowR: number;
    lookYaw: number;
    lookPitch: number;
    init: boolean;
  };
}

let cachedIrisTex: THREE.CanvasTexture | null = null;
function getIrisTexture(): THREE.CanvasTexture {
  if (cachedIrisTex) return cachedIrisTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const cx = 128;
  const cy = 128;
  const r = 124;

  ctx.clearRect(0, 0, 256, 256);

  // Outer limbal ring + base dark warm hazel-brown iris
  const baseGrad = ctx.createRadialGradient(cx, cy, r * 0.28, cx, cy, r);
  baseGrad.addColorStop(0, '#5a361d');
  baseGrad.addColorStop(0.32, '#4d2c18');
  baseGrad.addColorStop(0.74, '#321b0f');
  baseGrad.addColorStop(0.92, '#1d100a');
  baseGrad.addColorStop(1, '#140b07');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Organic radial iris stroma fibers
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2 + Math.sin(i * 3.7) * 0.04;
    const innerR = r * (0.34 + (i % 5) * 0.025);
    const outerR = r * (0.86 + ((i * 7) % 4) * 0.022);
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(138, 89, 50, 0.34)' : i % 2 === 0 ? 'rgba(92, 54, 28, 0.38)' : 'rgba(34, 18, 10, 0.42)';
    ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
    ctx.lineTo(cx + Math.cos(a + 0.02) * outerR, cy + Math.sin(a + 0.02) * outerR);
    ctx.stroke();
  }

  // Subtle warm collarette ring around pupil
  ctx.strokeStyle = 'rgba(148, 96, 52, 0.36)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
  ctx.stroke();

  // Deep natural pupil with soft anti-aliased edge
  const pupilGrad = ctx.createRadialGradient(cx, cy, r * 0.24, cx, cy, r * 0.34);
  pupilGrad.addColorStop(0, '#070606');
  pupilGrad.addColorStop(0.84, '#090707');
  pupilGrad.addColorStop(1, 'rgba(9, 7, 7, 0)');
  ctx.fillStyle = pupilGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedIrisTex = tex;
  return tex;
}

let sharedGeomPool: {
  contactShadowPlane: THREE.PlaneGeometry;
  selectRing: THREE.RingGeometry;
  hitCyl: THREE.CylinderGeometry;
  sclera: THREE.SphereGeometry;
  iris: THREE.CircleGeometry;
  catchlight: THREE.SphereGeometry;
  blinkLid: THREE.SphereGeometry;
  upperLid: THREE.TorusGeometry;
  lowerLid: THREE.TorusGeometry;
  lashFemale: THREE.TorusGeometry;
  lashMale: THREE.TorusGeometry;
  browFemaleL: THREE.TubeGeometry;
  browFemaleR: THREE.TubeGeometry;
  browMaleL: THREE.TubeGeometry;
  browMaleR: THREE.TubeGeometry;
  nostril: THREE.SphereGeometry;
  cupBody: THREE.CylinderGeometry;
  cupRim: THREE.TorusGeometry;
  cupWater: THREE.CylinderGeometry;
  folderCover: THREE.BoxGeometry;
  folderPages: THREE.BoxGeometry;
  folderTab: THREE.BoxGeometry;
  badgeCard: THREE.BoxGeometry;
  badgeClip: THREE.BoxGeometry;
  pocketPen: THREE.CylinderGeometry;
  buttonCyl: THREE.CylinderGeometry;
  beltStrap: THREE.CylinderGeometry;
  beltBuckle: THREE.BoxGeometry;
  watchStrap: THREE.TorusGeometry;
  watchFace: THREE.CylinderGeometry;
  glassRim: THREE.TorusGeometry;
  glassRimSquare: THREE.ExtrudeGeometry;
  glassHalfRim: THREE.TorusGeometry;
  glassLens: THREE.CircleGeometry;
  glassLensSquare: THREE.ShapeGeometry;
  glassArm: THREE.BoxGeometry;
  glassBridge: THREE.BoxGeometry;
  taqiyahSide: THREE.CylinderGeometry;
  taqiyahTop: THREE.SphereGeometry;
  capCrown: THREE.SphereGeometry;
  capBrim: THREE.CylinderGeometry;
  mustacheTube: THREE.TubeGeometry;
  goateeChin: THREE.SphereGeometry;
  kneeBraceCyl: THREE.CylinderGeometry;
  kneeBraceTrim: THREE.TorusGeometry;
  ankleBraceCyl: THREE.CylinderGeometry;
  wristSplintCyl: THREE.CylinderGeometry;
  cervicalCollarCyl: THREE.CylinderGeometry;
  kinesioStrip: THREE.BoxGeometry;
  caneShaft: THREE.CylinderGeometry;
  caneHandle: THREE.TorusGeometry;
  caneTip: THREE.CylinderGeometry;
} | null = null;

function getSharedHumanoidGeoms() {
  if (sharedGeomPool) return sharedGeomPool;
  const makeBrowTube = (side: -1 | 1, isFem: boolean) => {
    const ex = isFem ? 0.0462 : 0.0443;
    const by = isFem ? 0.1165 : 0.1202;
    const bz = isFem ? 0.1605 : 0.1592;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (ex - 0.017), by - 0.001, bz + 0.002),
      new THREE.Vector3(side * ex, by + (isFem ? 0.0040 : 0.0020), bz + 0.003),
      new THREE.Vector3(side * (ex + 0.018), by - 0.0022, bz - 0.005),
    ]);
    return new THREE.TubeGeometry(curve, 12, isFem ? 0.0028 : 0.0038, 8, false);
  };

  // Rectangular eyeglass frame + lens shape (shared once across all characters)
  const makeRoundedRectShape = (hw: number, hh: number, r: number) => {
    const s = new THREE.Shape();
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return s;
  };
  const sqOuter = makeRoundedRectShape(0.022, 0.0155, 0.005);
  const sqInner = makeRoundedRectShape(0.018, 0.012, 0.0035);
  sqOuter.holes.push(sqInner);
  const glassRimSquare = new THREE.ExtrudeGeometry(sqOuter, {
    depth: 0.004,
    bevelEnabled: false,
    curveSegments: 4,
  });
  glassRimSquare.translate(0, 0, -0.002);
  const glassLensSquare = new THREE.ShapeGeometry(sqInner, 4);

  const stacheCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.024, -0.003, -0.004),
    new THREE.Vector3(-0.011, 0.002, 0.002),
    new THREE.Vector3(0, 0.001, 0.003),
    new THREE.Vector3(0.011, 0.002, 0.002),
    new THREE.Vector3(0.024, -0.003, -0.004),
  ]);

  sharedGeomPool = {
    contactShadowPlane: new THREE.PlaneGeometry(0.68, 0.68),
    selectRing: new THREE.RingGeometry(0.25, 0.32, 24),
    hitCyl: new THREE.CylinderGeometry(0.3, 0.3, 1.15, 10),
    sclera: new THREE.SphereGeometry(0.0136, 18, 14),
    iris: new THREE.CircleGeometry(0.0074, 24),
    catchlight: new THREE.SphereGeometry(0.0013, 6, 6),
    blinkLid: new THREE.SphereGeometry(0.0143, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    upperLid: new THREE.TorusGeometry(0.0134, 0.0028, 8, 18, Math.PI * 0.92),
    lowerLid: new THREE.TorusGeometry(0.0130, 0.0018, 8, 16, Math.PI * 0.84),
    lashFemale: new THREE.TorusGeometry(0.0132, 0.0020, 8, 16, Math.PI * 0.88),
    lashMale: new THREE.TorusGeometry(0.0132, 0.0013, 8, 16, Math.PI * 0.88),
    browFemaleL: makeBrowTube(-1, true),
    browFemaleR: makeBrowTube(1, true),
    browMaleL: makeBrowTube(-1, false),
    browMaleR: makeBrowTube(1, false),
    nostril: new THREE.SphereGeometry(0.0025, 8, 6),
    cupBody: new THREE.CylinderGeometry(0.036, 0.025, 0.085, 16),
    cupRim: new THREE.TorusGeometry(0.036, 0.004, 8, 18),
    cupWater: new THREE.CylinderGeometry(0.032, 0.029, 0.016, 16),
    folderCover: new THREE.BoxGeometry(0.21, 0.016, 0.27),
    folderPages: new THREE.BoxGeometry(0.185, 0.01, 0.245),
    folderTab: new THREE.BoxGeometry(0.06, 0.018, 0.028),
    badgeCard: new THREE.BoxGeometry(0.042, 0.054, 0.006),
    badgeClip: new THREE.BoxGeometry(0.018, 0.010, 0.009),
    pocketPen: new THREE.CylinderGeometry(0.0042, 0.0042, 0.046, 8),
    buttonCyl: new THREE.CylinderGeometry(0.0054, 0.0054, 0.005, 10),
    beltStrap: new THREE.CylinderGeometry(0.154, 0.156, 0.030, 24),
    beltBuckle: new THREE.BoxGeometry(0.034, 0.034, 0.010),
    watchStrap: new THREE.TorusGeometry(0.036, 0.007, 10, 20),
    watchFace: new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16),
    glassRim: new THREE.TorusGeometry(0.020, 0.0030, 8, 20),
    glassRimSquare,
    glassHalfRim: new THREE.TorusGeometry(0.020, 0.0032, 8, 16, Math.PI * 1.04),
    glassLens: new THREE.CircleGeometry(0.019, 16),
    glassLensSquare,
    glassArm: new THREE.BoxGeometry(0.004, 0.004, 0.105),
    glassBridge: new THREE.BoxGeometry(0.022, 0.004, 0.004),
    taqiyahSide: new THREE.CylinderGeometry(0.108, 0.112, 0.055, 22),
    taqiyahTop: new THREE.SphereGeometry(0.108, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    capCrown: new THREE.SphereGeometry(0.114, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    capBrim: new THREE.CylinderGeometry(0.118, 0.122, 0.012, 18, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
    mustacheTube: new THREE.TubeGeometry(stacheCurve, 12, 0.0048, 7, false),
    goateeChin: new THREE.SphereGeometry(0.032, 12, 10),
    kneeBraceCyl: new THREE.CylinderGeometry(0.064, 0.058, 0.155, 16, 1, true),
    kneeBraceTrim: new THREE.TorusGeometry(0.063, 0.005, 8, 18),
    ankleBraceCyl: new THREE.CylinderGeometry(0.044, 0.048, 0.095, 14, 1, true),
    wristSplintCyl: new THREE.CylinderGeometry(0.038, 0.034, 0.105, 14, 1, true),
    cervicalCollarCyl: new THREE.CylinderGeometry(0.066, 0.072, 0.078, 18),
    kinesioStrip: new THREE.BoxGeometry(0.016, 0.11, 0.005),
    caneShaft: new THREE.CylinderGeometry(0.011, 0.009, 1.0, 10),
    caneHandle: new THREE.TorusGeometry(0.036, 0.011, 8, 14, Math.PI * 1.15),
    caneTip: new THREE.CylinderGeometry(0.014, 0.016, 0.032, 10),
  };
  return sharedGeomPool;
}

let sharedFixedMats: {
  selectRing: THREE.MeshBasicMaterial;
  hitInvisible: THREE.MeshBasicMaterial;
  invisibleMat: THREE.MeshStandardMaterial;
  sclera: THREE.MeshStandardMaterial;
  iris: THREE.MeshStandardMaterial;
  catchlight: THREE.MeshBasicMaterial;
  lash: THREE.MeshStandardMaterial;
  cupBody: THREE.MeshStandardMaterial;
  cupRim: THREE.MeshStandardMaterial;
  cupWater: THREE.MeshStandardMaterial;
  folderCover: THREE.MeshStandardMaterial;
  folderPages: THREE.MeshStandardMaterial;
  folderTab: THREE.MeshStandardMaterial;
  badgeCard: THREE.MeshStandardMaterial;
  lanyardBlue: THREE.MeshStandardMaterial;
  glassLens: THREE.MeshStandardMaterial;
  sunglassLens: THREE.MeshStandardMaterial;
  neopreneDark: THREE.MeshStandardMaterial;
  neopreneTrim: THREE.MeshStandardMaterial;
  foamCollar: THREE.MeshStandardMaterial;
  kinesioBlue: THREE.MeshStandardMaterial;
  caneShaftMat: THREE.MeshStandardMaterial;
  caneHandleMat: THREE.MeshStandardMaterial;
  caneTipMat: THREE.MeshStandardMaterial;
} | null = null;

function getSharedFixedMats() {
  if (sharedFixedMats) return sharedFixedMats;
  const invis = new THREE.MeshBasicMaterial({ visible: false }) as unknown as THREE.MeshStandardMaterial;
  invis.visible = false;
  sharedFixedMats = {
    selectRing: new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    }),
    hitInvisible: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    invisibleMat: invis,
    sclera: new THREE.MeshStandardMaterial({
      color: 0xf1ece5,
      roughness: 0.14,
      metalness: 0.0,
    }),
    iris: new THREE.MeshStandardMaterial({
      map: getIrisTexture(),
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.15,
    }),
    catchlight: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    lash: new THREE.MeshStandardMaterial({ color: 0x16100c, roughness: 0.58, metalness: 0.0 }),
    cupBody: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.02 }),
    cupRim: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.05 }),
    cupWater: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.05 }),
    folderCover: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.48, metalness: 0.04 }),
    folderPages: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, metalness: 0.0 }),
    folderTab: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.02 }),
    badgeCard: new THREE.MeshStandardMaterial({
      map: getIdBadgeTexture(),
      roughness: 0.28,
      metalness: 0.04,
    }),
    lanyardBlue: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55, metalness: 0.05 }),
    glassLens: new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    sunglassLens: new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.80,
      roughness: 0.08,
      metalness: 0.28,
      side: THREE.DoubleSide,
    }),
    neopreneDark: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    neopreneTrim: new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.55,
      metalness: 0.04,
    }),
    foamCollar: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.86,
      metalness: 0.0,
    }),
    kinesioBlue: new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.62,
      metalness: 0.0,
    }),
    caneShaftMat: new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.30,
      metalness: 0.72,
    }),
    caneHandleMat: new THREE.MeshStandardMaterial({
      color: 0x5c3a21,
      roughness: 0.46,
      metalness: 0.06,
    }),
    caneTipMat: new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.90,
      metalness: 0.0,
    }),
  };
  return sharedFixedMats;
}

const _euler = new THREE.Euler();
const RICH_SKIN_PALETTE = [
  '#be8862',
  '#a66e49',
  '#8f5938',
  '#79472b',
  '#653920',
  '#522c18',
  '#412111',
];

function resolveRichSkinColor(
  hexStr: string | undefined,
  seed = 0
): THREE.Color {
  const c = new THREE.Color(hexStr || '#79472b');
  // Map pale/gray fallback skin tones into warm Sudanese-authentic skin tones
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (lum > 0.36 || lum < 0.014) {
    const idx = Math.abs(Math.round(lum * 100) + seed) % RICH_SKIN_PALETTE.length;
    return new THREE.Color(RICH_SKIN_PALETTE[idx]);
  }
  return c;
}

let cachedHairBump: THREE.CanvasTexture | null = null;
function getHairStrandBump(): THREE.CanvasTexture {
  if (cachedHairBump) return cachedHairBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x++) {
    const v = 128 + Math.round(Math.sin(x * 0.95) * 26 + Math.cos(x * 2.3) * 14);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, 0, 1, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  tex.needsUpdate = true;
  cachedHairBump = tex;
  return tex;
}

let cachedIdBadgeTex: THREE.CanvasTexture | null = null;

interface RealisticBodyMapPair {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}
const realisticBodyMapCache = new Map<string, RealisticBodyMapPair>();
const realisticMatCache = new Map<string, THREE.Material>();
const sudaneseBodyMapCache = new Map<string, RealisticBodyMapPair>();
const sudaneseHeadMapCache = new Map<string, RealisticBodyMapPair>();
const sudaneseEmamaMapCache = new Map<string, RealisticBodyMapPair>();
const sudaneseMatCache = new Map<string, THREE.Material>();

function getEnhancedRealisticBodyMaps(
  origMap: THREE.Texture | null | undefined,
  opts?: {
    shirtHex?: number;
    pantsHex?: number;
    shoeHex?: number;
    skinMul?: number;
    hairGrayAmt?: number;
  }
): RealisticBodyMapPair | null {
  const shirtHex = opts?.shirtHex ?? 0x5884b6;
  const pantsHex = opts?.pantsHex ?? 0xa28e6e;
  const shoeHex = opts?.shoeHex ?? 0x262220;
  const skinMul = THREE.MathUtils.clamp(opts?.skinMul ?? 1.0, 0.88, 1.12);
  const hairGrayAmt = THREE.MathUtils.clamp(opts?.hairGrayAmt ?? 0, 0, 0.75);
  const cacheKey = `${shirtHex.toString(16)}_${pantsHex.toString(16)}_${shoeHex.toString(16)}_${skinMul.toFixed(2)}_${hairGrayAmt.toFixed(2)}`;
  const cached = realisticBodyMapCache.get(cacheKey);
  if (cached) return cached;

  const img = origMap?.image as CanvasImageSource & { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height || typeof document === 'undefined') return null;

  const shirtCol = new THREE.Color(shirtHex);
  const pantsCol = new THREE.Color(pantsHex);
  const shoeCol = new THREE.Color(shoeHex);
  const sR = Math.round(shirtCol.r * 255);
  const sG = Math.round(shirtCol.g * 255);
  const sB = Math.round(shirtCol.b * 255);
  const pR = Math.round(pantsCol.r * 255);
  const pG = Math.round(pantsCol.g * 255);
  const pB = Math.round(pantsCol.b * 255);
  const shR = Math.round(shoeCol.r * 255);
  const shG = Math.round(shoeCol.g * 255);
  const shB = Math.round(shoeCol.b * 255);

  const w = Math.min(512, img.width);
  const h = Math.min(512, img.height);
  const cAlbedo = document.createElement('canvas');
  cAlbedo.width = w;
  cAlbedo.height = h;
  const ctxA = cAlbedo.getContext('2d');
  if (!ctxA) return null;
  ctxA.drawImage(img, 0, 0, w, h);
  const imgData = ctxA.getImageData(0, 0, w, h);
  const px = imgData.data;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const ctxR = cRough.getContext('2d');
  if (!ctxR) return null;
  const roughImg = ctxR.createImageData(w, h);
  const rpx = roughImg.data;
  const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let pxIdx = 0; pxIdx < w; pxIdx++) {
      const u = (pxIdx + 0.5) / w;
      const idx = (py * w + pxIdx) * 4;
      let r = px[idx];
      let g = px[idx + 1];
      let b = px[idx + 2];
      const a = px[idx + 3];

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const isHeadRegion = u < 0.31;
      const isHeadBrightWhite = isHeadRegion && lum > 0.62 && Math.abs(r - b) < 28;
      const isHeadHairDark = isHeadRegion && lum < 0.16 && r - b < 18;
      const isWarmSkin = r > g + 6 && g > b + 2 && r >= 40 && r - b >= 12;
      const isShirtQuadrant = u >= 0.692 && v >= 0.445;
      const isCollarOrCuff =
        u >= 0.648 && u < 0.768 && v >= 0.18 && v < 0.445 && !isWarmSkin && b >= r - 10 && lum > 0.36;
      const isBeltStrip = u >= 0.652 && u < 0.692 && v >= 0.46 && v < 0.96;
      const isTrousersRegion = u >= 0.31 && u < 0.656 && v >= 0.45 && !isWarmSkin;
      const isShoesRegion = u >= 0.768 && v >= 0.08 && v < 0.43 && !isWarmSkin;

      let roughByte = 166;
      // Crisp 1024px micro-grain for woven textiles and dermal pores
      const oxWeave = ((pxIdx & 1) ^ (py & 1)) === 0 ? 1.024 : 0.978;
      const twillWeave = ((pxIdx + py) % 3) === 0 ? 1.028 : 0.986;

      if (isShirtQuadrant || isCollarOrCuff) {
        const cL = clamp((lum - 0.52) * 1.28 + 0.47, 0.08, 0.96) * oxWeave;
        const buttonBlend = lum > 0.86 && Math.abs(r - b) < 16 ? (lum - 0.86) / 0.14 : 0;
        const bt = buttonBlend * 0.85;
        r = Math.round(sR * cL + (244 - sR * cL) * bt);
        g = Math.round(sG * cL + (245 - sG * cL) * bt);
        b = Math.round(sB * cL + (242 - sB * cL) * bt);
        roughByte = Math.round((224 + (oxWeave > 1 ? -8 : 8)) * (1 - buttonBlend) + 64 * buttonBlend);
      } else if (isBeltStrip) {
        if (lum > 0.55 && Math.abs(r - b) < 18) {
          roughByte = 52;
        } else {
          r = Math.round(r * 0.84);
          g = Math.round(g * 0.82);
          b = Math.round(b * 0.80);
          roughByte = 104;
        }
      } else if (isTrousersRegion) {
        const cL = clamp((lum - 0.50) * 1.26 + 0.44, 0.06, 0.94) * twillWeave;
        r = Math.round(clamp(pR * cL + r * 0.14, 0, 255));
        g = Math.round(clamp(pG * cL + g * 0.14, 0, 255));
        b = Math.round(clamp(pB * cL + b * 0.14, 0, 255));
        roughByte = twillWeave > 1 ? 222 : 236;
      } else if (isShoesRegion) {
        const isSole = lum > 0.68 && Math.abs(r - b) < 22;
        if (!isSole) {
          const cL = clamp((lum - 0.35) * 1.18 + 0.33, 0.08, 0.95);
          r = Math.round(clamp((shR * 0.82 + r * 0.25) * (0.65 + cL * 0.55), 0, 255));
          g = Math.round(clamp((shG * 0.82 + g * 0.25) * (0.65 + cL * 0.55), 0, 255));
          b = Math.round(clamp((shB * 0.82 + b * 0.25) * (0.65 + cL * 0.55), 0, 255));
          roughByte = 96;
        } else {
          roughByte = 178;
        }
      } else if (isHeadBrightWhite) {
        roughByte = 42;
      } else if (isHeadHairDark) {
        if (hairGrayAmt > 0.02) {
          const gray = 136 + Math.round((lum - 0.10) * 180);
          r = Math.round(r + (gray - r) * hairGrayAmt);
          g = Math.round(g + (gray - g) * hairGrayAmt);
          b = Math.round(b + (gray - b) * hairGrayAmt);
        }
        roughByte = 198;
      } else if (isWarmSkin) {
        // Preserve rich melanin undertone + pore micro-variance + hydrated lip sheen
        const isLipTone = isHeadRegion && r > g + 18 && g - b <= 14 && lum >= 0.16 && lum <= 0.44;
        const poreHash = ((pxIdx * 17 + py * 31) % 7) - 3;
        r = Math.round(clamp(r * (skinMul * 1.015) + poreHash * 0.45, 0, 255));
        g = Math.round(clamp(g * (0.985 * skinMul + 0.015) + poreHash * 0.35, 0, 255));
        b = Math.round(clamp(b * (0.955 * skinMul + 0.03) + poreHash * 0.25, 0, 255));
        roughByte = isLipTone ? 92 : clamp(122 + poreHash * 2, 108, 138);
      } else if (isHeadRegion && lum < 0.24) {
        if (hairGrayAmt > 0.02) {
          const gray = 136 + Math.round((lum - 0.10) * 180);
          r = Math.round(r + (gray - r) * hairGrayAmt);
          g = Math.round(g + (gray - g) * hairGrayAmt);
          b = Math.round(b + (gray - b) * hairGrayAmt);
        }
        roughByte = 194;
      }

      px[idx] = clamp(r, 0, 255);
      px[idx + 1] = clamp(g, 0, 255);
      px[idx + 2] = clamp(b, 0, 255);
      px[idx + 3] = a;

      rpx[idx] = roughByte;
      rpx[idx + 1] = roughByte;
      rpx[idx + 2] = roughByte;
      rpx[idx + 3] = 255;
    }
  }

  ctxA.putImageData(imgData, 0, 0);
  ctxR.putImageData(roughImg, 0, 0);

  const flipY = origMap?.flipY ?? false;
  const albedoTex = new THREE.CanvasTexture(cAlbedo);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.flipY = flipY;
  albedoTex.anisotropy = 2;
  albedoTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(cRough);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.flipY = flipY;
  roughTex.anisotropy = 2;
  roughTex.needsUpdate = true;

  const pair = { albedo: albedoTex, roughness: roughTex };
  if (realisticBodyMapCache.size >= 14) {
    const firstKey = realisticBodyMapCache.keys().next().value;
    if (firstKey) {
      const evicted = realisticBodyMapCache.get(firstKey);
      evicted?.albedo.dispose();
      evicted?.roughness.dispose();
      realisticBodyMapCache.delete(firstKey);
    }
  }
  realisticBodyMapCache.set(cacheKey, pair);
  return pair;
}

function getSudaneseBodyMaps(
  origMap: THREE.Texture | null | undefined,
  clothHex: number,
  skinMul = 1.0
): RealisticBodyMapPair | null {
  const sMul = THREE.MathUtils.clamp(skinMul, 0.82, 1.12);
  const cacheKey = `${clothHex.toString(16)}_${sMul.toFixed(2)}`;
  const cached = sudaneseBodyMapCache.get(cacheKey);
  if (cached) return cached;

  const img = origMap?.image as CanvasImageSource & { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height || typeof document === 'undefined') return null;

  const clothCol = new THREE.Color(clothHex);
  const cR = clothCol.r;
  const cG = clothCol.g;
  const cB = clothCol.b;

  // 512x512 crisp Jalabiya poplin weave & calibrated dermal micro-detail (4x faster synthesis & VRAM)
  const w = Math.min(512, img.width);
  const h = Math.min(512, img.height);
  const cAlbedo = document.createElement('canvas');
  cAlbedo.width = w;
  cAlbedo.height = h;
  const ctxA = cAlbedo.getContext('2d');
  if (!ctxA) return null;
  ctxA.drawImage(img, 0, 0, w, h);
  const imgData = ctxA.getImageData(0, 0, w, h);
  const px = imgData.data;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const ctxR = cRough.getContext('2d');
  if (!ctxR) return null;
  const roughImg = ctxR.createImageData(w, h);
  const rpx = roughImg.data;
  const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

  for (let py = 0; py < h; py++) {
    for (let pxX = 0; pxX < w; pxX++) {
      const i = (py * w + pxX) * 4;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const isWarmSkin = r > g + 14 && g > b + 6 && r > 62;
      let roughByte = 204;

      if (!isWarmSkin && chroma < 42 && lum > 0.44) {
        // Crisp woven Sudanese poplin/cotton thread grain + rich fold shading
        const weave = ((pxX & 1) ^ (py & 1)) === 0 ? 1.022 : 0.978;
        const slub = ((pxX * 3 + py * 7) % 13) === 0 ? 0.968 : 1.0;
        const foldBoost = clamp((lum - 0.65) * 0.24, -0.07, 0.10);
        const tMul = (1.0 + foldBoost) * weave * slub;
        px[i] = clamp(Math.round(r * cR * tMul), 0, 255);
        px[i + 1] = clamp(Math.round(g * cG * tMul), 0, 255);
        px[i + 2] = clamp(Math.round(b * cB * tMul), 0, 255);
        roughByte = weave > 1 ? 218 : 232;
      } else if (isWarmSkin) {
        const poreHash = ((pxX * 19 + py * 29) % 7) - 3;
        px[i] = clamp(Math.round(r * (sMul * 1.03) + poreHash * 0.5), 0, 255);
        px[i + 1] = clamp(Math.round(g * (0.98 * sMul + 0.02) + poreHash * 0.35), 0, 255);
        px[i + 2] = clamp(Math.round(b * (0.94 * sMul + 0.03) + poreHash * 0.25), 0, 255);
        roughByte = clamp(120 + poreHash * 2, 108, 134);
      } else {
        roughByte = 114; // Rich leather footwear / trim
      }

      rpx[i] = roughByte;
      rpx[i + 1] = roughByte;
      rpx[i + 2] = roughByte;
      rpx[i + 3] = 255;
    }
  }
  ctxA.putImageData(imgData, 0, 0);
  ctxR.putImageData(roughImg, 0, 0);

  const flipY = origMap?.flipY ?? false;
  const albedoTex = new THREE.CanvasTexture(cAlbedo);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.flipY = flipY;
  albedoTex.anisotropy = 2;
  albedoTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(cRough);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.flipY = flipY;
  roughTex.anisotropy = 2;
  roughTex.needsUpdate = true;

  const pair = { albedo: albedoTex, roughness: roughTex };
  if (sudaneseBodyMapCache.size >= 14) {
    const firstKey = sudaneseBodyMapCache.keys().next().value;
    if (firstKey) {
      const evicted = sudaneseBodyMapCache.get(firstKey);
      evicted?.albedo.dispose();
      evicted?.roughness.dispose();
      sudaneseBodyMapCache.delete(firstKey);
    }
  }
  sudaneseBodyMapCache.set(cacheKey, pair);
  return pair;
}

function getSudaneseHeadMaps(
  origMap: THREE.Texture | null | undefined,
  skinMul = 1.0
): RealisticBodyMapPair | null {
  const sMul = THREE.MathUtils.clamp(skinMul, 0.82, 1.12);
  const cacheKey = `shead_${sMul.toFixed(2)}`;
  const cached = sudaneseHeadMapCache.get(cacheKey);
  if (cached) return cached;

  const img = origMap?.image as CanvasImageSource & { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height || typeof document === 'undefined') return null;

  const w = Math.min(512, img.width);
  const h = Math.min(512, img.height);
  const cAlbedo = document.createElement('canvas');
  cAlbedo.width = w;
  cAlbedo.height = h;
  const ctxA = cAlbedo.getContext('2d');
  if (!ctxA) return null;
  ctxA.drawImage(img, 0, 0, w, h);
  const imgData = ctxA.getImageData(0, 0, w, h);
  const px = imgData.data;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const ctxR = cRough.getContext('2d');
  if (!ctxR) return null;
  const roughImg = ctxR.createImageData(w, h);
  const rpx = roughImg.data;
  const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    for (let pxX = 0; pxX < w; pxX++) {
      const u = (pxX + 0.5) / w;
      const i = (py * w + pxX) * 4;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const isEyeAtlas = u >= 0.195 && u <= 0.335 && v >= 0.865 && v <= 0.995;
      const isHairRegion =
        v < 0.165 || u < 0.245 || u > 0.755 || (v > 0.74 && u > 0.45);
      let roughByte = 120;

      if (isEyeAtlas) {
        const dist = Math.hypot((u - 0.264) * 1.1, v - 0.930);
        if (dist < 0.029 && lum < 0.60) {
          // Deep warm espresso Sudanese iris with radial fiber shimmer + wet corneal gloss
          const irisFiber = 0.90 + 0.14 * Math.sin(Math.atan2(v - 0.930, u - 0.264) * 32);
          const irisDepth = clamp((lum - 0.08) / 0.46, 0.16, 1.0) * irisFiber;
          px[i] = clamp(Math.round(72 * irisDepth + 12), 10, 92);
          px[i + 1] = clamp(Math.round(42 * irisDepth + 7), 7, 56);
          px[i + 2] = clamp(Math.round(24 * irisDepth + 4), 4, 34);
          roughByte = 15;
        } else if (lum >= 0.54 && chroma < 34) {
          roughByte = 28; // Wet living sclera
        } else {
          roughByte = 78; // Lash rim & caruncle
        }
      } else if (isHairRegion) {
        const strandGrain = ((pxX * 11 + py * 3) % 7) - 3;
        px[i] = clamp(r + strandGrain, 0, 255);
        px[i + 1] = clamp(g + strandGrain, 0, 255);
        px[i + 2] = clamp(b + strandGrain, 0, 255);
        roughByte = 210;
      } else if (lum < 0.24 && chroma < 32) {
        // Matte natural brows, mustache & beard stubble
        const stubbleGrain = ((pxX * 17 + py * 23) % 9) - 4;
        px[i] = clamp(Math.round(r * 0.92 + stubbleGrain * 0.7), 0, 255);
        px[i + 1] = clamp(Math.round(g * 0.90 + stubbleGrain * 0.6), 0, 255);
        px[i + 2] = clamp(Math.round(b * 0.89 + stubbleGrain * 0.5), 0, 255);
        roughByte = 194;
      } else {
        const isLip = r > g + 16 && g - b <= 20 && lum >= 0.14 && lum <= 0.44;
        const poreHash = ((pxX * 19 + py * 31) % 7) - 3;
        px[i] = clamp(Math.round(r * (sMul * 1.03) + poreHash * 0.45), 0, 255);
        px[i + 1] = clamp(Math.round(g * (0.985 * sMul + 0.015) + poreHash * 0.35), 0, 255);
        px[i + 2] = clamp(Math.round(b * (0.955 * sMul + 0.025) + poreHash * 0.25), 0, 255);
        roughByte = isLip ? 86 : clamp(118 + poreHash * 2, 104, 134);
      }

      rpx[i] = roughByte;
      rpx[i + 1] = roughByte;
      rpx[i + 2] = roughByte;
      rpx[i + 3] = 255;
    }
  }
  ctxA.putImageData(imgData, 0, 0);
  ctxR.putImageData(roughImg, 0, 0);

  const flipY = origMap?.flipY ?? false;
  const albedoTex = new THREE.CanvasTexture(cAlbedo);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.flipY = flipY;
  albedoTex.anisotropy = 2;
  albedoTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(cRough);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.flipY = flipY;
  roughTex.anisotropy = 2;
  roughTex.needsUpdate = true;

  const pair = { albedo: albedoTex, roughness: roughTex };
  if (sudaneseHeadMapCache.size >= 8) {
    const firstKey = sudaneseHeadMapCache.keys().next().value;
    if (firstKey) {
      const evicted = sudaneseHeadMapCache.get(firstKey);
      evicted?.albedo.dispose();
      evicted?.roughness.dispose();
      sudaneseHeadMapCache.delete(firstKey);
    }
  }
  sudaneseHeadMapCache.set(cacheKey, pair);
  return pair;
}

function getSudaneseEmamaMaps(
  origMap: THREE.Texture | null | undefined,
  tintHex: number
): RealisticBodyMapPair | null {
  const cacheKey = `emama_${tintHex.toString(16)}`;
  const cached = sudaneseEmamaMapCache.get(cacheKey);
  if (cached) return cached;

  const img = origMap?.image as CanvasImageSource & { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height || typeof document === 'undefined') return null;

  const tintCol = new THREE.Color(tintHex);
  const w = Math.min(512, img.width);
  const h = Math.min(512, img.height);
  const cAlbedo = document.createElement('canvas');
  cAlbedo.width = w;
  cAlbedo.height = h;
  const ctxA = cAlbedo.getContext('2d');
  if (!ctxA) return null;
  ctxA.drawImage(img, 0, 0, w, h);
  const imgData = ctxA.getImageData(0, 0, w, h);
  const px = imgData.data;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const ctxR = cRough.getContext('2d');
  if (!ctxR) return null;
  const roughImg = ctxR.createImageData(w, h);
  const rpx = roughImg.data;
  const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

  for (let py = 0; py < h; py++) {
    for (let pxX = 0; pxX < w; pxX++) {
      const i = (py * w + pxX) * 4;
      const weave = ((pxX & 1) ^ (py & 1)) === 0 ? 1.028 : 0.972;
      const slub = ((pxX * 5 + py * 3) % 11) === 0 ? 0.96 : 1.0;
      const m = weave * slub;
      px[i] = clamp(Math.round(px[i] * tintCol.r * m), 0, 255);
      px[i + 1] = clamp(Math.round(px[i + 1] * tintCol.g * m), 0, 255);
      px[i + 2] = clamp(Math.round(px[i + 2] * tintCol.b * m), 0, 255);
      const rb = weave > 1 ? 214 : 230;
      rpx[i] = rb;
      rpx[i + 1] = rb;
      rpx[i + 2] = rb;
      rpx[i + 3] = 255;
    }
  }
  ctxA.putImageData(imgData, 0, 0);
  ctxR.putImageData(roughImg, 0, 0);

  const flipY = origMap?.flipY ?? false;
  const albedoTex = new THREE.CanvasTexture(cAlbedo);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.flipY = flipY;
  albedoTex.anisotropy = 2;
  albedoTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(cRough);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.flipY = flipY;
  roughTex.anisotropy = 2;
  roughTex.needsUpdate = true;

  const pair = { albedo: albedoTex, roughness: roughTex };
  if (sudaneseEmamaMapCache.size >= 8) {
    const firstKey = sudaneseEmamaMapCache.keys().next().value;
    if (firstKey) {
      const evicted = sudaneseEmamaMapCache.get(firstKey);
      evicted?.albedo.dispose();
      evicted?.roughness.dispose();
      sudaneseEmamaMapCache.delete(firstKey);
    }
  }
  sudaneseEmamaMapCache.set(cacheKey, pair);
  return pair;
}

function getIdBadgeTexture(): THREE.CanvasTexture {
  if (cachedIdBadgeTex) return cachedIdBadgeTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 160);
  // Top clinical blue lanyard bar
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 128, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THERASON', 64, 23);
  // Mini clinician avatar frame
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(14, 46, 44, 54);
  ctx.fillStyle = '#8c583a';
  ctx.beginPath();
  ctx.arc(36, 65, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(22, 80, 28, 20);
  // Lines & barcode
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(68, 52, 46, 8);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(68, 68, 38, 6);
  ctx.fillRect(68, 82, 42, 6);
  ctx.fillStyle = '#0f172a';
  for (let bx = 16; bx < 112; bx += 6) {
    ctx.fillRect(bx, 118, (bx % 12 === 0 ? 3 : 2), 26);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedIdBadgeTex = tex;
  return tex;
}

function makeSkinMat(
  hex: string | number,
  appearance: HumanoidAppearance,
  roughness = 0.50,
  isFairSkin = false
) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    map: appearance.skinMicroMap ?? null,
    bumpMap: appearance.skinMicroMap ?? null,
    bumpScale: isFairSkin ? 0.0010 : 0.0012,
    roughnessMap: appearance.skinRoughMap ?? null,
    roughness: isFairSkin ? Math.max(0.45, roughness - 0.03) : roughness,
    metalness: 0.0,
    envMapIntensity: isFairSkin ? 0.45 : 0.42,
  });
}

function makeClothMat(
  hex: string | number,
  appearance: HumanoidAppearance,
  roughness = 0.84,
  _sheenAmt = 0.58,
  doubleSide = false,
  vertexColors = false
) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    bumpMap: appearance.fabricWeaveBump ?? null,
    bumpScale: 0.0028,
    roughness,
    metalness: 0.0,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    vertexColors,
    envMapIntensity: 0.46,
  });
}

function makeLeatherMat(hex: string | number, appearance: HumanoidAppearance, roughness = 0.46) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    bumpMap: appearance.leatherBump ?? null,
    bumpScale: 0.0022,
    roughness: Math.max(0.28, roughness - 0.08),
    metalness: 0.05,
    envMapIntensity: 0.56,
  });
}

function makeMetalMat(
  hex: string | number,
  appearance: HumanoidAppearance,
  roughness = 0.28,
  metalness = 0.82
) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    bumpMap: appearance.brushedMetalBump ?? null,
    bumpScale: 0.0018,
    roughness,
    metalness,
    envMapIntensity: 0.72,
  });
}

function colorMat(hex: string | number, roughness = 0.76, metalness = 0.02, doubleSide = false) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness,
    metalness,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function resolveOutfitStyle(appearance: HumanoidAppearance): OutfitStyle {
  if (appearance.outfitStyle) return appearance.outfitStyle;
  if (appearance.isStaff && appearance.role === 'receptionist') return 'abaya';
  if (appearance.isFemale && appearance.hasHijab) return 'abaya';
  return 'casual';
}

function pickGlbKey(appearance: HumanoidAppearance): string {
  const style = resolveOutfitStyle(appearance);
  const idx = Math.abs(appearance.variantSeed || 0);

  // Female characters & receptionist use woman_suit.glb (long sleeves, closed ankles)
  if (
    appearance.isFemale ||
    appearance.hasHijab ||
    style === 'abaya' ||
    style === 'abaya_open' ||
    style === 'dress' ||
    style === 'sudanese_thobe' ||
    (appearance.isStaff && appearance.isFemale !== false)
  ) {
    return 'char_woman_suit';
  }

  // Male player: Lab Coat & Shirt+Pants use man_suit.glb (long sleeves & collared neckline); Scrubs use man_casual2.glb (short sleeves)
  if (
    style === 'jalabiya' ||
    appearance.medicalWear === 'lab_coat' ||
    (appearance.isPlayer && appearance.medicalWear !== 'scrubs')
  ) {
    return 'char_suit';
  }
  if (appearance.medicalWear === 'scrubs') {
    return 'char_man2';
  }
  if (appearance.shirtStyle === 'tshirt') return 'char_man2';
  if (appearance.shirtStyle === 'shirt') return 'char_suit';
  return idx % 2 === 0 ? 'char_man2' : 'char_suit';
}

function findBoneIdx(bones: THREE.Bone[], names: string[]): number {
  for (const n of names) {
    const idx = bones.findIndex((b) => b.name === n);
    if (idx >= 0) return idx;
  }
  return 0;
}

/**
 * Builds a true SkinnedMesh garment (Abaya, Open Abaya, Long Dress, Tunic, or Jalabiya)
 * directly in CharacterArmature's local space and binds it to the character's existing
 * skeleton so walking, standing, sitting, and lying deform cleanly with zero leg/hip clipping.
 */
function createSkinnedGarmentMesh(
  legMesh: THREE.SkinnedMesh,
  appearance: HumanoidAppearance,
  opts: {
    colorHex: number;
    zTop: number;
    zBot: number;
    topRx: number;
    topRy: number;
    chestZ?: number;
    chestRx?: number;
    chestRy?: number;
    chestCy?: number;
    midRx: number;
    midRy: number;
    botRx: number;
    botRy: number;
    topCy: number;
    botCy: number;
    openFrontGapRad?: number;
    closeBottomCap?: boolean;
    accentHemHex?: number;
    pleated?: boolean;
  }
): THREE.SkinnedMesh {
  const skeleton = legMesh.skeleton;
  const bones = skeleton.bones;

  const idxHips = findBoneIdx(bones, ['Hips']);
  const idxAbdomen = findBoneIdx(bones, ['Abdomen', 'Hips']);
  const idxTorso = findBoneIdx(bones, ['Torso', 'Abdomen', 'Hips']);
  const idxChest = findBoneIdx(bones, ['Chest', 'Torso', 'Abdomen', 'Hips']);
  const idxNeck = findBoneIdx(bones, ['Neck', 'Chest', 'Torso', 'Hips']);
  const idxUL = findBoneIdx(bones, ['UpperLegL', 'UpperLeg.L']);
  const idxLL = findBoneIdx(bones, ['LowerLegL', 'LowerLeg.L']);
  const idxUR = findBoneIdx(bones, ['UpperLegR', 'UpperLeg.R']);
  const idxLR = findBoneIdx(bones, ['LowerLegR', 'LowerLeg.R']);

  const rings = 20;
  const radialSegs = 28;
  const gap = opts.openFrontGapRad || 0;
  const thetaStart = gap;
  const thetaSpan = Math.PI * 2 - gap * 2;
  const cols = radialSegs + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const hemCol =
    opts.accentHemHex !== undefined
      ? new THREE.Color(opts.accentHemHex)
      : new THREE.Color(0x000000);
  const baseCol = new THREE.Color(opts.colorHex);
  const hemRatioR = baseCol.r > 0.02 ? hemCol.r / baseCol.r : 0.72;
  const hemRatioG = baseCol.g > 0.02 ? hemCol.g / baseCol.g : 0.72;
  const hemRatioB = baseCol.b > 0.02 ? hemCol.b / baseCol.b : 0.72;

  const hasChestRing =
    opts.chestZ !== undefined &&
    opts.chestRx !== undefined &&
    opts.chestRy !== undefined;
  const chestV = hasChestRing
    ? THREE.MathUtils.clamp((opts.zTop - opts.chestZ!) / Math.max(0.0005, opts.zTop - opts.zBot), 0.08, 0.45)
    : 0;
  const midV = hasChestRing ? Math.max(chestV + 0.18, 0.48) : 0.36;

  for (let r = 0; r <= rings; r++) {
    const v = r / rings; // 0 = top neck/chest, 1 = bottom hem
    const z = THREE.MathUtils.lerp(opts.zTop, opts.zBot, v);
    let cy: number;
    let rx: number;
    let ry: number;

    if (hasChestRing) {
      const cRx = opts.chestRx!;
      const cRy = opts.chestRy!;
      const cCy = opts.chestCy ?? opts.topCy;
      if (v < chestV) {
        const t = v / chestV;
        const smooth = t * t * (3 - 2 * t);
        rx = THREE.MathUtils.lerp(opts.topRx, cRx, smooth);
        ry = THREE.MathUtils.lerp(opts.topRy, cRy, smooth);
        cy = THREE.MathUtils.lerp(opts.topCy, cCy, smooth);
      } else if (v < midV) {
        const t = (v - chestV) / Math.max(0.01, midV - chestV);
        const smooth = t * t * (3 - 2 * t);
        rx = THREE.MathUtils.lerp(cRx, opts.midRx, smooth);
        ry = THREE.MathUtils.lerp(cRy, opts.midRy, smooth);
        cy = THREE.MathUtils.lerp(cCy, opts.botCy, t * 0.55);
      } else {
        const t = (v - midV) / Math.max(0.01, 1 - midV);
        rx = THREE.MathUtils.lerp(opts.midRx, opts.botRx, t);
        ry = THREE.MathUtils.lerp(opts.midRy, opts.botRy, t);
        cy = THREE.MathUtils.lerp(cCy, opts.botCy, 0.55 + t * 0.45);
      }
    } else {
      cy = THREE.MathUtils.lerp(opts.topCy, opts.botCy, v);
      if (v < 0.36) {
        const t = v / 0.36;
        const smooth = t * t * (3 - 2 * t);
        rx = THREE.MathUtils.lerp(opts.topRx, opts.midRx, smooth);
        ry = THREE.MathUtils.lerp(opts.topRy, opts.midRy, smooth);
      } else {
        const t = (v - 0.36) / 0.64;
        rx = THREE.MathUtils.lerp(opts.midRx, opts.botRx, t);
        ry = THREE.MathUtils.lerp(opts.midRy, opts.botRy, t);
      }
    }

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const theta = thetaStart + u * thetaSpan;
      // Subtle organic vertical pleats widening toward lower hem (suppressed for tailored scrubs/coats)
      const pleatWave = Math.sin(theta * 7 + v * 1.4);
      const basePleatAmp = opts.pleated === false ? 0.008 : 0.042;
      const pleatAmp = basePleatAmp * Math.max(0, v - 0.06);
      const pleatMul = 1 + pleatWave * pleatAmp;
      // In CharacterArmature space: +X is left, -Y is world front (+Z), +Y is world back (-Z)
      const x = rx * pleatMul * Math.sin(theta);
      const y = cy - ry * pleatMul * Math.cos(theta);
      positions.push(x, y, z);
      uvs.push(u, 1 - v);

      // Subtle trough ambient occlusion + delicate hem contrast
      const troughAo = (0.94 + 0.06 * pleatWave) * (1 - 0.07 * v);
      if (opts.accentHemHex !== undefined && v >= 0.93) {
        colors.push(
          Math.min(1.2, hemRatioR * troughAo),
          Math.min(1.2, hemRatioG * troughAo),
          Math.min(1.2, hemRatioB * troughAo)
        );
      } else {
        colors.push(troughAo, troughAo, troughAo);
      }

      // Left/Right leg weighting with smooth center drape seam
      const sideL = THREE.MathUtils.smoothstep(x, -0.0013, 0.0013);
      const sideR = 1 - sideL;

      let b0 = idxHips;
      let w0 = 0;
      let b1 = idxUL;
      let w1 = 0;
      let b2 = idxUR;
      let w2 = 0;
      let b3 = idxAbdomen;
      let w3 = 0;

      if (z >= 0.0144) {
        // Neck-base collar ring blends Chest <-> Neck seamlessly
        const neckT = THREE.MathUtils.clamp((z - 0.0144) / Math.max(0.0005, opts.zTop - 0.0144), 0, 1);
        b0 = idxChest;
        w0 = 1 - neckT * 0.28;
        b1 = idxNeck;
        w1 = neckT * 0.28;
        b2 = idxTorso;
        w2 = 0;
        b3 = idxHips;
        w3 = 0;
      } else if (z >= 0.0128) {
        // Upper chest tracks Torso <-> Chest seamlessly
        const chestT = THREE.MathUtils.clamp((z - 0.0128) / 0.0016, 0, 1);
        b0 = idxTorso;
        w0 = 0.72 * (1 - chestT);
        b1 = idxChest;
        w1 = 0.28 + 0.72 * chestT;
        b2 = idxAbdomen;
        w2 = 0;
        b3 = idxHips;
        w3 = 0;
      } else if (z >= 0.0118) {
        // Mid-torso / ribcage shares cleanly between Abdomen & Torso
        const topT = THREE.MathUtils.clamp((z - 0.0118) / 0.0010, 0, 1);
        b0 = idxAbdomen;
        w0 = 0.72 * (1 - topT) + 0.16 * topT;
        b1 = idxTorso;
        w1 = 0.20 * (1 - topT) + 0.84 * topT;
        b2 = idxHips;
        w2 = 0.08 * (1 - topT);
        b3 = idxHips;
        w3 = 0;
      } else if (z >= 0.0108) {
        // Upper waist/hips smoothly shared between Abdomen/Hips & UpperLegs
        const waistT = THREE.MathUtils.clamp((z - 0.0108) / 0.0010, 0, 1);
        const legShare = 0.25 * (1 - waistT);
        w0 = 0.45 * (1 - waistT) + 0.35 * waistT;
        w3 = 0.30 + 0.35 * waistT;
        w1 = legShare * sideL;
        w2 = legShare * sideR;
      } else if (z >= 0.0062) {
        // Thigh region: hips blend into UpperLegL / UpperLegR
        const hipShare = THREE.MathUtils.clamp((z - 0.0085) / 0.0023, 0, 1) * 0.28;
        const legShare = 1 - hipShare;
        b0 = idxHips;
        w0 = hipShare;
        b1 = idxUL;
        w1 = legShare * sideL;
        b2 = idxUR;
        w2 = legShare * sideR;
      } else if (z >= 0.0046) {
        // Knee transition region: UpperLeg -> LowerLeg
        const kneeT = (0.0062 - z) / 0.0016;
        b0 = idxUL;
        w0 = (1 - kneeT) * sideL;
        b1 = idxUR;
        w1 = (1 - kneeT) * sideR;
        b2 = idxLL;
        w2 = kneeT * sideL;
        b3 = idxLR;
        w3 = kneeT * sideR;
      } else {
        // Calf & ankle hem
        b0 = idxLL;
        w0 = sideL;
        b1 = idxLR;
        w1 = sideR;
      }

      const sum = w0 + w1 + w2 + w3 || 1;
      skinIndices.push(b0, b1, b2, b3);
      skinWeights.push(w0 / sum, w1 / sum, w2 / sum, w3 / sum);
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * cols + c;
      const b = a + cols;
      const d = b + 1;
      const e = a + 1;
      indices.push(a, b, e);
      indices.push(b, d, e);
    }
  }

  // Optional bottom inner shadow cap so closed gowns have solid depth from low angles
  if (opts.closeBottomCap && gap === 0) {
    const centerIdx = positions.length / 3;
    positions.push(0, opts.botCy, opts.zBot + 0.0001);
    uvs.push(0.5, 0);
    colors.push(0.75, 0.75, 0.75);
    skinIndices.push(idxLL, idxLR, idxHips, idxHips);
    skinWeights.push(0.5, 0.5, 0, 0);
    const botRingStart = rings * cols;
    for (let c = 0; c < radialSegs; c++) {
      indices.push(botRingStart + c, centerIdx, botRingStart + c + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mat = makeClothMat(opts.colorHex, appearance, 0.86, 0.62, true, true);
  const mesh = new THREE.SkinnedMesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.sharedGlbGeom = false;
  mesh.userData.sharedGlbMat = false;

  if (legMesh.parent) {
    legMesh.parent.add(mesh);
  }
  mesh.bind(skeleton, legMesh.bindMatrix);
  return mesh;
}

export function createHumanoid3D(appearance: HumanoidAppearance): HumanoidRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const sGeoms = getSharedHumanoidGeoms();
  const sMats = getSharedFixedMats();

  if (appearance.contactShadowTex) {
    const ao = new THREE.Mesh(
      sGeoms.contactShadowPlane,
      new THREE.MeshBasicMaterial({
        map: appearance.contactShadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    ao.userData.sharedGlbGeom = true;
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.072;
    root.add(ao);
  }

  const selectRing = new THREE.Mesh(sGeoms.selectRing, sMats.selectRing);
  selectRing.userData.sharedGlbGeom = true;
  selectRing.userData.sharedGlbMat = true;
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.076;
  selectRing.visible = false;
  root.add(selectRing);

  const hitMesh = new THREE.Mesh(sGeoms.hitCyl, sMats.hitInvisible);
  hitMesh.userData.sharedGlbGeom = true;
  hitMesh.userData.sharedGlbMat = true;
  hitMesh.position.y = 0.58;
  root.add(hitMesh);

  const requestedGlbKey = appearance.modelKey || pickGlbKey(appearance);
  const effectiveNiqab = Boolean(appearance.hasNiqab);
  const outfitStyle: OutfitStyle = resolveOutfitStyle(appearance);
  const skinCol = resolveRichSkinColor(appearance.skinTone, appearance.variantSeed || 0);
  const darkerSkinCol = skinCol.clone().multiplyScalar(0.76);
  const hairCol = new THREE.Color(appearance.hairColor || '#17100c');
  const shirtCol = new THREE.Color(appearance.shirtColor || '#ece9e1');
  const pantsCol = new THREE.Color(appearance.pantsColor || '#1e293b');
  const shirtLum = 0.2126 * shirtCol.r + 0.7152 * shirtCol.g + 0.0722 * shirtCol.b;
  const seedIdx = Math.abs(appearance.variantSeed || 0);
  const contrastInnerHex =
    shirtLum >= 0.42
      ? (seedIdx % 2 === 0 ? 0x1e3a5f : 0x334155)
      : 0xf8fafc;
  const tiePalette = [0x9f1239, 0x1d4ed8, 0x047857, 0xb45309, 0x1e293b, 0x6d28d9];
  const rawTieHex = tiePalette[seedIdx % tiePalette.length];
  const tieColObj = new THREE.Color(rawTieHex);
  const tieColorHex =
    Math.abs(tieColObj.r - shirtCol.r) +
      Math.abs(tieColObj.g - shirtCol.g) +
      Math.abs(tieColObj.b - shirtCol.b) <
    0.35
      ? tiePalette[(seedIdx + 1) % tiePalette.length]
      : rawTieHex;
  const shoePalette = [0x1e1b18, 0x3a2618, 0x1e293b, 0x27272a];
  const shoeLeatherHex = shoePalette[seedIdx % shoePalette.length];
  const isFemaleLook = Boolean(
    appearance.isFemale ||
      appearance.hasHijab ||
      outfitStyle === 'abaya' ||
      outfitStyle === 'abaya_open' ||
      outfitStyle === 'dress' ||
      outfitStyle === 'sudanese_thobe' ||
      (appearance.isStaff && appearance.isFemale !== false)
  );
  const medicalWear: 'none' | 'lab_coat' | 'scrubs' =
    appearance.medicalWear ??
    (appearance.isStaff && appearance.role === 'therapist' ? 'lab_coat' : 'none');
  const showStethoscope = Boolean(
    appearance.hasStethoscope ??
      (medicalWear !== 'none' || (appearance.isStaff && appearance.role === 'therapist'))
  );
  const thobeKenarHex =
    shirtLum >= 0.65
      ? (seedIdx % 2 === 0 ? 0xb8893c : 0x7a2338)
      : shirtCol.clone().lerp(new THREE.Color(0xf3dfc1), 0.56).getHex();
  const tarhaCol =
    effectiveNiqab
      ? new THREE.Color('#141519')
      : medicalWear !== 'none'
        ? new THREE.Color('#e2e8f0')
        : appearance.role === 'receptionist'
          ? new THREE.Color('#cbd5e1')
          : outfitStyle === 'sudanese_thobe'
            ? shirtCol.clone()
            : outfitStyle === 'abaya'
              ? new THREE.Color('#1a1b20')
              : outfitStyle === 'abaya_open'
                ? shirtCol.clone().offsetHSL(0, -0.04, 0.12)
                : new THREE.Color('#334155');
  const tarhaUnderCapCol = tarhaCol.clone().multiplyScalar(0.78);

  const effectiveHijab =
    isFemaleLook &&
    (appearance.hasHijab !== undefined
      ? appearance.hasHijab
      : Boolean(
          appearance.role === 'receptionist' ||
            outfitStyle === 'abaya' ||
            outfitStyle === 'abaya_open' ||
            outfitStyle === 'sudanese_thobe'
        ));

  const resolvedGlbKey = requestedGlbKey;
  const glbKey =
    glbRegistry.getModel(resolvedGlbKey) ||
    (resolvedGlbKey !== 'char_patient_realistic_1' &&
      resolvedGlbKey !== 'char_sudanese_man_1')
      ? resolvedGlbKey
      : 'char_man2';
  const isRocketboxScan = glbKey === 'char_sudanese_man_1';
  const isRealisticScan = glbKey === 'char_patient_realistic_1' || isRocketboxScan;
  const targetH = (isRealisticScan ? 1.54 : 1.34) * (appearance.heightScale || 1);
  const buildScale = THREE.MathUtils.clamp(appearance.buildScale ?? 1, 0.90, 1.12);
  const skinLum = 0.2126 * skinCol.r + 0.7152 * skinCol.g + 0.0722 * skinCol.b;
  const skinMul = THREE.MathUtils.clamp(0.84 + (skinLum - 0.12) * 0.85, 0.82, 1.12);
  const hairLum = 0.2126 * hairCol.r + 0.7152 * hairCol.g + 0.0722 * hairCol.b;
  const hairGrayAmt =
    hairLum > 0.28
      ? THREE.MathUtils.clamp((hairLum - 0.22) * 1.1, 0.25, 0.72)
      : appearance.age !== undefined && appearance.age >= 55
        ? 0.42
        : appearance.age !== undefined && appearance.age >= 46
          ? 0.16
          : 0;
  const hideRocketboxEmama =
    isRocketboxScan &&
    (appearance.hasTurban === false ||
      appearance.headwearStyle === 'taqiyah' ||
      appearance.headwearStyle === 'cap' ||
      appearance.headwearStyle === 'none');
  const emamaPalette = [0xf8f6f0, 0xefe3cb, 0xe2eaf2, 0xe8dcc6];
  const emamaTintHex = emamaPalette[seedIdx % emamaPalette.length];

  const skinnedModel = glbRegistry.cloneSkinned(glbKey, targetH);
  if (skinnedModel) {
    if (Math.abs(buildScale - 1) > 0.004) {
      skinnedModel.scale.x *= buildScale;
      skinnedModel.scale.z *= 1 + (buildScale - 1) * 0.75;
    }
    bodyPivot.add(skinnedModel);

    // Center pelvis/hips on Z=0 for Mixamo scanned avatar (Rocketbox Bip01 Pelvis is already centered on Z=0)
    if (isRealisticScan && !isRocketboxScan && skinnedModel.children[0]) {
      skinnedModel.children[0].position.z = 0.011 * (targetH / 1.34);
    }

    const morphMeshes: MorphMeshRef[] = [];
    let legSkinnedMesh = null as THREE.SkinnedMesh | null;
    const hideSuitLegs =
      !isRealisticScan &&
      medicalWear === 'none' &&
      (outfitStyle === 'abaya' ||
        outfitStyle === 'dress' ||
        outfitStyle === 'jalabiya' ||
        outfitStyle === 'sudanese_thobe');

    skinnedModel.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const isMicroFaceMesh =
          mesh.name === 'h_L_eye' ||
          mesh.name === 'h_R_eye' ||
          mesh.name === 'h_L_gland' ||
          mesh.name === 'h_R_gland' ||
          mesh.name === 'h_TeethUp' ||
          mesh.name === 'h_TeethDown';
        mesh.castShadow = !isMicroFaceMesh;
        mesh.receiveShadow = !isMicroFaceMesh;
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          mesh.frustumCulled = false;
        }

        // Clean lightweight characters (MAT_* materials): keep authored textures,
        // tint clothing layers from the appearance colors.
        const cleanMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        if (cleanMats.some((m) => (m as THREE.Material)?.name?.startsWith('MAT_'))) {
          const sk = mesh as THREE.SkinnedMesh;
          if (sk.isSkinnedMesh && sk.morphTargetDictionary && sk.morphTargetInfluences) {
            morphMeshes.push({ mesh: sk, dict: sk.morphTargetDictionary });
          }
          mesh.material = cleanMats.map((m) => {
            const orig = m as THREE.MeshStandardMaterial;
            if (!orig?.name?.startsWith('MAT_')) return orig;
            const mat = orig.clone();
            if (orig.name === 'MAT_Top') mat.color.set(shirtCol);
            else if (orig.name === 'MAT_Bottom') mat.color.set(pantsCol);
            else if (orig.name === 'MAT_Head' || orig.name === 'MAT_Body') {
              mat.color.setScalar(skinMul);
            }
            return mat;
          });
          if ((mesh.material as THREE.Material[]).length === 1) {
            mesh.material = (mesh.material as THREE.Material[])[0];
          }
          return;
        }

        if (isRocketboxScan) {
          if (mesh.name === 'Sudanese_Emama' && hideRocketboxEmama) {
            mesh.visible = false;
          }
          const sk = mesh as THREE.SkinnedMesh;
          if (sk.isSkinnedMesh && sk.morphTargetDictionary && sk.morphTargetInfluences) {
            morphMeshes.push({
              mesh: sk,
              dict: sk.morphTargetDictionary,
            });
          }
          const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const robeHex = shirtCol.getHex();
          const sMulKey = (Math.round(skinMul * 20) / 20).toFixed(2);
          const tunedMats = origMats.map((m) => {
            const orig = m as THREE.MeshStandardMaterial;
            if (!orig) return orig;
            const mName = orig.name || '';
            const isEmamaMat = mName === 'sudanese_emama';
            const isHeadMat = mName === 'sudanese_head';
            const matKey = isEmamaMat
              ? `emama_${emamaTintHex.toString(16)}`
              : isHeadMat
                ? `head_${sMulKey}`
                : `body_${robeHex.toString(16)}_${sMulKey}`;
            const cachedMat = sudaneseMatCache.get(matKey);
            if (cachedMat) return cachedMat;

            let mat: THREE.Material;
            if (isEmamaMat) {
              const emamaMaps = getSudaneseEmamaMaps(orig.map, emamaTintHex);
              mat = new THREE.MeshStandardMaterial({
                name: mName,
                color: new THREE.Color(emamaMaps ? 0xffffff : emamaTintHex),
                map: emamaMaps?.albedo ?? orig.map ?? null,
                roughnessMap: emamaMaps?.roughness ?? null,
                normalMap: orig.normalMap ?? null,
                normalScale: new THREE.Vector2(0.88, -0.88),
                roughness: emamaMaps ? 1.0 : 0.86,
                metalness: 0.0,
                vertexColors: Boolean(orig.vertexColors),
                side: THREE.DoubleSide,
                envMapIntensity: 0.36,
              });
            } else if (isHeadMat) {
              const headMaps = getSudaneseHeadMaps(orig.map, Number(sMulKey));
              mat = new THREE.MeshStandardMaterial({
                name: mName,
                color: new THREE.Color(headMaps ? 0xffffff : 0xfaf6f2),
                map: headMaps?.albedo ?? orig.map ?? null,
                roughnessMap: headMaps?.roughness ?? null,
                normalMap: orig.normalMap ?? null,
                normalScale: new THREE.Vector2(1.04, -1.04),
                roughness: headMaps ? 1.0 : 0.48,
                metalness: 0.0,
                vertexColors: Boolean(orig.vertexColors),
                side: THREE.FrontSide,
                envMapIntensity: 0.56,
              });
            } else {
              const bodyMaps = getSudaneseBodyMaps(orig.map, robeHex, Number(sMulKey));
              mat = new THREE.MeshStandardMaterial({
                name: mName,
                color: new THREE.Color(0xffffff),
                map: bodyMaps?.albedo ?? orig.map ?? null,
                roughnessMap: bodyMaps?.roughness ?? null,
                normalMap: orig.normalMap ?? null,
                normalScale: new THREE.Vector2(0.98, -0.98),
                roughness: bodyMaps ? 1.0 : 0.80,
                metalness: 0.0,
                vertexColors: Boolean(orig.vertexColors),
                side: THREE.FrontSide,
                envMapIntensity: 0.44,
              });
            }

            if (sudaneseMatCache.size >= 36) {
              const firstMatKey = sudaneseMatCache.keys().next().value;
              if (firstMatKey) sudaneseMatCache.delete(firstMatKey);
            }
            sudaneseMatCache.set(matKey, mat);
            return mat;
          });
          mesh.userData.sharedGlbMat = true;
          mesh.material = tunedMats.length === 1 ? tunedMats[0] : tunedMats;
          return;
        }

        if (isRealisticScan) {
          const sk = mesh as THREE.SkinnedMesh;
          if (sk.isSkinnedMesh && sk.morphTargetDictionary && sk.morphTargetInfluences) {
            morphMeshes.push({
              mesh: sk,
              dict: sk.morphTargetDictionary,
            });
          }
          const isEyeMesh = mesh.name === 'h_L_eye' || mesh.name === 'h_R_eye';
          const isGlandMesh = mesh.name === 'h_L_gland' || mesh.name === 'h_R_gland';
          const isTeethMesh = mesh.name === 'h_TeethUp' || mesh.name === 'h_TeethDown';
          const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const sHex = shirtCol.getHex();
          const pHex = pantsCol.getHex();
          const qSkinMul = Math.round(skinMul * 20) / 20;
          const qHairGray = Math.round(hairGrayAmt * 10) / 10;
          const baseOutfitKey = `${sHex.toString(16)}_${pHex.toString(16)}_${shoeLeatherHex.toString(16)}_${qSkinMul.toFixed(2)}_${qHairGray.toFixed(1)}`;
          const roleTag = isEyeMesh ? 'eye' : isGlandMesh ? 'gland' : isTeethMesh ? 'teeth' : 'body';
          const tunedMats = origMats.map((m) => {
            const orig = m as THREE.MeshStandardMaterial;
            if (!orig) return orig;
            const matKey = `${roleTag}_${baseOutfitKey}`;
            const cachedMat = realisticMatCache.get(matKey);
            if (cachedMat) return cachedMat;

            const bodyMaps = getEnhancedRealisticBodyMaps(orig.map, {
              shirtHex: sHex,
              pantsHex: pHex,
              shoeHex: shoeLeatherHex,
              skinMul: qSkinMul,
              hairGrayAmt: qHairGray,
            });
            let mat: THREE.Material;
            if (isEyeMesh) {
              mat = new THREE.MeshStandardMaterial({
                map: bodyMaps?.albedo ?? orig.map ?? null,
                normalMap: orig.normalMap ?? null,
                normalScale: orig.normalScale ? orig.normalScale.clone() : new THREE.Vector2(1, 1),
                roughness: 0.04,
                metalness: 0.0,
                side: THREE.FrontSide,
                envMapIntensity: 1.12,
              });
            } else if (isGlandMesh) {
              mat = new THREE.MeshStandardMaterial({
                map: bodyMaps?.albedo ?? orig.map ?? null,
                normalMap: orig.normalMap ?? null,
                normalScale: orig.normalScale ? orig.normalScale.clone() : new THREE.Vector2(1, 1),
                roughness: 0.14,
                metalness: 0.0,
                side: THREE.FrontSide,
                envMapIntensity: 0.78,
              });
            } else if (isTeethMesh) {
              mat = new THREE.MeshStandardMaterial({
                color: 0xfbfaf6,
                map: bodyMaps?.albedo ?? orig.map ?? null,
                normalMap: orig.normalMap ?? null,
                normalScale: orig.normalScale ? orig.normalScale.clone() : new THREE.Vector2(0.85, 0.85),
                roughness: 0.22,
                metalness: 0.0,
                side: THREE.FrontSide,
                envMapIntensity: 0.62,
              });
            } else {
              mat = new THREE.MeshStandardMaterial({
                map: bodyMaps?.albedo ?? orig.map ?? null,
                normalMap: orig.normalMap ?? null,
                normalScale: orig.normalScale
                  ? orig.normalScale.clone().multiplyScalar(0.95)
                  : new THREE.Vector2(0.95, 0.95),
                roughnessMap: bodyMaps?.roughness ?? null,
                roughness: bodyMaps ? 1.0 : 0.70,
                metalness: 0.0,
                side: THREE.FrontSide,
                envMapIntensity: 0.50,
              });
            }

            if (realisticMatCache.size >= 48) {
              const firstMatKey = realisticMatCache.keys().next().value;
              if (firstMatKey) realisticMatCache.delete(firstMatKey);
            }
            realisticMatCache.set(matKey, mat);
            return mat;
          });
          mesh.userData.sharedGlbMat = true;
          mesh.material = tunedMats.length === 1 ? tunedMats[0] : tunedMats;
          return;
        }

        const meshName = mesh.name || '';
        const parentName = mesh.parent?.name || '';
        const isSuitBody = meshName.startsWith('Suit_Body') || parentName === 'Suit_Body';
        const isCasualBody = meshName.startsWith('Casual2_Body') || parentName === 'Casual2_Body';
        const isBodyMesh = isSuitBody || isCasualBody;
        const isSuitLegs = meshName.startsWith('Suit_Legs') || parentName === 'Suit_Legs';
        const isCasualLegs = meshName.startsWith('Casual2_Legs') || parentName === 'Casual2_Legs';
        const isSuitFeet = meshName.startsWith('Suit_Feet') || parentName === 'Suit_Feet';
        const isCasualFeet = meshName.startsWith('Casual2_Feet') || parentName === 'Casual2_Feet';

        if (
          (isSuitLegs || isCasualLegs) &&
          (mesh as THREE.SkinnedMesh).isSkinnedMesh
        ) {
          legSkinnedMesh = mesh as THREE.SkinnedMesh;
          if (hideSuitLegs) {
            mesh.visible = false;
          }
        }

        const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const hasSkinOnly =
          origMats.length === 1 && (origMats[0] as THREE.Material | undefined)?.name === 'Skin';

        if (
          (medicalWear === 'scrubs' || medicalWear === 'lab_coat') &&
          isBodyMesh &&
          !hasSkinOnly
        ) {
          // Tuck central chest, V-lapels & dress-shirt collar smoothly inside while keeping shoulders/sleeves & neck Skin untouched
          const clonedGeom = mesh.geometry.clone();
          const posAttr = clonedGeom.getAttribute('position') as THREE.BufferAttribute;
          if (posAttr) {
            for (let vi = 0; vi < posAttr.count; vi++) {
              const vx = posAttr.getX(vi);
              const vy = posAttr.getY(vi);
              let vz = posAttr.getZ(vi);
              const xBound = vz >= 0.0140 ? 0.00105 : 0.00162;
              const maxZ = isSuitBody ? (isFemaleLook ? 0.01518 : 0.01555) : 0.0140;
              if (vz < maxZ && Math.abs(vx) < xBound) {
                const tuckT = THREE.MathUtils.clamp((maxZ - vz) / 0.0007, 0.35, 1);
                const shrink = 1 - (isSuitBody ? 0.30 : 0.26) * tuckT;
                const cy = isFemaleLook ? -0.00066 : -0.00046;
                if (isSuitBody && !isFemaleLook && vz >= 0.0148 && Math.abs(vx) < 0.00086) {
                  // Pull tall male suit shirt collar tips slightly below z=0.01515 lab-coat neck ring
                  vz -= 0.00042;
                }
                posAttr.setXYZ(vi, vx * shrink, cy + (vy - cy) * shrink, vz);
              }
            }
            posAttr.needsUpdate = true;
            clonedGeom.computeVertexNormals();
          }
          mesh.geometry = clonedGeom;
          mesh.userData.sharedGlbGeom = false;
        }

        const clonedMats = origMats.map((m) => {
          const orig = m as THREE.MeshStandardMaterial;
          const mName = orig.name || '';
          let targetHex = orig.color ? orig.color.getHex() : 0xcbd5e1;
          let mat: THREE.MeshStandardMaterial;

          if (mName === 'Skin') {
            if (meshName.includes('Feet') && isFemaleLook) {
              mat = makeLeatherMat(0x1f1916, appearance, 0.50);
            } else {
              mat = makeSkinMat(skinCol.getHex(), appearance, 0.55);
            }
          } else if (mName === 'Skin_Darker') {
            mat = makeSkinMat(darkerSkinCol.getHex(), appearance, 0.56);
          } else if (mName === 'Eye' || (mName === 'Brown' && (meshName.includes('Head') || parentName.includes('Head')))) {
            // Hide flat low-poly GLB eye cube; replaced by anatomically sculpted 3D sclera/iris/eyelid eyes
            mat = sMats.invisibleMat;
          } else if (mName === 'Eyebrows' || (mName === 'Hair_Brown' && (meshName.includes('Head') || parentName.includes('Head')))) {
            // Hide boxy GLB eyebrow rectangles; replaced by sculpted curved 3D eyebrows (or hidden behind niqab band)
            mat = sMats.invisibleMat;
          } else if (mName === 'Hair' || mName === 'Hair_Blond' || mName === 'Hair_Brown') {
            if (isFemaleLook && effectiveHijab && mName === 'Hair_Blond') {
              // Completely hide hair mesh under Tarha/Sheila so zero stray tufts clip out
              mat = sMats.invisibleMat;
            } else {
              mat = new THREE.MeshStandardMaterial({
                color: hairCol.getHex(),
                bumpMap: getHairStrandBump(),
                bumpScale: 0.0028,
                roughness: 0.52,
                metalness: 0.02,
                envMapIntensity: 0.48,
              });
            }
          } else if (medicalWear === 'lab_coat') {
            if (isFemaleLook) {
              if ((mName === 'Black' || mName === 'White') && isSuitBody) {
                // Full pure white medical lab coat sleeves/shoulders/neck with zero inner shirt showing
                mat = makeClothMat(0xf2f4f7, appearance, 0.72, 0.36);
              } else if (mName === 'Black' && isSuitLegs) {
                mat = makeClothMat(pantsCol.getHex(), appearance, 0.82, 0.38);
              } else if (isSuitFeet) {
                mat = makeLeatherMat(0x1b1918, appearance, 0.40);
              } else {
                mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.75, 0.35);
              }
            } else {
              if ((mName === 'Suit' || mName === 'White') && isSuitBody) {
                // Full pure white medical lab coat sleeves/shoulders/neck with zero inner shirt showing
                mat = makeClothMat(0xf2f4f7, appearance, 0.72, 0.36);
              } else if (mName === 'Tie') {
                mat = sMats.invisibleMat;
              } else if (mName === 'Suit' && isSuitLegs) {
                mat = makeClothMat(pantsCol.getHex(), appearance, 0.82, 0.38);
              } else if (mName === 'Red_Dark' || mName === 'Black') {
                mat = makeLeatherMat(0x1b1918, appearance, 0.40);
              } else {
                mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.75, 0.35);
              }
            }
          } else if (medicalWear === 'scrubs') {
            if (isFemaleLook) {
              if ((mName === 'Black' || mName === 'White') && isSuitBody) {
                // Unified cohesive scrub top across shoulders, chest, sleeves & collar (no blazer cutaway)
                mat = makeClothMat(shirtCol.getHex(), appearance, 0.78, 0.46);
              } else if (mName === 'Black' && isSuitLegs) {
                mat = makeClothMat(pantsCol.getHex(), appearance, 0.82, 0.40);
              } else if (isSuitFeet) {
                mat = makeLeatherMat(0x1e293b, appearance, 0.42);
              } else {
                mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.76, 0.35);
              }
            } else {
              if (mName === 'LightBrown' || (mName === 'Suit' && isSuitBody)) {
                mat = makeClothMat(shirtCol.getHex(), appearance, 0.78, 0.46);
              } else if (mName === 'White' && isBodyMesh) {
                mat = makeClothMat(shirtCol.getHex(), appearance, 0.78, 0.45);
              } else if (mName === 'LightBlue' || (mName === 'Suit' && isSuitLegs)) {
                mat = makeClothMat(pantsCol.getHex(), appearance, 0.82, 0.40);
              } else if (mName === 'White' && isCasualFeet) {
                mat = makeLeatherMat(0xedf1f5, appearance, 0.48);
              } else if (mName === 'Red_Dark' || mName === 'Black') {
                mat = makeLeatherMat(0x1e293b, appearance, 0.44);
              } else {
                mat = orig.clone();
              }
            }
          } else if (outfitStyle === 'jalabiya') {
            if (mName === 'Suit' || mName === 'White' || mName === 'Tie') {
              mat = makeClothMat(shirtCol.getHex(), appearance, 0.84, 0.52);
            } else if (mName === 'Black') {
              mat = makeLeatherMat(0x3a2618, appearance, 0.48);
            } else {
              mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.78, 0.35);
            }
          } else if (outfitStyle === 'abaya') {
            if ((mName === 'Black' || mName === 'White') && isSuitBody) {
              mat = makeClothMat(shirtCol.getHex(), appearance, 0.82, 0.58);
            } else if (isSuitFeet) {
              mat = makeLeatherMat(0x181615, appearance, 0.48);
            } else {
              mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.82, 0.4);
            }
          } else if (outfitStyle === 'abaya_open') {
            if (mName === 'Black' && isSuitBody) {
              mat = makeClothMat(shirtCol.getHex(), appearance, 0.82, 0.58);
            } else if (mName === 'White' && isSuitBody) {
              mat = makeClothMat(pantsCol.getHex(), appearance, 0.76, 0.46);
            } else if (mName === 'Black' && isSuitLegs) {
              mat = makeClothMat(0x1e293b, appearance, 0.82, 0.36);
            } else if (isSuitFeet) {
              mat = makeLeatherMat(0x1f1916, appearance, 0.46);
            } else {
              mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.82, 0.4);
            }
          } else if (outfitStyle === 'dress') {
            if ((mName === 'Black' || mName === 'White') && isSuitBody) {
              mat = makeClothMat(shirtCol.getHex(), appearance, 0.82, 0.58);
            } else if (isSuitFeet) {
              mat = makeLeatherMat(0x27201c, appearance, 0.48);
            } else {
              mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.8, 0.4);
            }
          } else if (outfitStyle === 'sudanese_thobe') {
            if (mName === 'Black' && isSuitBody) {
              mat = makeClothMat(pantsCol.getHex(), appearance, 0.82, 0.48);
            } else if (mName === 'White' && isSuitBody) {
              const innerNeckHex = pantsCol.clone().lerp(new THREE.Color(0xffffff), 0.14).getHex();
              mat = makeClothMat(innerNeckHex, appearance, 0.82, 0.48);
            } else if (isSuitFeet) {
              mat = makeLeatherMat(shoeLeatherHex, appearance, 0.5);
            } else {
              mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.82, 0.45);
            }
          } else if (isFemaleLook) {
            if (mName === 'Black' && isSuitBody) {
              mat = makeClothMat(shirtCol.getHex(), appearance, 0.76, 0.46);
            } else if (mName === 'White' && isSuitBody) {
              const collarTint = appearance.isPlayer
                ? shirtCol.clone().lerp(new THREE.Color(0xffffff), 0.24).getHex()
                : contrastInnerHex;
              mat = makeClothMat(collarTint, appearance, 0.76, 0.46);
            } else if (mName === 'Black' && isSuitLegs) {
              mat = makeClothMat(pantsCol.getHex(), appearance, 0.82, 0.36);
            } else if (isSuitFeet) {
              mat = makeLeatherMat(shoeLeatherHex, appearance, 0.42);
            } else {
              mat = makeClothMat(targetHex, appearance, orig.roughness ?? 0.8, 0.35);
            }
          } else {
            if (mName === 'LightBrown' || (mName === 'Suit' && isSuitBody)) {
              mat = makeClothMat(shirtCol.getHex(), appearance, 0.78, 0.45);
            } else if (mName === 'Tie') {
              if (
                appearance.isPlayer ||
                (!appearance.isStaff && !isFemaleLook && outfitStyle === 'casual' && medicalWear === 'none' && appearance.shirtStyle === 'shirt')
              ) {
                mat = sMats.invisibleMat;
              } else {
                mat = makeClothMat(tieColorHex, appearance, 0.74, 0.52);
              }
            } else if (mName === 'White' && isSuitBody) {
              const useShirtCollarTint =
                appearance.isPlayer ||
                (!appearance.isStaff && !isFemaleLook && outfitStyle === 'casual' && medicalWear === 'none' && appearance.shirtStyle === 'shirt');
              const innerTint = useShirtCollarTint
                ? shirtCol.clone().lerp(new THREE.Color(0xffffff), 0.24).getHex()
                : contrastInnerHex;
              mat = makeClothMat(innerTint, appearance, 0.76, 0.45);
            } else if (mName === 'LightBlue' || (mName === 'Suit' && isSuitLegs)) {
              mat = makeClothMat(pantsCol.getHex(), appearance, 0.82, 0.34);
            } else if (mName === 'Red_Dark' || mName === 'Black') {
              mat = makeLeatherMat(shoeLeatherHex, appearance, 0.42);
            } else {
              mat = orig.clone();
            }
          }

          if (mat !== sMats.invisibleMat) {
            mat.name = mName;
          }
          return mat;
        });

        mesh.userData.sharedGlbMat = clonedMats.every((cm) => cm === sMats.invisibleMat);
        mesh.material = clonedMats.length === 1 ? clonedMats[0] : clonedMats;
      }
    });

    // Build SkinnedMesh garments directly on stylized character's skeleton (zero leg/hip clipping!)
    if (!isRealisticScan && legSkinnedMesh && medicalWear === 'lab_coat') {
      // Full closed buttoned white medical lab coat from neck collar cleanly down to mid-thigh (zero inner shirt!)
      createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
        colorHex: 0xf2f4f7,
        zTop: 0.01515,
        zBot: 0.0054,
        topRx: isFemaleLook ? 0.00098 : 0.00108,
        topRy: isFemaleLook ? 0.00074 : 0.00088,
        topCy: isFemaleLook ? -0.00054 : -0.00035,
        chestZ: 0.0136,
        chestRx: isFemaleLook ? 0.00126 : 0.00150,
        chestRy: isFemaleLook ? 0.00112 : 0.00118,
        chestCy: isFemaleLook ? -0.00086 : -0.00062,
        midRx: isFemaleLook ? 0.00172 : 0.00180,
        midRy: isFemaleLook ? 0.00132 : 0.00136,
        botRx: isFemaleLook ? 0.00210 : 0.00214,
        botRy: isFemaleLook ? 0.00146 : 0.00150,
        botCy: -0.00054,
        openFrontGapRad: 0,
        pleated: false,
      });
    } else if (!isRealisticScan && legSkinnedMesh && medicalWear === 'scrubs') {
      if (isFemaleLook) {
        // Female full seamless clinical scrub top from neck collar down cleanly over scrub pants (zero blazer/shirt!)
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.01515,
          zBot: 0.0080,
          topRx: 0.00096,
          topRy: 0.00072,
          topCy: -0.00054,
          chestZ: 0.0136,
          chestRx: 0.00124,
          chestRy: 0.00110,
          chestCy: -0.00086,
          midRx: 0.00162,
          midRy: 0.00128,
          botRx: 0.00190,
          botRy: 0.00126,
          botCy: -0.00052,
          pleated: false,
        });
      } else {
        // Male scrubs over Casual2 pullover base
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.0138,
          zBot: 0.0080,
          topRx: 0.00144,
          topRy: 0.00112,
          midRx: 0.00162,
          midRy: 0.00128,
          botRx: 0.00184,
          botRy: 0.00120,
          topCy: -0.00064,
          botCy: -0.00056,
          pleated: false,
        });
      }
    } else if (!isRealisticScan && legSkinnedMesh && medicalWear === 'none') {
      if (outfitStyle === 'abaya') {
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.0134,
          zBot: 0.0012,
          topRx: 0.00126,
          topRy: 0.00096,
          midRx: 0.00186,
          midRy: 0.00138,
          botRx: 0.00246,
          botRy: 0.00168,
          topCy: -0.00084,
          botCy: -0.00056,
          closeBottomCap: true,
          accentHemHex:
            !effectiveNiqab && !appearance.isPlayer && (appearance.variantSeed || 0) % 2 === 0
              ? 0xc59b57
              : undefined,
        });
      } else if (outfitStyle === 'abaya_open') {
        // Soft ivory/light inner tunic tucked over trousers + flowing open-front Abaya outer coat
        if (appearance.isPlayer) {
          createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
            colorHex: pantsCol.getHex(),
            zTop: 0.0128,
            zBot: 0.0082,
            topRx: 0.00120,
            topRy: 0.00090,
            midRx: 0.00158,
            midRy: 0.00122,
            botRx: 0.00188,
            botRy: 0.00120,
            topCy: -0.00082,
            botCy: -0.00054,
            pleated: false,
          });
        }
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.0134,
          zBot: 0.0013,
          topRx: 0.00130,
          topRy: 0.00100,
          midRx: 0.00196,
          midRy: 0.00144,
          botRx: 0.00258,
          botRy: 0.00174,
          topCy: -0.00084,
          botCy: -0.00056,
          openFrontGapRad: 0.36,
        });
      } else if (outfitStyle === 'dress') {
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.0128,
          zBot: 0.0016,
          topRx: 0.00124,
          topRy: 0.00094,
          midRx: 0.00184,
          midRy: 0.00138,
          botRx: 0.00246,
          botRy: 0.00166,
          topCy: -0.00082,
          botCy: -0.00055,
          closeBottomCap: true,
        });
      } else if (outfitStyle === 'sudanese_thobe') {
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.0128,
          zBot: 0.0014,
          topRx: 0.00124,
          topRy: 0.00094,
          midRx: 0.00184,
          midRy: 0.00138,
          botRx: 0.00232,
          botRy: 0.00162,
          topCy: -0.00082,
          botCy: -0.00056,
          closeBottomCap: true,
          accentHemHex: thobeKenarHex,
        });
      } else if (outfitStyle === 'casual' && isFemaleLook) {
        // Full modest hip-length blouse contoured seamlessly over trousers
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.0128,
          zBot: 0.0082,
          topRx: 0.00118,
          topRy: 0.00088,
          midRx: 0.00160,
          midRy: 0.00124,
          botRx: 0.00188,
          botRy: 0.00122,
          topCy: -0.00082,
          botCy: -0.00052,
          pleated: false,
        });
      } else if (outfitStyle === 'jalabiya') {
        createSkinnedGarmentMesh(legSkinnedMesh, appearance, {
          colorHex: shirtCol.getHex(),
          zTop: 0.0116,
          zBot: 0.0014,
          topRx: 0.00158,
          topRy: 0.00126,
          midRx: 0.00198,
          midRy: 0.00146,
          botRx: 0.00236,
          botRy: 0.00164,
          topCy: -0.00062,
          botCy: -0.00056,
          closeBottomCap: true,
          accentHemHex: 0xd6c7a8,
        });
      }
    }

    // Map bone names cleanly (supports both legacy Quaternius/Kenney and Mixamo/VALID human skeletons)
    const canonicalBoneMap: Record<string, string> = {
      Hips: 'Hips',
      Spine: 'Abdomen',
      Spine1: 'Torso',
      Spine2: 'Chest',
      Torso: 'Torso',
      Chest: 'Chest',
      Neck: 'Neck',
      Head: 'Head',
      LeftEye: 'EyeL',
      RightEye: 'EyeR',
      ShoulderL: 'ShoulderL',
      'Shoulder.L': 'ShoulderL',
      LeftShoulder: 'ShoulderL',
      ShoulderR: 'ShoulderR',
      'Shoulder.R': 'ShoulderR',
      RightShoulder: 'ShoulderR',
      UpperArmL: 'UpperArmL',
      'UpperArm.L': 'UpperArmL',
      LeftArm: 'UpperArmL',
      LowerArmL: 'LowerArmL',
      'LowerArm.L': 'LowerArmL',
      LeftForeArm: 'LowerArmL',
      HandL: 'HandL',
      'Hand.L': 'HandL',
      WristL: 'HandL',
      'Wrist.L': 'HandL',
      LeftHand: 'HandL',
      UpperArmR: 'UpperArmR',
      'UpperArm.R': 'UpperArmR',
      RightArm: 'UpperArmR',
      LowerArmR: 'LowerArmR',
      'LowerArm.R': 'LowerArmR',
      RightForeArm: 'LowerArmR',
      HandR: 'HandR',
      'Hand.R': 'HandR',
      WristR: 'HandR',
      'Wrist.R': 'HandR',
      RightHand: 'HandR',
      Index1L: 'Index1L',
      'Index1.L': 'Index1L',
      LeftHandIndex1: 'Index1L',
      Index2L: 'Index2L',
      'Index2.L': 'Index2L',
      LeftHandIndex2: 'Index2L',
      Index3L: 'Index3L',
      'Index3.L': 'Index3L',
      LeftHandIndex3: 'Index3L',
      Middle1L: 'Middle1L',
      'Middle1.L': 'Middle1L',
      LeftHandMiddle1: 'Middle1L',
      Middle2L: 'Middle2L',
      'Middle2.L': 'Middle2L',
      LeftHandMiddle2: 'Middle2L',
      Middle3L: 'Middle3L',
      'Middle3.L': 'Middle3L',
      LeftHandMiddle3: 'Middle3L',
      Ring1L: 'Ring1L',
      'Ring1.L': 'Ring1L',
      LeftHandRing1: 'Ring1L',
      Ring2L: 'Ring2L',
      'Ring2.L': 'Ring2L',
      LeftHandRing2: 'Ring2L',
      Ring3L: 'Ring3L',
      'Ring3.L': 'Ring3L',
      LeftHandRing3: 'Ring3L',
      Pinky1L: 'Pinky1L',
      'Pinky1.L': 'Pinky1L',
      LeftHandPinky1: 'Pinky1L',
      Pinky2L: 'Pinky2L',
      'Pinky2.L': 'Pinky2L',
      LeftHandPinky2: 'Pinky2L',
      Pinky3L: 'Pinky3L',
      'Pinky3.L': 'Pinky3L',
      LeftHandPinky3: 'Pinky3L',
      Thumb1L: 'Thumb1L',
      'Thumb1.L': 'Thumb1L',
      LeftHandThumb1: 'Thumb1L',
      Thumb2L: 'Thumb2L',
      'Thumb2.L': 'Thumb2L',
      LeftHandThumb2: 'Thumb2L',
      Thumb3L: 'Thumb3L',
      'Thumb3.L': 'Thumb3L',
      LeftHandThumb3: 'Thumb3L',
      Index1R: 'Index1R',
      'Index1.R': 'Index1R',
      RightHandIndex1: 'Index1R',
      Index2R: 'Index2R',
      'Index2.R': 'Index2R',
      RightHandIndex2: 'Index2R',
      Index3R: 'Index3R',
      'Index3.R': 'Index3R',
      RightHandIndex3: 'Index3R',
      Middle1R: 'Middle1R',
      'Middle1.R': 'Middle1R',
      RightHandMiddle1: 'Middle1R',
      Middle2R: 'Middle2R',
      'Middle2.R': 'Middle2R',
      RightHandMiddle2: 'Middle2R',
      Middle3R: 'Middle3R',
      'Middle3.R': 'Middle3R',
      RightHandMiddle3: 'Middle3R',
      Ring1R: 'Ring1R',
      'Ring1.R': 'Ring1R',
      RightHandRing1: 'Ring1R',
      Ring2R: 'Ring2R',
      'Ring2.R': 'Ring2R',
      RightHandRing2: 'Ring2R',
      Ring3R: 'Ring3R',
      'Ring3.R': 'Ring3R',
      RightHandRing3: 'Ring3R',
      Pinky1R: 'Pinky1R',
      'Pinky1.R': 'Pinky1R',
      RightHandPinky1: 'Pinky1R',
      Pinky2R: 'Pinky2R',
      'Pinky2.R': 'Pinky2R',
      RightHandPinky2: 'Pinky2R',
      Pinky3R: 'Pinky3R',
      'Pinky3.R': 'Pinky3R',
      RightHandPinky3: 'Pinky3R',
      Thumb1R: 'Thumb1R',
      'Thumb1.R': 'Thumb1R',
      RightHandThumb1: 'Thumb1R',
      Thumb2R: 'Thumb2R',
      'Thumb2.R': 'Thumb2R',
      RightHandThumb2: 'Thumb2R',
      Thumb3R: 'Thumb3R',
      'Thumb3.R': 'Thumb3R',
      RightHandThumb3: 'Thumb3R',
      UpperLegL: 'UpperLegL',
      'UpperLeg.L': 'UpperLegL',
      LeftUpLeg: 'UpperLegL',
      LowerLegL: 'LowerLegL',
      'LowerLeg.L': 'LowerLegL',
      LeftLeg: 'LowerLegL',
      FootL: 'FootL',
      'Foot.L': 'FootL',
      LeftFoot: 'FootL',
      LeftToeBase: 'ToeL',
      UpperLegR: 'UpperLegR',
      'UpperLeg.R': 'UpperLegR',
      RightUpLeg: 'UpperLegR',
      LowerLegR: 'LowerLegR',
      'LowerLeg.R': 'LowerLegR',
      RightLeg: 'LowerLegR',
      FootR: 'FootR',
      'Foot.R': 'FootR',
      RightFoot: 'FootR',
      RightToeBase: 'ToeR',
      // Rocketbox Bip01 humanoid rig (GLTFLoader replaces spaces with underscores)
      Bip01_Pelvis: 'Hips',
      Bip01_Spine: 'Abdomen',
      Bip01_Spine1: 'Torso',
      Bip01_Spine2: 'Chest',
      Bip01_Neck: 'Neck',
      Bip01_Head: 'Head',
      Bip01_LEye: 'EyeL',
      Bip01_REye: 'EyeR',
      Bip01_L_Clavicle: 'ShoulderL',
      Bip01_L_UpperArm: 'UpperArmL',
      Bip01_L_Forearm: 'LowerArmL',
      Bip01_L_Hand: 'HandL',
      Bip01_R_Clavicle: 'ShoulderR',
      Bip01_R_UpperArm: 'UpperArmR',
      Bip01_R_Forearm: 'LowerArmR',
      Bip01_R_Hand: 'HandR',
      Bip01_L_Finger0: 'Thumb1L',
      Bip01_L_Finger01: 'Thumb2L',
      Bip01_L_Finger02: 'Thumb3L',
      Bip01_L_Finger1: 'Index1L',
      Bip01_L_Finger11: 'Index2L',
      Bip01_L_Finger12: 'Index3L',
      Bip01_L_Finger2: 'Middle1L',
      Bip01_L_Finger21: 'Middle2L',
      Bip01_L_Finger22: 'Middle3L',
      Bip01_L_Finger3: 'Ring1L',
      Bip01_L_Finger31: 'Ring2L',
      Bip01_L_Finger32: 'Ring3L',
      Bip01_L_Finger4: 'Pinky1L',
      Bip01_L_Finger41: 'Pinky2L',
      Bip01_L_Finger42: 'Pinky3L',
      Bip01_R_Finger0: 'Thumb1R',
      Bip01_R_Finger01: 'Thumb2R',
      Bip01_R_Finger02: 'Thumb3R',
      Bip01_R_Finger1: 'Index1R',
      Bip01_R_Finger11: 'Index2R',
      Bip01_R_Finger12: 'Index3R',
      Bip01_R_Finger2: 'Middle1R',
      Bip01_R_Finger21: 'Middle2R',
      Bip01_R_Finger22: 'Middle3R',
      Bip01_R_Finger3: 'Ring1R',
      Bip01_R_Finger31: 'Ring2R',
      Bip01_R_Finger32: 'Ring3R',
      Bip01_R_Finger4: 'Pinky1R',
      Bip01_R_Finger41: 'Pinky2R',
      Bip01_R_Finger42: 'Pinky3R',
      Bip01_L_Thigh: 'UpperLegL',
      Bip01_L_Calf: 'LowerLegL',
      Bip01_L_Foot: 'FootL',
      Bip01_L_Toe0: 'ToeL',
      Bip01_R_Thigh: 'UpperLegR',
      Bip01_R_Calf: 'LowerLegR',
      Bip01_R_Foot: 'FootR',
      Bip01_R_Toe0: 'ToeR',
    };
    // Proportionally slim overly broad scanned shoulders on Mixamo asset while keeping Rocketbox natural proportions
    if (isRealisticScan && !isRocketboxScan) {
      skinnedModel.traverse((obj) => {
        if (obj.name === 'LeftArm' || obj.name === 'RightArm') {
          obj.position.multiplyScalar(0.84);
        }
      });
    }
    skinnedModel.updateMatrixWorld(true);
    const bones: Record<string, SkinnedBoneRef> = {};
    skinnedModel.traverse((obj) => {
      const canonical = canonicalBoneMap[obj.name];
      if (canonical && !bones[canonical]) {
        const restWorldQ = new THREE.Quaternion();
        obj.getWorldQuaternion(restWorldQ);
        bones[canonical] = {
          bone: obj,
          restQuat: obj.quaternion.clone(),
          restWorldQ,
          invWorldQ: restWorldQ.clone().invert(),
        };
      }
    });

    // Anatomical Chest & Waist Accents keyed accurately to measured GLB + full garment chest contours
    const bustFrontZ =
      medicalWear === 'lab_coat' || medicalWear === 'scrubs'
        ? isFemaleLook
          ? 0.197
          : 0.184
        : isFemaleLook
          ? 0.189
          : 0.176;
    const upperChestZ =
      medicalWear === 'lab_coat' || medicalWear === 'scrubs'
        ? isFemaleLook
          ? 0.160
          : 0.156
        : isFemaleLook
          ? 0.148
          : 0.146;
    const lowerChestZ =
      medicalWear === 'lab_coat' || medicalWear === 'scrubs'
        ? isFemaleLook
          ? 0.182
          : 0.178
        : isFemaleLook
          ? 0.168
          : 0.169;
    const collarZ =
      medicalWear === 'lab_coat' || medicalWear === 'scrubs'
        ? isFemaleLook
          ? 0.136
          : 0.132
        : isFemaleLook
          ? 0.120
          : 0.124;
    if (!isRealisticScan && bones['Chest']) {
      if (showStethoscope) {
        const medAcc = new THREE.Group();
        medAcc.scale.setScalar(0.01);
        const tubeMat = makeLeatherMat(0x1b2536, appearance, 0.40);
        const chromeMat = makeMetalMat(0xdbe2ea, appearance, 0.20, 0.88);
        const badgeMat = sMats.badgeCard;
        const lanyardBlue = sMats.lanyardBlue;

        // Stethoscope draped smoothly around the neck and resting flush outside the chest contour
        const stethCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.070, -0.055, lowerChestZ + 0.014),
          new THREE.Vector3(-0.068, 0.005, bustFrontZ + 0.004),
          new THREE.Vector3(-0.062, 0.080, upperChestZ + 0.004),
          new THREE.Vector3(-0.054, 0.132, 0.088),
          new THREE.Vector3(0, 0.146, -0.018),
          new THREE.Vector3(0.054, 0.132, 0.088),
          new THREE.Vector3(0.062, 0.080, upperChestZ + 0.004),
          new THREE.Vector3(0.068, 0.005, bustFrontZ + 0.004),
          new THREE.Vector3(0.062, -0.066, lowerChestZ + 0.014),
        ]);
        const stethTube = new THREE.Mesh(
          new THREE.TubeGeometry(stethCurve, 34, 0.0080, 10, false),
          tubeMat
        );
        const chestDiaphragm = new THREE.Mesh(
          new THREE.CylinderGeometry(0.023, 0.025, 0.012, 18),
          chromeMat
        );
        chestDiaphragm.rotation.x = Math.PI / 2 - 0.15;
        chestDiaphragm.position.set(0.062, -0.070, lowerChestZ + 0.019);
        const earTipL = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), chromeMat);
        earTipL.position.set(-0.070, -0.055, lowerChestZ + 0.014);

        // Printed THERASON ID Badge resting flush on upper-left pocket
        const badgeCard = new THREE.Mesh(sGeoms.badgeCard, badgeMat);
        badgeCard.userData.sharedGlbGeom = true;
        badgeCard.userData.sharedGlbMat = true;
        badgeCard.position.set(-0.082, -0.025, bustFrontZ + 0.002);
        badgeCard.rotation.set(isFemaleLook ? -0.10 : 0.0, -0.18, 0);
        const badgeClip = new THREE.Mesh(sGeoms.badgeClip, lanyardBlue);
        badgeClip.userData.sharedGlbGeom = true;
        badgeClip.userData.sharedGlbMat = true;
        badgeClip.position.set(-0.082, 0.004, bustFrontZ + 0.002);
        badgeClip.rotation.y = -0.18;

        // Clipped stainless clinical pen in opposite chest pocket
        const pocketPen = new THREE.Mesh(sGeoms.pocketPen, chromeMat);
        pocketPen.userData.sharedGlbGeom = true;
        pocketPen.position.set(0.078, -0.012, bustFrontZ + 0.003);
        pocketPen.rotation.z = -0.08;

        if (medicalWear === 'lab_coat') {
          const coatMat = makeClothMat(0xe7ecf2, appearance, 0.72, 0.36);
          const coatButtonMat = makeMetalMat(0xf8fafc, appearance, 0.20, 0.12);
          // Crisp buttoned medical lab coat collar, central closure placket, pockets & buttons
          const coatCollarCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.048, 0.118, collarZ),
            new THREE.Vector3(-0.022, 0.068, upperChestZ + 0.010),
            new THREE.Vector3(0, 0.036, bustFrontZ + 0.006),
            new THREE.Vector3(0.022, 0.068, upperChestZ + 0.010),
            new THREE.Vector3(0.048, 0.118, collarZ),
          ]);
          const coatCollar = new THREE.Mesh(
            new THREE.TubeGeometry(coatCollarCurve, 18, 0.011, 8, false),
            coatMat
          );
          const placketCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0.036, bustFrontZ + 0.006),
            new THREE.Vector3(0, -0.030, bustFrontZ + 0.008),
            new THREE.Vector3(0, -0.140, lowerChestZ + 0.010),
          ]);
          const placket = new THREE.Mesh(
            new THREE.TubeGeometry(placketCurve, 14, 0.009, 6, false),
            coatMat
          );
          placket.scale.set(1.3, 1.0, 0.35);
          const pocketPatch = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.048, 0.007), coatMat);
          pocketPatch.position.set(0.078, -0.038, bustFrontZ + 0.004);
          pocketPatch.rotation.y = 0.16;
          medAcc.add(coatCollar, placket, pocketPatch);

          for (const [by, bz] of [
            [0.018, bustFrontZ + 0.009],
            [-0.045, bustFrontZ + 0.007],
            [-0.110, lowerChestZ + 0.012],
          ] as Array<[number, number]>) {
            const btn = new THREE.Mesh(sGeoms.buttonCyl, coatButtonMat);
            btn.userData.sharedGlbGeom = true;
            btn.rotation.x = Math.PI / 2;
            btn.position.set(0, by, bz);
            medAcc.add(btn);
          }

          if (bones['Hips']) {
            const coatPockets = new THREE.Group();
            coatPockets.scale.setScalar(0.01);
            for (const side of [-1, 1]) {
              const cp = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.074, 0.007), coatMat);
              cp.position.set(side * 0.094, -0.045, isFemaleLook ? 0.168 : 0.164);
              cp.rotation.y = side * 0.36;
              coatPockets.add(cp);
            }
            bones['Hips'].bone.add(coatPockets);
          }
        } else if (medicalWear === 'scrubs') {
          const trimHex = shirtCol.clone().lerp(new THREE.Color(0xffffff), 0.16).getHex();
          const trimMat = makeClothMat(trimHex, appearance, 0.76, 0.45);
          const vTrimCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.046, 0.116, collarZ + 0.004),
            new THREE.Vector3(-0.024, 0.062, upperChestZ + 0.008),
            new THREE.Vector3(0, 0.026, bustFrontZ + 0.006),
            new THREE.Vector3(0.024, 0.062, upperChestZ + 0.008),
            new THREE.Vector3(0.046, 0.116, collarZ + 0.004),
          ]);
          const vNeckTrim = new THREE.Mesh(
            new THREE.TubeGeometry(vTrimCurve, 18, 0.009, 8, false),
            trimMat
          );
          const scrubPocket = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.046, 0.007), trimMat);
          scrubPocket.position.set(0.078, -0.036, bustFrontZ + 0.004);
          scrubPocket.rotation.y = 0.16;
          medAcc.add(vNeckTrim, scrubPocket);

          if (bones['Hips']) {
            // Double tailored lower hip scrub pockets seated flush on the contoured tunic
            const hipPockets = new THREE.Group();
            hipPockets.scale.setScalar(0.01);
            const hpMat = makeClothMat(trimHex, appearance, 0.76, 0.45);
            for (const side of [-1, 1]) {
              const hp = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.068, 0.007), hpMat);
              hp.position.set(side * 0.088, -0.025, isFemaleLook ? 0.164 : 0.160);
              hp.rotation.y = side * 0.36;
              hipPockets.add(hp);
            }
            bones['Hips'].bone.add(hipPockets);
          }
        }

        medAcc.add(stethTube, chestDiaphragm, earTipL, badgeCard, badgeClip, pocketPen);
        bones['Chest'].bone.add(medAcc);
      } else if (
        (appearance.isPlayer && outfitStyle === 'casual') ||
        (!appearance.isStaff &&
          !isFemaleLook &&
          outfitStyle === 'casual' &&
          medicalWear === 'none' &&
          appearance.shirtStyle === 'shirt')
      ) {
        // Tailored contoured shirt collar + central button placket flush outside male/female chest
        const shirtGrp = new THREE.Group();
        shirtGrp.scale.setScalar(0.01);
        const collarMat = makeClothMat(
          shirtCol.clone().lerp(new THREE.Color(0xffffff), 0.16).getHex(),
          appearance,
          0.74,
          0.45
        );
        const buttonMat = makeMetalMat(0xf8fafc, appearance, 0.22, 0.15);
        const collarCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.046, 0.125, collarZ - 0.004),
          new THREE.Vector3(-0.024, 0.090, upperChestZ + 0.002),
          new THREE.Vector3(0, 0.068, upperChestZ + 0.012),
          new THREE.Vector3(0.024, 0.090, upperChestZ + 0.002),
          new THREE.Vector3(0.046, 0.125, collarZ - 0.004),
        ]);
        const collarMesh = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 18, 0.011, 8, false), collarMat);
        const placketCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.068, upperChestZ + 0.012),
          new THREE.Vector3(0, -0.018, bustFrontZ - 0.004),
          new THREE.Vector3(0, -0.145, lowerChestZ + 0.002),
        ]);
        const placket = new THREE.Mesh(new THREE.TubeGeometry(placketCurve, 14, 0.0095, 6, false), collarMat);
        placket.scale.set(1.25, 1.0, 0.35);
        shirtGrp.add(collarMesh, placket);
        for (const [by, bz] of [
          [0.052, upperChestZ + 0.016],
          [0.002, bustFrontZ - 0.001],
          [-0.055, lowerChestZ + 0.006],
          [-0.115, lowerChestZ + 0.004],
        ] as Array<[number, number]>) {
          const btn = new THREE.Mesh(sGeoms.buttonCyl, buttonMat);
          btn.userData.sharedGlbGeom = true;
          btn.rotation.x = Math.PI / 2;
          btn.position.set(0, by, bz);
          shirtGrp.add(btn);
        }
        bones['Chest'].bone.add(shirtGrp);

        if (bones['Hips']) {
          const beltGrp = new THREE.Group();
          beltGrp.scale.setScalar(0.01);
          const beltLeather = makeLeatherMat(0x221b17, appearance, 0.38);
          const buckleMetal = makeMetalMat(0xd4d4d8, appearance, 0.22, 0.88);
          const beltBand = new THREE.Mesh(sGeoms.beltStrap, beltLeather);
          beltBand.userData.sharedGlbGeom = true;
          beltBand.scale.set(1.02, 1.0, 0.80);
          beltBand.position.set(0, 0.072, 0.062);
          const buckle = new THREE.Mesh(sGeoms.beltBuckle, buckleMetal);
          buckle.userData.sharedGlbGeom = true;
          buckle.position.set(0, 0.072, 0.184);
          beltGrp.add(beltBand, buckle);
          bones['Hips'].bone.add(beltGrp);
        }
      } else if (appearance.isPlayer && outfitStyle === 'abaya_open') {
        // Contoured draped open-abaya front panels framing the ivory inner blouse
        const openTrimGrp = new THREE.Group();
        openTrimGrp.scale.setScalar(0.01);
        const trimMat = makeClothMat(
          shirtCol.clone().multiplyScalar(0.86).getHex(),
          appearance,
          0.80,
          0.55
        );
        for (const side of [-1, 1]) {
          const panelCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.044, 0.114, collarZ + 0.004),
            new THREE.Vector3(side * 0.050, 0.015, bustFrontZ + 0.004),
            new THREE.Vector3(side * 0.046, -0.120, lowerChestZ + 0.006),
          ]);
          const panelMesh = new THREE.Mesh(
            new THREE.TubeGeometry(panelCurve, 16, 0.015, 8, false),
            trimMat
          );
          panelMesh.scale.set(1.3, 1.0, 0.42);
          openTrimGrp.add(panelMesh);
        }
        bones['Chest'].bone.add(openTrimGrp);
      } else if (!appearance.isStaff) {
        if (outfitStyle === 'jalabiya') {
          const collarGrp = new THREE.Group();
          collarGrp.scale.setScalar(0.01);
          const jMat = makeClothMat(shirtCol.getHex(), appearance, 0.84, 0.5);
          const trimMat = makeClothMat(0xd6c7a8, appearance, 0.65, 0.35);
          const bandCollar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.084, 0.09, 0.055, 24),
            jMat
          );
          bandCollar.position.set(0, 0.145, 0.004);
          const placket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.21, 0.022), trimMat);
          placket.position.set(0, 0.038, 0.122);
          collarGrp.add(bandCollar, placket);
          bones['Chest'].bone.add(collarGrp);
        } else if (outfitStyle === 'abaya' && !effectiveNiqab && (appearance.variantSeed || 0) % 2 === 0) {
          const abayaTrimGrp = new THREE.Group();
          abayaTrimGrp.scale.setScalar(0.01);
          const embMat = makeMetalMat(0xc59b57, appearance, 0.42, 0.55);
          const trimStrip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.016), embMat);
          trimStrip.position.set(0, 0.01, 0.124);
          abayaTrimGrp.add(trimStrip);
          bones['Chest'].bone.add(abayaTrimGrp);
        } else if (outfitStyle === 'sudanese_thobe') {
          // Authentic Sudanese Thobe upper-body wrap: soft torso wrap + diagonal chest-to-left-shoulder sweep + Kenar border + draped tail
          const thobeChestGrp = new THREE.Group();
          thobeChestGrp.scale.setScalar(0.01);
          const thobeMat = makeClothMat(shirtCol.getHex(), appearance, 0.78, 0.74, true);
          const kenarMat = makeClothMat(thobeKenarHex, appearance, 0.72, 0.55, true);

          // Main wrapped torso cloth rising higher on the left (+X) side while revealing modest inner right sleeve/collar (-X)
          const torsoWrap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.132, 0.172, 0.24, 28),
            thobeMat
          );
          torsoWrap.scale.set(1.07, 1.0, 0.80);
          torsoWrap.position.set(0.004, 0.016, 0.016);
          torsoWrap.rotation.z = -0.09;
          torsoWrap.castShadow = true;

          // Diagonal front chest fold sweeping from right waist (-X) up across chest to left shoulder (+X)
          const diagCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.124, -0.072, 0.070),
            new THREE.Vector3(-0.042, -0.008, 0.126),
            new THREE.Vector3(0.044, 0.072, 0.118),
            new THREE.Vector3(0.096, 0.152, 0.046),
            new THREE.Vector3(0.090, 0.132, -0.062),
          ]);
          const diagFold = new THREE.Mesh(
            new THREE.TubeGeometry(diagCurve, 26, 0.042, 12, false),
            thobeMat
          );
          diagFold.castShadow = true;

          // Woven Kenar border edging along the upper diagonal chest fold
          const kenarCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.122, -0.056, 0.078),
            new THREE.Vector3(-0.040, 0.012, 0.134),
            new THREE.Vector3(0.046, 0.092, 0.124),
            new THREE.Vector3(0.098, 0.165, 0.050),
            new THREE.Vector3(0.092, 0.145, -0.060),
          ]);
          const kenarRibbon = new THREE.Mesh(
            new THREE.TubeGeometry(kenarCurve, 24, 0.011, 10, false),
            kenarMat
          );

          // Front-left shoulder fold bridging head drape and chest wrap
          const frontShoulderFold = new THREE.Mesh(
            new THREE.CylinderGeometry(0.046, 0.066, 0.19, 18),
            thobeMat
          );
          frontShoulderFold.scale.set(1.02, 1.0, 0.56);
          frontShoulderFold.position.set(0.098, 0.048, 0.068);
          frontShoulderFold.rotation.z = 0.14;

          // Trailing left-shoulder Thobe tail hanging gracefully down the upper-left back (+X, -Z)
          const backTailDrape = new THREE.Mesh(
            new THREE.CylinderGeometry(0.056, 0.084, 0.25, 18),
            thobeMat
          );
          backTailDrape.scale.set(1.06, 1.0, 0.46);
          backTailDrape.position.set(0.094, 0.012, -0.084);
          backTailDrape.rotation.x = 0.16;
          backTailDrape.rotation.z = 0.10;
          backTailDrape.castShadow = true;

          // Kenar woven hem band at the bottom tip of the hanging shoulder tail
          const tailKenarHem = new THREE.Mesh(
            new THREE.CylinderGeometry(0.080, 0.086, 0.026, 18),
            kenarMat
          );
          tailKenarHem.scale.set(1.06, 1.0, 0.46);
          tailKenarHem.position.set(0.106, -0.104, -0.102);
          tailKenarHem.rotation.x = 0.16;
          tailKenarHem.rotation.z = 0.10;

          thobeChestGrp.add(
            torsoWrap,
            diagFold,
            kenarRibbon,
            frontShoulderFold,
            backTailDrape,
            tailKenarHem
          );
          bones['Chest'].bone.add(thobeChestGrp);
        }
      }
    }

    // Subtle wristwatch on clinicians and select adult patients
    if (
      !isRealisticScan &&
      bones['LowerArmL'] &&
      (showStethoscope || appearance.isStaff || (!isFemaleLook && Math.abs(appearance.variantSeed || 0) % 3 === 1))
    ) {
      const watchGrp = new THREE.Group();
      watchGrp.scale.setScalar(0.01);
      const strap = new THREE.Mesh(
        sGeoms.watchStrap,
        makeLeatherMat(showStethoscope || appearance.isStaff ? 0x1e293b : 0x3a2618, appearance, 0.44)
      );
      strap.userData.sharedGlbGeom = true;
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, 0.215, 0);
      const watchFace = new THREE.Mesh(
        sGeoms.watchFace,
        makeMetalMat(0xe2e8f0, appearance, 0.25, 0.85)
      );
      watchFace.userData.sharedGlbGeom = true;
      watchFace.rotation.x = Math.PI / 2;
      watchFace.position.set(0, 0.215, 0.038);
      watchGrp.add(strap, watchFace);
      bones['LowerArmL'].bone.add(watchGrp);
    }

    if (!isRealisticScan && bones['Hips'] && outfitStyle === 'dress' && !appearance.isStaff) {
      const sashGrp = new THREE.Group();
      sashGrp.scale.setScalar(0.01);
      const sashCol = shirtCol.clone().offsetHSL(0, -0.1, -0.14);
      const sashMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.158, 0.042, 28),
        makeClothMat(sashCol.getHex(), appearance, 0.72, 0.55)
      );
      sashMesh.scale.set(1.0, 1.0, 0.82);
      sashMesh.position.set(0, 0.14, 0.068);
      sashGrp.add(sashMesh);
      bones['Hips'].bone.add(sashGrp);
    }

    let blinkLids: [THREE.Mesh, THREE.Mesh] | undefined;
    let brows: [THREE.Mesh, THREE.Mesh] | undefined;
    let mouthLower: THREE.Mesh | undefined;
    let mouthSeam: THREE.Mesh | undefined;
    let eyePivots: [THREE.Group, THREE.Group] | undefined;
    let niqabVeil: THREE.Object3D | undefined;

    // Realistic Human Facial Anatomy + Authentic Headwear, Tarha & Contoured 3D Niqab
    if (!isRealisticScan && bones['Head']) {
      // 1) Lifelike 3D Human Facial Features aligned to exact GLB face-surface Z (~0.150..0.177)
      {
        const faceGrp = new THREE.Group();
        faceGrp.scale.setScalar(0.01);
        const eyeX = isFemaleLook ? 0.0462 : 0.0443;
        const eyeY = isFemaleLook ? 0.1004 : 0.1082;
        const eyeZ = isFemaleLook ? 0.1450 : 0.1438;

        const scleraMat = sMats.sclera;
        const irisMat = sMats.iris;
        const catchlightMat = sMats.catchlight;
        const lidMat = colorMat(
          skinCol.clone().multiplyScalar(0.80).getHex(),
          0.54,
          0.0
        );
        const lowerLidMat = colorMat(
          skinCol.clone().multiplyScalar(0.86).getHex(),
          0.56,
          0.0
        );
        const blinkSkinMat = colorMat(
          skinCol.clone().multiplyScalar(0.90).getHex(),
          0.54,
          0.0
        );
        const lashMat = sMats.lash;
        const browMat = new THREE.MeshStandardMaterial({
          color: hairCol.getHex(),
          bumpMap: getHairStrandBump(),
          bumpScale: 0.0022,
          roughness: 0.68,
          metalness: 0.0,
        });
        const lidList: THREE.Mesh[] = [];
        const browList: THREE.Mesh[] = [];
        const pivotList: THREE.Group[] = [];

        for (const side of [-1, 1]) {
          // Rotatable eyeball pivot for FPP clinician gaze tracking & natural micro-saccades
          const eyePivot = new THREE.Group();
          eyePivot.position.set(side * eyeX, eyeY, eyeZ);

          const sclera = new THREE.Mesh(sGeoms.sclera, scleraMat);
          sclera.userData.sharedGlbGeom = true;
          sclera.userData.sharedGlbMat = true;
          sclera.scale.set(0.98, 0.74, 0.78);

          const iris = new THREE.Mesh(sGeoms.iris, irisMat);
          iris.userData.sharedGlbGeom = true;
          iris.userData.sharedGlbMat = true;
          iris.position.set(0, 0, 0.0108);

          const catchlight = new THREE.Mesh(sGeoms.catchlight, catchlightMat);
          catchlight.userData.sharedGlbGeom = true;
          catchlight.userData.sharedGlbMat = true;
          catchlight.position.set(0.0021, 0.0021, 0.0112);

          eyePivot.add(sclera, iris, catchlight);

          // Upper & lower eyelid contours + subtle eyelashes + blink cap
          const upperLid = new THREE.Mesh(sGeoms.upperLid, lidMat);
          upperLid.userData.sharedGlbGeom = true;
          upperLid.position.set(side * eyeX, eyeY + 0.0020, eyeZ + 0.0066);
          upperLid.rotation.set(0.22, 0, side * Math.PI * 0.04);

          const lowerLid = new THREE.Mesh(sGeoms.lowerLid, lowerLidMat);
          lowerLid.userData.sharedGlbGeom = true;
          lowerLid.position.set(side * eyeX, eyeY - 0.0046, eyeZ + 0.0062);
          lowerLid.rotation.set(Math.PI - 0.24, 0, side * Math.PI * 0.04);

          const blinkLid = new THREE.Mesh(sGeoms.blinkLid, blinkSkinMat);
          blinkLid.userData.sharedGlbGeom = true;
          blinkLid.scale.set(1.06, 0.80, 0.82);
          blinkLid.position.set(side * eyeX, eyeY, eyeZ + 0.0005);
          blinkLid.rotation.set(-0.98, 0, 0);
          lidList.push(blinkLid);

          const lashRim = new THREE.Mesh(
            isFemaleLook ? sGeoms.lashFemale : sGeoms.lashMale,
            lashMat
          );
          lashRim.userData.sharedGlbGeom = true;
          lashRim.userData.sharedGlbMat = true;
          lashRim.position.set(side * eyeX, eyeY + 0.0008, eyeZ + 0.0086);
          lashRim.rotation.set(0.18, 0, side * Math.PI * 0.06);

          faceGrp.add(eyePivot, upperLid, lowerLid, blinkLid, lashRim);

          const browGeom = isFemaleLook
            ? side === -1
              ? sGeoms.browFemaleL
              : sGeoms.browFemaleR
            : side === -1
              ? sGeoms.browMaleL
              : sGeoms.browMaleR;
          const browMesh = new THREE.Mesh(browGeom, browMat);
          browMesh.userData.sharedGlbGeom = true;
          browMesh.scale.set(1.0, 0.72, 0.65);
          browList.push(browMesh);
          faceGrp.add(browMesh);
        }
        if (lidList.length === 2) {
          blinkLids = [lidList[0], lidList[1]];
        }
        if (pivotList.length === 2) {
          eyePivots = [pivotList[0], pivotList[1]];
        }
        if (browList.length === 2) {
          brows = [browList[0], browList[1]];
        }

        {
          // Subtle nostril shadows under nose tip (nose tip is at z=0.177)
          const nostrilMat = colorMat(skinCol.clone().multiplyScalar(0.68).getHex(), 0.70, 0.0);
          const nostrilY = isFemaleLook ? 0.0425 : 0.0470;
          const nostrilZ = isFemaleLook ? 0.1630 : 0.1620;
          for (const side of [-1, 1]) {
            const nostril = new THREE.Mesh(sGeoms.nostril, nostrilMat);
            nostril.userData.sharedGlbGeom = true;
            nostril.scale.set(1.05, 0.62, 0.70);
            nostril.position.set(side * 0.0078, nostrilY, nostrilZ);
            faceGrp.add(nostril);
          }

          // Sculpted natural lips aligned flush on mouthFaceZ (z=0.1545..0.1566)
          const lipHex = skinCol
            .clone()
            .lerp(new THREE.Color(isFemaleLook ? 0x82443a : 0x6f3f34), isFemaleLook ? 0.50 : 0.36)
            .getHex();
          const lipMat = colorMat(lipHex, isFemaleLook ? 0.38 : 0.48, 0.0);
          const seamMat = colorMat(skinCol.clone().multiplyScalar(0.55).getHex(), 0.65, 0.0);
          const mouthY = isFemaleLook ? 0.0172 : 0.0252;
          const mouthZ = isFemaleLook ? 0.1552 : 0.1566;
          const upperLipCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.018, mouthY + 0.0008, mouthZ - 0.006),
            new THREE.Vector3(-0.007, mouthY + 0.0040, mouthZ + 0.0018),
            new THREE.Vector3(0, mouthY + 0.0026, mouthZ + 0.0024),
            new THREE.Vector3(0.007, mouthY + 0.0040, mouthZ + 0.0018),
            new THREE.Vector3(0.018, mouthY + 0.0008, mouthZ - 0.006),
          ]);
          const upperLip = new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 14, 0.0035, 8, false), lipMat);
          upperLip.scale.set(1.0, 0.76, 0.80);

          const lowerLipCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.015, mouthY - 0.0005, mouthZ - 0.005),
            new THREE.Vector3(0, mouthY - 0.0042, mouthZ + 0.0026),
            new THREE.Vector3(0.015, mouthY - 0.0005, mouthZ - 0.005),
          ]);
          const lowerLip = new THREE.Mesh(
            new THREE.TubeGeometry(lowerLipCurve, 12, isFemaleLook ? 0.0043 : 0.0040, 8, false),
            lipMat
          );
          lowerLip.scale.set(1.0, 0.78, 0.82);

          const mouthSeamMesh = new THREE.Mesh(
            new THREE.TubeGeometry(
              new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.017, mouthY + 0.0004, mouthZ - 0.005),
                new THREE.Vector3(0, mouthY - 0.0004, mouthZ + 0.0030),
                new THREE.Vector3(0.017, mouthY + 0.0004, mouthZ - 0.005),
              ]),
              12,
              0.0010,
              6,
              false
            ),
            seamMat
          );
          mouthLower = lowerLip;
          mouthSeam = mouthSeamMesh;

          faceGrp.add(upperLip, lowerLip, mouthSeamMesh);
        }

        bones['Head'].bone.add(faceGrp);
      }

      const resolvedHeadwear: HeadwearStyle =
        appearance.headwearStyle ??
        (outfitStyle === 'jalabiya' && !isFemaleLook && !appearance.isStaff
          ? appearance.hasTurban
            ? 'turban'
            : 'taqiyah'
          : 'none');

      if (!isFemaleLook && !appearance.isStaff && resolvedHeadwear !== 'none') {
        const headAcc = new THREE.Group();
        headAcc.scale.setScalar(0.01);
        const whiteCloth = makeClothMat(0xf4f2ec, appearance, 0.82, 0.45);

        if (resolvedHeadwear === 'turban') {
          for (const [ty, rad, tubeR, tiltX, tiltY] of [
            [0.190, 0.132, 0.030, 0.08, 0.09],
            [0.216, 0.128, 0.029, -0.06, -0.08],
            [0.240, 0.124, 0.028, 0.06, 0.06],
            [0.262, 0.116, 0.026, -0.05, -0.05],
            [0.281, 0.104, 0.022, 0.03, 0.04],
          ] as Array<[number, number, number, number, number]>) {
            const wrap = new THREE.Mesh(new THREE.TorusGeometry(rad, tubeR, 18, 36), whiteCloth);
            wrap.rotation.x = Math.PI / 2 + tiltX;
            wrap.rotation.y = tiltY;
            wrap.position.set(0, ty, 0.042);
            wrap.castShadow = true;
            headAcc.add(wrap);
          }
          const crown = new THREE.Mesh(
            new THREE.SphereGeometry(0.120, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
            whiteCloth
          );
          crown.position.set(0, 0.244, 0.042);
          const emmaTail = new THREE.Mesh(
            new THREE.CylinderGeometry(0.026, 0.038, 0.13, 16),
            whiteCloth
          );
          emmaTail.position.set(-0.075, 0.125, -0.048);
          emmaTail.rotation.z = -0.18;
          emmaTail.rotation.x = 0.22;
          headAcc.add(crown, emmaTail);
        } else if (resolvedHeadwear === 'cap') {
          const capColors = [0x1e3a8a, 0x334155, 0x065f46, 0x7c2d12, 0x18181b];
          const capHex = capColors[seedIdx % capColors.length];
          const capMat = makeClothMat(capHex, appearance, 0.80, 0.35);
          const crown = new THREE.Mesh(sGeoms.capCrown, capMat);
          crown.userData.sharedGlbGeom = true;
          crown.scale.set(1.06, 0.96, 1.06);
          crown.position.set(0, 0.194, 0.042);
          crown.castShadow = true;
          const brim = new THREE.Mesh(sGeoms.capBrim, capMat);
          brim.userData.sharedGlbGeom = true;
          brim.scale.set(1.06, 1.0, 1.15);
          brim.position.set(0, 0.188, 0.072);
          brim.rotation.x = 0.12;
          headAcc.add(crown, brim);
        } else if (resolvedHeadwear === 'taqiyah') {
          const taqPalette = [0xede9df, 0xe6e0d2, 0xf3f4f6, 0xdad2bf];
          const taqMat = makeClothMat(taqPalette[seedIdx % taqPalette.length], appearance, 0.82, 0.35);
          const brimStitchMat = makeClothMat(0xcabfa8, appearance, 0.78, 0.2);
          const capSide = new THREE.Mesh(sGeoms.taqiyahSide, taqMat);
          capSide.userData.sharedGlbGeom = true;
          capSide.scale.set(1.11, 1.12, 1.11);
          capSide.position.set(0, 0.212, 0.042);
          const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.123, 0.007, 12, 32), brimStitchMat);
          capRim.rotation.x = Math.PI / 2;
          capRim.position.set(0, 0.184, 0.042);
          const capTop = new THREE.Mesh(sGeoms.taqiyahTop, taqMat);
          capTop.userData.sharedGlbGeom = true;
          capTop.scale.set(1.11, 1.08, 1.11);
          capTop.position.set(0, 0.242, 0.042);
          headAcc.add(capSide, capRim, capTop);
        }
        bones['Head'].bone.add(headAcc);
      } else if (isFemaleLook && effectiveHijab) {
        if (outfitStyle === 'sudanese_thobe') {
          const thobeHeadMat = makeClothMat(tarhaCol.getHex(), appearance, 0.78, 0.74, true);
          const kenarHeadMat = makeClothMat(thobeKenarHex, appearance, 0.72, 0.55, true);
          const thobeHeadGrp = new THREE.Group();
          thobeHeadGrp.scale.setScalar(0.01);

          // Upper/back head wrap staying behind eye plane (max Z ~ 0.136) while covering crown & temples
          const thobeHood = new THREE.Mesh(new THREE.SphereGeometry(0.118, 28, 20), thobeHeadMat);
          thobeHood.scale.set(1.04, 1.06, 1.04);
          thobeHood.position.set(0, 0.122, 0.014);
          thobeHood.castShadow = true;

          const browCloth = new THREE.Mesh(
            new THREE.TorusGeometry(0.106, 0.016, 14, 28, Math.PI * 1.15),
            thobeHeadMat
          );
          browCloth.rotation.set(0.32, 0, -Math.PI * 0.075);
          browCloth.position.set(0, 0.146, 0.056);

          const browKenar = new THREE.Mesh(
            new THREE.TorusGeometry(0.104, 0.0085, 12, 28, Math.PI * 1.12),
            kenarHeadMat
          );
          browKenar.rotation.set(0.34, 0, -Math.PI * 0.06);
          browKenar.position.set(0, 0.142, 0.064);

          const neckVeil = new THREE.Mesh(
            new THREE.CylinderGeometry(0.094, 0.138, 0.165, 26),
            thobeHeadMat
          );
          neckVeil.position.set(0, -0.012, 0.036);

          const leftSideDrape = new THREE.Mesh(
            new THREE.CylinderGeometry(0.056, 0.088, 0.24, 18),
            thobeHeadMat
          );
          leftSideDrape.scale.set(0.95, 1.0, 0.72);
          leftSideDrape.position.set(0.068, 0.005, 0.044);
          leftSideDrape.rotation.z = 0.22;

          const rearDrape = new THREE.Mesh(
            new THREE.CylinderGeometry(0.108, 0.146, 0.24, 22, 1, false, Math.PI * 0.52, Math.PI * 0.96),
            thobeHeadMat
          );
          rearDrape.position.set(0, -0.044, -0.008);

          thobeHeadGrp.add(thobeHood, browCloth, browKenar, neckVeil, leftSideDrape, rearDrape);
          bones['Head'].bone.add(thobeHeadGrp);
        } else {
          // 1) Tailored Modest Tarha (Hijab) with U-shaped Open Face Window:
          // Forehead (below y=0.148), eyebrows (0.117), eyes (0.100), nose, cheeks, and lips (0.017) stay 100% visible & framed cleanly!
          const tarhaMat = makeClothMat(tarhaCol.getHex(), appearance, 0.84, 0.60, true);
          const undercapMat = makeClothMat(tarhaUnderCapCol.getHex(), appearance, 0.86, 0.42, true);
          const scarfGrp = new THREE.Group();
          scarfGrp.scale.setScalar(0.01);

          // Custom lofted U-framed outer Tarha wrap covering crown, back, bun, temples, cheeks outer edge, chin bottom, & neck
          const tRows = 22;
          const tCols = 32;
          const tPos: number[] = [];
          const tUvs: number[] = [];
          const tIdx: number[] = [];
          const headCz = 0.048;

          const tarhaOpenAng = (y: number) => {
            if (y >= 0.148 || y <= -0.028) return 0;
            if (y > 0.122) {
              const t = (0.148 - y) / 0.026;
              return 0.88 * Math.sin(t * Math.PI * 0.5);
            }
            if (y < 0.004) {
              const t = (y + 0.028) / 0.032;
              return 0.88 * Math.sin(t * Math.PI * 0.5);
            }
            return 0.88;
          };

          for (let r = 0; r <= tRows; r++) {
            const v = r / tRows; // 0 = crown apex (y=0.236), 1 = lower neck base (y=-0.105)
            const y = THREE.MathUtils.lerp(0.236, -0.105, v);
            let rx: number;
            let rz: number;
            let zShift = 0;
            if (y >= 0.148) {
              // Smooth cranial dome rounding cleanly from closed apex to top forehead hairline
              const capT = THREE.MathUtils.clamp((0.236 - y) / (0.236 - 0.148), 0, 1);
              const domeSin = Math.sin(capT * Math.PI * 0.5);
              rx = THREE.MathUtils.lerp(0.002, 0.114, domeSin);
              rz = THREE.MathUtils.lerp(0.002, 0.122, domeSin);
            } else if (y >= -0.028) {
              // Temple/cheek/jaw frame
              const faceT = (0.148 - y) / (0.148 + 0.028);
              rx = THREE.MathUtils.lerp(0.114, 0.100, faceT);
              rz = THREE.MathUtils.lerp(0.122, 0.104, faceT);
              zShift = -0.004 * faceT;
            } else {
              // Draped neck collar widening smoothly to upper shoulders
              const neckT = (y + 0.028) / (-0.105 + 0.028);
              rx = THREE.MathUtils.lerp(0.096, 0.126, neckT);
              rz = THREE.MathUtils.lerp(0.098, 0.112, neckT);
              zShift = -0.008;
            }

            const openA = tarhaOpenAng(y);
            const thetaStart = openA; // +X cheek rim (right front edge)
            const thetaSpan = (Math.PI - openA) * 2; // wraps smoothly around +X -> back -> -X cheek rim

            for (let c = 0; c <= tCols; c++) {
              const u = c / tCols;
              const theta = thetaStart + u * thetaSpan;
              // Soft hijab bun fullness at back center (theta ~ PI, y ~ 0.06..0.15)
              const backFactor = Math.max(0, -Math.cos(theta));
              const bunHFactor = Math.exp(-Math.pow((y - 0.10) / 0.075, 2));
              const bunBulge = 0.028 * backFactor * bunHFactor;
              const foldWave = Math.sin(u * Math.PI * 8 + v * 2.2) * 0.0022 * (y < 0.0 ? 1.4 : 0.6);

              const x = (rx + foldWave) * Math.sin(theta);
              const z = headCz + zShift + (rz + bunBulge + foldWave) * Math.cos(theta);
              tPos.push(x, y, z);
              tUvs.push(u, 1 - v);
            }
          }
          for (let r = 0; r < tRows; r++) {
            for (let c = 0; c < tCols; c++) {
              const a = r * (tCols + 1) + c;
              const b = a + (tCols + 1);
              tIdx.push(a, b, a + 1, b, b + 1, a + 1);
            }
          }
          const tarhaGeom = new THREE.BufferGeometry();
          tarhaGeom.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
          tarhaGeom.setAttribute('uv', new THREE.Float32BufferAttribute(tUvs, 2));
          tarhaGeom.setIndex(tIdx);
          tarhaGeom.computeVertexNormals();
          const tarhaWrapMesh = new THREE.Mesh(tarhaGeom, tarhaMat);
          tarhaWrapMesh.castShadow = true;

          // Flowing rear Tarha veil down the back behind shoulders
          const backTail = new THREE.Mesh(
            new THREE.CylinderGeometry(0.098, 0.132, 0.21, 20, 1, true, Math.PI * 0.56, Math.PI * 0.88),
            tarhaMat
          );
          backTail.position.set(0, -0.056, -0.004);
          scarfGrp.add(tarhaWrapMesh, backTail);

          if (!effectiveNiqab) {
            // Sleek matte inner undercap band visible only along the top forehead rim (y=0.138..0.166)
            const underCapRim = new THREE.Mesh(
              new THREE.CylinderGeometry(0.104, 0.110, 0.028, 28, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
              undercapMat
            );
            underCapRim.scale.set(0.98, 1.0, 1.06);
            underCapRim.position.set(0, 0.154, headCz + 0.006);
            scarfGrp.add(underCapRim);
          }

          // 2) Contoured Multi-Layer 3D Gulf Niqab (ONLY when effectiveNiqab === true):
          // Covers forehead down to brow edge (y=0.114), frames expressive eyes with clean slit & slim nose bridge, and drapes face veil smoothly down over chest
          if (effectiveNiqab) {
            const niqabMat = makeClothMat(0x131418, appearance, 0.84, 0.48, true);

            // Forehead Niqab Band hugging forehead & temples cleanly above upper eyelids (y=0.118..0.172)
            const fbRows = 5;
            const fbCols = 22;
            const fbPos: number[] = [];
            const fbUvs: number[] = [];
            const fbIdx: number[] = [];
            for (let r = 0; r <= fbRows; r++) {
              const v = r / fbRows;
              const y = THREE.MathUtils.lerp(0.172, 0.118, v);
              for (let c = 0; c <= fbCols; c++) {
                const u = c / fbCols;
                const ang = THREE.MathUtils.lerp(-Math.PI * 0.58, Math.PI * 0.58, u);
                fbPos.push(0.117 * Math.sin(ang), y, headCz + 0.126 * Math.cos(ang));
                fbUvs.push(u, 1 - v);
              }
            }
            for (let r = 0; r < fbRows; r++) {
              for (let c = 0; c < fbCols; c++) {
                const a = r * (fbCols + 1) + c;
                const b = a + (fbCols + 1);
                fbIdx.push(a, b, a + 1, b, b + 1, a + 1);
              }
            }
            const fbGeom = new THREE.BufferGeometry();
            fbGeom.setAttribute('position', new THREE.Float32BufferAttribute(fbPos, 3));
            fbGeom.setAttribute('uv', new THREE.Float32BufferAttribute(fbUvs, 2));
            fbGeom.setIndex(fbIdx);
            fbGeom.computeVertexNormals();
            const foreheadBand = new THREE.Mesh(fbGeom, niqabMat);
            foreheadBand.castShadow = true;

            // Contoured Lower Face Veil (y=-0.075..0.088) curving smoothly over nose tip & chin down onto chest
            const veilRows = 12;
            const veilCols = 24;
            const vPos: number[] = [];
            const vUvs: number[] = [];
            const vIdx: number[] = [];
            const veilBottomY = -0.075;
            for (let r = 0; r <= veilRows; r++) {
              const v = r / veilRows;
              const vy = THREE.MathUtils.lerp(0.088, veilBottomY, v);
              const noseBulge = Math.exp(-Math.pow((v - 0.18) / 0.18, 2)) * 0.017;
              const rx = THREE.MathUtils.lerp(0.109, 0.128, v);
              const rz = THREE.MathUtils.lerp(0.119, 0.124, v) + noseBulge;
              for (let c = 0; c <= veilCols; c++) {
                const u = c / veilCols;
                const ang = THREE.MathUtils.lerp(-Math.PI * 0.54, Math.PI * 0.54, u);
                const centerPin = Math.cos(ang * 2.0) * 0.0055 * (1 - v);
                const drapeWave = Math.sin(u * Math.PI * 7) * 0.0022 * v;
                const vx = rx * Math.sin(ang);
                const vz = headCz + (rz + centerPin + drapeWave) * Math.cos(ang * 0.85);
                vPos.push(vx, vy, vz);
                vUvs.push(u, 1 - v);
              }
            }
            for (let r = 0; r < veilRows; r++) {
              for (let c = 0; c < veilCols; c++) {
                const a = r * (veilCols + 1) + c;
                const b = a + (veilCols + 1);
                vIdx.push(a, b, a + 1, b, b + 1, a + 1);
              }
            }
            const veilGeom = new THREE.BufferGeometry();
            veilGeom.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3));
            veilGeom.setAttribute('uv', new THREE.Float32BufferAttribute(vUvs, 2));
            veilGeom.setIndex(vIdx);
            veilGeom.computeVertexNormals();
            const faceVeil = new THREE.Mesh(veilGeom, niqabMat);
            faceVeil.castShadow = true;

            // Slim nose-bridge divider between left and right eye openings
            const bridgeCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(0, 0.122, 0.172),
              new THREE.Vector3(0, 0.102, 0.168),
              new THREE.Vector3(0, 0.086, 0.173),
            ]);
            const noseBridgeStrap = new THREE.Mesh(
              new THREE.TubeGeometry(bridgeCurve, 8, 0.0062, 6, false),
              niqabMat
            );
            noseBridgeStrap.scale.set(1.0, 1.0, 0.42);

            scarfGrp.add(foreheadBand, faceVeil, noseBridgeStrap);
          }

          bones['Head'].bone.add(scarfGrp);

          if (bones['Chest']) {
            const chestDrape = new THREE.Group();
            chestDrape.scale.setScalar(0.01);

            if (effectiveNiqab) {
              // Continuous flowing black Khimar / Niqab front apron over collarbones & chest
              const niqabChestMat = makeClothMat(0x131418, appearance, 0.84, 0.50, true);
              const khimarShawl = new THREE.Mesh(
                new THREE.CylinderGeometry(0.112, 0.168, 0.24, 28, 1, false),
                niqabChestMat
              );
              khimarShawl.scale.set(1.03, 1.0, 0.95);
              khimarShawl.position.set(0, 0.020, 0.056);
              chestDrape.add(khimarShawl);
            } else {
              // Clean low collarbone collar + graceful side shoulder drape (stays tight to shoulders so outfit & stethoscope show clearly!)
              const collarBase = new THREE.Mesh(
                new THREE.CylinderGeometry(0.092, 0.122, 0.090, 24),
                tarhaMat
              );
              collarBase.scale.set(1.02, 1.0, 0.86);
              collarBase.position.set(0, 0.105, 0.044);

              const throwCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.072, 0.128, 0.082),
                new THREE.Vector3(-0.084, 0.068, 0.138),
                new THREE.Vector3(-0.088, -0.015, 0.186),
                new THREE.Vector3(-0.072, -0.095, 0.168),
              ]);
              const shoulderThrow = new THREE.Mesh(
                new THREE.TubeGeometry(throwCurve, 18, 0.028, 10, false),
                tarhaMat
              );
              shoulderThrow.scale.set(1.25, 1.0, 0.48);
              chestDrape.add(collarBase, shoulderThrow);
            }

            bones['Chest'].bone.add(chestDrape);
          }
        }
      }

      // Sculpted facial hair variants for adult men (full beard, goatee, mustache)
      const resolvedFacialHair: FacialHairStyle =
        !isFemaleLook
          ? appearance.facialHairStyle ?? (appearance.hasBeard ? 'full_beard' : 'none')
          : 'none';
      if (resolvedFacialHair !== 'none') {
        const beardGrp = new THREE.Group();
        beardGrp.scale.setScalar(0.01);
        const beardMat = new THREE.MeshStandardMaterial({
          color: hairCol.getHex(),
          bumpMap: getHairStrandBump(),
          bumpScale: 0.0026,
          roughness: 0.82,
          metalness: 0.0,
        });
        if (resolvedFacialHair === 'mustache' || resolvedFacialHair === 'goatee' || resolvedFacialHair === 'full_beard') {
          const stache = new THREE.Mesh(sGeoms.mustacheTube, beardMat);
          stache.userData.sharedGlbGeom = true;
          stache.position.set(0, 0.032, 0.160);
          beardGrp.add(stache);
        }
        if (resolvedFacialHair === 'goatee') {
          const goatee = new THREE.Mesh(sGeoms.goateeChin, beardMat);
          goatee.userData.sharedGlbGeom = true;
          goatee.scale.set(0.95, 0.92, 0.72);
          goatee.position.set(0, 0.004, 0.130);
          beardGrp.add(goatee);
        }
        if (resolvedFacialHair === 'full_beard') {
          const chinBeard = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), beardMat);
          chinBeard.scale.set(1.0, 0.88, 0.80);
          chinBeard.position.set(0, 0.008, 0.115);
          const jawBeard = new THREE.Mesh(
            new THREE.CylinderGeometry(0.082, 0.066, 0.044, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
            beardMat
          );
          jawBeard.position.set(0, 0.032, 0.078);
          beardGrp.add(chinBeard, jawBeard);
        }
        bones['Head'].bone.add(beardGrp);
      }

      // Eyewear variants (round, square, half_rim, sunglasses)
      const styEyewear: EyewearStyle =
        appearance.eyewearStyle ??
        (!appearance.isStaff && !appearance.isPlayer && seedIdx % 4 === 0 ? 'round' : 'none');
      if (styEyewear !== 'none') {
        const glassGrp = new THREE.Group();
        glassGrp.scale.setScalar(0.01);
        const frameHex = appearance.eyewearColor
          ? new THREE.Color(appearance.eyewearColor).getHex()
          : 0x27272a;
        const frameMat = makeMetalMat(frameHex, appearance, 0.3, 0.75);
        const lensMat = styEyewear === 'sunglasses' ? sMats.sunglassLens : sMats.glassLens;
        const gEyeX = isFemaleLook ? 0.0462 : 0.0443;
        const gEyeY = isFemaleLook ? 0.1004 : 0.1082;
        const gEyeZ = isFemaleLook ? 0.167 : 0.165;
        const isSq = styEyewear === 'square' || styEyewear === 'sunglasses';
        const isHalf = styEyewear === 'half_rim';
        for (const side of [-1, 1]) {
          const rimGeom = isSq ? sGeoms.glassRimSquare : isHalf ? sGeoms.glassHalfRim : sGeoms.glassRim;
          const rim = new THREE.Mesh(rimGeom, frameMat);
          rim.userData.sharedGlbGeom = true;
          rim.position.set(side * gEyeX, gEyeY + (isHalf ? 0.001 : 0), gEyeZ);
          if (isHalf) {
            rim.rotation.z = -0.06;
          }
          const lens = new THREE.Mesh(isSq ? sGeoms.glassLensSquare : sGeoms.glassLens, lensMat);
          lens.userData.sharedGlbGeom = true;
          lens.userData.sharedGlbMat = true;
          lens.position.set(side * gEyeX, gEyeY, gEyeZ);
          const arm = new THREE.Mesh(sGeoms.glassArm, frameMat);
          arm.userData.sharedGlbGeom = true;
          arm.position.set(side * (gEyeX + 0.022), gEyeY + (isHalf ? 0.003 : 0), gEyeZ - 0.052);
          glassGrp.add(rim, lens, arm);
        }
        const bridge = new THREE.Mesh(sGeoms.glassBridge, frameMat);
        bridge.userData.sharedGlbGeom = true;
        bridge.position.set(0, gEyeY + 0.003, gEyeZ + 0.001);
        glassGrp.add(bridge);
        bones['Head'].bone.add(glassGrp);
      }
    }

    let handCup: THREE.Group | undefined;
    const cupAnchor = bones['HandR']?.bone || bones['LowerArmR']?.bone;
    if (cupAnchor) {
      handCup = new THREE.Group();
      handCup.scale.setScalar(isRealisticScan ? 100 : 0.01);
      const cupHolder = new THREE.Group();
      const cupBody = new THREE.Mesh(sGeoms.cupBody, sMats.cupBody);
      cupBody.userData.sharedGlbGeom = true;
      cupBody.userData.sharedGlbMat = true;
      const cupRim = new THREE.Mesh(sGeoms.cupRim, sMats.cupRim);
      cupRim.userData.sharedGlbGeom = true;
      cupRim.userData.sharedGlbMat = true;
      cupRim.rotation.x = Math.PI / 2;
      cupRim.position.y = 0.042;
      const cupWater = new THREE.Mesh(sGeoms.cupWater, sMats.cupWater);
      cupWater.userData.sharedGlbGeom = true;
      cupWater.userData.sharedGlbMat = true;
      cupWater.position.y = 0.028;
      cupHolder.add(cupBody, cupRim, cupWater);
      if (isRocketboxScan && bones['HandR']) {
        cupBody.position.set(0, 0, 0);
        cupRim.position.set(0, 0.042, 0);
        cupWater.position.set(0, 0.028, 0);
        cupHolder.position.set(0.036, 0.028, -0.01);
        cupHolder.rotation.set(-Math.PI / 2, 0, -Math.PI / 4);
      } else if (bones['HandR']) {
        cupBody.position.set(0, isRealisticScan ? 0.058 : 0.048, isRealisticScan ? 0.028 : 0.018);
        cupRim.position.set(0, isRealisticScan ? 0.100 : 0.09, isRealisticScan ? 0.028 : 0.018);
        cupWater.position.set(0, isRealisticScan ? 0.086 : 0.076, isRealisticScan ? 0.028 : 0.018);
      } else {
        cupBody.position.set(0, 0.25, 0.018);
        cupRim.position.set(0, 0.292, 0.018);
        cupWater.position.set(0, 0.278, 0.018);
      }
      handCup.add(cupHolder);
      handCup.visible = false;
      cupAnchor.add(handCup);
    }

    let handFile: THREE.Group | undefined;
    const fileAnchor = bones['HandR']?.bone || bones['LowerArmR']?.bone;
    if (fileAnchor) {
      handFile = new THREE.Group();
      handFile.scale.setScalar(isRealisticScan ? 100 : 0.01);
      // Keep handFile at (0,0,0) in scaled bone space; position child fileGrip in meter space
      const fileGrip = new THREE.Group();
      if (isRocketboxScan && bones['HandR']) {
        fileGrip.position.set(0.055, 0.026, 0.0);
        fileGrip.rotation.set(0, Math.PI / 2, -Math.PI / 2);
      } else if (bones['HandR']) {
        fileGrip.position.set(0.004, 0.082, -0.022);
        fileGrip.rotation.set(Math.PI / 2, 0, 0);
      } else {
        fileGrip.position.set(0.004, 0.285, -0.022);
        fileGrip.rotation.set(Math.PI / 2, 0, 0);
      }

      const folderCover = new THREE.Mesh(sGeoms.folderCover, sMats.folderCover);
      folderCover.userData.sharedGlbGeom = true;
      folderCover.userData.sharedGlbMat = true;
      folderCover.position.set(0.055, 0, -0.035);
      const folderPages = new THREE.Mesh(sGeoms.folderPages, sMats.folderPages);
      folderPages.userData.sharedGlbGeom = true;
      folderPages.userData.sharedGlbMat = true;
      folderPages.position.set(0.061, 0.004, -0.027);
      const folderTab = new THREE.Mesh(sGeoms.folderTab, sMats.folderTab);
      folderTab.userData.sharedGlbGeom = true;
      folderTab.userData.sharedGlbMat = true;
      folderTab.position.set(0.12, 0.002, -0.175);
      fileGrip.add(folderCover, folderPages, folderTab);
      handFile.add(fileGrip);
      handFile.visible = false;
      fileAnchor.add(handFile);
    }

    const hScale = appearance.heightScale || 1;
    let measuredHipH = 0.63 * hScale;
    bodyPivot.updateMatrixWorld(true);
    const hipBoneRef = bones['UpperLegL']?.bone || bones['UpperLegR']?.bone || bones['Hips']?.bone;
    if (hipBoneRef) {
      const tmpHip = new THREE.Vector3();
      hipBoneRef.getWorldPosition(tmpHip);
      if (tmpHip.y > 0.25 && tmpHip.y < 1.15) {
        measuredHipH = tmpHip.y;
      }
    }

    // Orientation-proof accessories for scanned models + clinical orthoses via world-space attach()
    if (isRealisticScan && bones['Head']) {
      const realEyewear: EyewearStyle = appearance.eyewearStyle ?? 'none';
      if (realEyewear !== 'none' && bones['EyeL'] && bones['EyeR']) {
        const pL = new THREE.Vector3();
        const pR = new THREE.Vector3();
        bones['EyeL'].bone.getWorldPosition(pL);
        bones['EyeR'].bone.getWorldPosition(pR);
        const halfIpd = Math.max(0.024, pL.distanceTo(pR) * 0.5);
        const gScale = halfIpd / 0.044;
        const bridgeX = (pL.x + pR.x) * 0.5;
        const bridgeY = (pL.y + pR.y) * 0.5;
        const bridgeZ = Math.max(pL.z, pR.z) + 0.024 * hScale;
        const frameHex = appearance.eyewearColor
          ? new THREE.Color(appearance.eyewearColor).getHex()
          : 0x27272a;
        const frameMat = makeMetalMat(frameHex, appearance, 0.28, 0.78);
        const lensMat = realEyewear === 'sunglasses' ? sMats.sunglassLens : sMats.glassLens;
        const isSq = realEyewear === 'square' || realEyewear === 'sunglasses';
        const isHalf = realEyewear === 'half_rim';

        const realGlassGrp = new THREE.Group();
        realGlassGrp.position.set(bridgeX, bridgeY, bridgeZ);
        realGlassGrp.scale.setScalar(gScale);
        for (const side of [-1, 1]) {
          const rim = new THREE.Mesh(
            isSq ? sGeoms.glassRimSquare : isHalf ? sGeoms.glassHalfRim : sGeoms.glassRim,
            frameMat
          );
          rim.userData.sharedGlbGeom = true;
          rim.position.set(side * 0.042, isHalf ? 0.001 : 0, 0);
          if (isHalf) rim.rotation.z = -0.06;
          const lens = new THREE.Mesh(isSq ? sGeoms.glassLensSquare : sGeoms.glassLens, lensMat);
          lens.userData.sharedGlbGeom = true;
          lens.userData.sharedGlbMat = true;
          lens.position.set(side * 0.042, 0, 0);
          const arm = new THREE.Mesh(sGeoms.glassArm, frameMat);
          arm.userData.sharedGlbGeom = true;
          arm.position.set(side * 0.064, isHalf ? 0.003 : 0, -0.052);
          realGlassGrp.add(rim, lens, arm);
        }
        const bridge = new THREE.Mesh(sGeoms.glassBridge, frameMat);
        bridge.userData.sharedGlbGeom = true;
        bridge.position.set(0, 0.003, 0.001);
        realGlassGrp.add(bridge);
        root.add(realGlassGrp);
        realGlassGrp.updateMatrixWorld(true);
        bones['Head'].bone.attach(realGlassGrp);
      }

      if (appearance.headwearStyle === 'taqiyah' || appearance.headwearStyle === 'cap') {
        const headW = new THREE.Vector3();
        bones['Head'].bone.getWorldPosition(headW);
        const crownGrp = new THREE.Group();
        crownGrp.position.set(headW.x, headW.y + 0.115 * hScale, headW.z + 0.006 * hScale);
        crownGrp.scale.set(hScale * 1.02 * buildScale, hScale * 1.02, hScale * 1.04);
        if (appearance.headwearStyle === 'taqiyah') {
          const taqPalette = [0xf2eee4, 0xe7dfd0, 0xf8fafc, 0xd9d0bc];
          const taqMat = makeClothMat(taqPalette[seedIdx % taqPalette.length], appearance, 0.84, 0.35);
          const sideM = new THREE.Mesh(sGeoms.taqiyahSide, taqMat);
          sideM.userData.sharedGlbGeom = true;
          const topM = new THREE.Mesh(sGeoms.taqiyahTop, taqMat);
          topM.userData.sharedGlbGeom = true;
          topM.position.y = 0.026;
          crownGrp.add(sideM, topM);
        } else {
          const capColors = [0x1e3a8a, 0x334155, 0x065f46, 0x7c2d12, 0x18181b];
          const capMat = makeClothMat(capColors[seedIdx % capColors.length], appearance, 0.80, 0.35);
          const crownM = new THREE.Mesh(sGeoms.capCrown, capMat);
          crownM.userData.sharedGlbGeom = true;
          crownM.scale.set(1.03, 0.94, 1.04);
          const brimM = new THREE.Mesh(sGeoms.capBrim, capMat);
          brimM.userData.sharedGlbGeom = true;
          brimM.position.set(0, -0.012, 0.030);
          brimM.rotation.x = 0.12;
          crownGrp.add(crownM, brimM);
        }
        root.add(crownGrp);
        crownGrp.updateMatrixWorld(true);
        bones['Head'].bone.attach(crownGrp);
      }
    }

    // Clinical orthosis cuffs / braces / kinesio tape (auto-hidden during FPP treatment)
    let orthosisMesh: THREE.Object3D | undefined;
    const orthoType = appearance.orthosisType ?? 'none';
    const upVec = new THREE.Vector3(0, 1, 0);
    if (orthoType !== 'none' && !appearance.isStaff && !appearance.isPlayer) {
      const scanScale = isRealisticScan ? 1.15 * hScale : hScale;
      if (orthoType === 'knee_brace' && bones['LowerLegR'] && bones['FootR']) {
        const kneeW = new THREE.Vector3();
        const footW = new THREE.Vector3();
        bones['LowerLegR'].bone.getWorldPosition(kneeW);
        bones['FootR'].bone.getWorldPosition(footW);
        const segDir = kneeW.clone().sub(footW).normalize();
        const grp = new THREE.Group();
        const sleeve = new THREE.Mesh(sGeoms.kneeBraceCyl, sMats.neopreneDark);
        sleeve.userData.sharedGlbGeom = true;
        sleeve.userData.sharedGlbMat = true;
        const trimT = new THREE.Mesh(sGeoms.kneeBraceTrim, sMats.neopreneTrim);
        trimT.userData.sharedGlbGeom = true;
        trimT.userData.sharedGlbMat = true;
        trimT.rotation.x = Math.PI / 2;
        trimT.position.y = 0.068;
        const trimB = new THREE.Mesh(sGeoms.kneeBraceTrim, sMats.neopreneTrim);
        trimB.userData.sharedGlbGeom = true;
        trimB.userData.sharedGlbMat = true;
        trimB.rotation.x = Math.PI / 2;
        trimB.position.y = -0.068;
        grp.add(sleeve, trimT, trimB);
        grp.position.copy(kneeW).lerp(footW, 0.03);
        grp.quaternion.setFromUnitVectors(upVec, segDir);
        grp.scale.set(scanScale * buildScale, scanScale, scanScale * buildScale);
        root.add(grp);
        grp.updateMatrixWorld(true);
        bones['LowerLegR'].bone.attach(grp);
        orthosisMesh = grp;
      } else if (orthoType === 'ankle_brace' && bones['LowerLegR'] && bones['FootR']) {
        const kneeW = new THREE.Vector3();
        const footW = new THREE.Vector3();
        bones['LowerLegR'].bone.getWorldPosition(kneeW);
        bones['FootR'].bone.getWorldPosition(footW);
        const segDir = kneeW.clone().sub(footW).normalize();
        const grp = new THREE.Group();
        const brace = new THREE.Mesh(sGeoms.ankleBraceCyl, sMats.neopreneDark);
        brace.userData.sharedGlbGeom = true;
        brace.userData.sharedGlbMat = true;
        const trim = new THREE.Mesh(sGeoms.kneeBraceTrim, sMats.neopreneTrim);
        trim.userData.sharedGlbGeom = true;
        trim.userData.sharedGlbMat = true;
        trim.scale.setScalar(0.72);
        trim.rotation.x = Math.PI / 2;
        trim.position.y = 0.038;
        grp.add(brace, trim);
        grp.position.copy(kneeW).lerp(footW, 0.90);
        grp.quaternion.setFromUnitVectors(upVec, segDir);
        grp.scale.set(scanScale * buildScale, scanScale, scanScale * buildScale);
        root.add(grp);
        grp.updateMatrixWorld(true);
        bones['LowerLegR'].bone.attach(grp);
        orthosisMesh = grp;
      } else if (orthoType === 'wrist_splint' && bones['LowerArmR'] && bones['HandR']) {
        const elbowW = new THREE.Vector3();
        const handW = new THREE.Vector3();
        bones['LowerArmR'].bone.getWorldPosition(elbowW);
        bones['HandR'].bone.getWorldPosition(handW);
        const armDir = elbowW.clone().sub(handW).normalize();
        const grp = new THREE.Group();
        const splint = new THREE.Mesh(sGeoms.wristSplintCyl, sMats.neopreneDark);
        splint.userData.sharedGlbGeom = true;
        splint.userData.sharedGlbMat = true;
        const strap = new THREE.Mesh(sGeoms.kneeBraceTrim, sMats.neopreneTrim);
        strap.userData.sharedGlbGeom = true;
        strap.userData.sharedGlbMat = true;
        strap.scale.setScalar(0.62);
        strap.rotation.x = Math.PI / 2;
        strap.position.y = 0.032;
        grp.add(splint, strap);
        grp.position.copy(elbowW).lerp(handW, 0.86);
        grp.quaternion.setFromUnitVectors(upVec, armDir);
        grp.scale.set(scanScale, scanScale, scanScale);
        root.add(grp);
        grp.updateMatrixWorld(true);
        bones['LowerArmR'].bone.attach(grp);
        orthosisMesh = grp;
      } else if (orthoType === 'cervical_collar' && bones['Neck'] && bones['Head']) {
        const neckW = new THREE.Vector3();
        const headW = new THREE.Vector3();
        bones['Neck'].bone.getWorldPosition(neckW);
        bones['Head'].bone.getWorldPosition(headW);
        const grp = new THREE.Group();
        const collar = new THREE.Mesh(sGeoms.cervicalCollarCyl, sMats.foamCollar);
        collar.userData.sharedGlbGeom = true;
        collar.userData.sharedGlbMat = true;
        const strap = new THREE.Mesh(sGeoms.kneeBraceTrim, sMats.neopreneTrim);
        strap.userData.sharedGlbGeom = true;
        strap.userData.sharedGlbMat = true;
        strap.scale.setScalar(1.08);
        strap.rotation.x = Math.PI / 2;
        grp.add(collar, strap);
        grp.position.copy(neckW).lerp(headW, 0.35);
        grp.scale.set(scanScale * buildScale, scanScale, scanScale * buildScale);
        root.add(grp);
        grp.updateMatrixWorld(true);
        bones['Neck'].bone.attach(grp);
        orthosisMesh = grp;
      } else if (orthoType === 'shoulder_kinesio' && bones['UpperArmR'] && bones['LowerArmR']) {
        const shW = new THREE.Vector3();
        const elW = new THREE.Vector3();
        bones['UpperArmR'].bone.getWorldPosition(shW);
        bones['LowerArmR'].bone.getWorldPosition(elW);
        const grp = new THREE.Group();
        const stripA = new THREE.Mesh(sGeoms.kinesioStrip, sMats.kinesioBlue);
        stripA.userData.sharedGlbGeom = true;
        stripA.userData.sharedGlbMat = true;
        stripA.rotation.set(0.28, 0, -0.35);
        const stripB = new THREE.Mesh(sGeoms.kinesioStrip, sMats.kinesioBlue);
        stripB.userData.sharedGlbGeom = true;
        stripB.userData.sharedGlbMat = true;
        stripB.rotation.set(-0.28, 0, -0.35);
        grp.add(stripA, stripB);
        grp.position.set(
          THREE.MathUtils.lerp(shW.x, elW.x, 0.24) - 0.044 * scanScale,
          THREE.MathUtils.lerp(shW.y, elW.y, 0.24) + 0.03 * scanScale,
          shW.z
        );
        grp.scale.setScalar(scanScale);
        root.add(grp);
        grp.updateMatrixWorld(true);
        bones['UpperArmR'].bone.attach(grp);
        orthosisMesh = grp;
      }
    }

    // Walking cane attached cleanly in the left hand (free from right-hand water cup & file folder)
    let mobilityAidGroup: THREE.Group | undefined;
    if (appearance.mobilityAid === 'cane' && bones['HandL'] && bones['UpperArmL'] && bones['LowerArmL']) {
      const savedUpperQ = bones['UpperArmL'].bone.quaternion.clone();
      const savedLowerQ = bones['LowerArmL'].bone.quaternion.clone();
      applyArmSagittal(
        bones['UpperArmL'],
        (isRocketboxScan ? -1.37 : isRealisticScan ? -1.425 : -1.43) + (isRocketboxScan ? 0.76 : 0),
        -0.035,
        0
      );
      applyLocalElbowFlex(bones['LowerArmL'], true, 0.22, isRealisticScan, isRocketboxScan);
      bodyPivot.updateMatrixWorld(true);

      const handLW = new THREE.Vector3();
      bones['HandL'].bone.getWorldPosition(handLW);
      const handGripY = Math.max(0.42, handLW.y);
      const floorOff = 0.048;
      const shaftLen = Math.max(0.36, handGripY - floorOff);

      const caneGrp = new THREE.Group();
      caneGrp.position.set(handLW.x + 0.015, handGripY, handLW.z + 0.025);

      const shaft = new THREE.Mesh(sGeoms.caneShaft, sMats.caneShaftMat);
      shaft.userData.sharedGlbGeom = true;
      shaft.userData.sharedGlbMat = true;
      shaft.scale.set(1, shaftLen, 1);
      shaft.position.set(0, -shaftLen * 0.5, 0);
      shaft.castShadow = true;

      const handle = new THREE.Mesh(sGeoms.caneHandle, sMats.caneHandleMat);
      handle.userData.sharedGlbGeom = true;
      handle.userData.sharedGlbMat = true;
      handle.rotation.y = Math.PI / 2;
      handle.position.set(0, 0.014, -0.022);

      const tip = new THREE.Mesh(sGeoms.caneTip, sMats.caneTipMat);
      tip.userData.sharedGlbGeom = true;
      tip.userData.sharedGlbMat = true;
      tip.position.set(0, -shaftLen + 0.014, 0);

      caneGrp.add(shaft, handle, tip);
      root.add(caneGrp);
      caneGrp.updateMatrixWorld(true);
      bones['HandL'].bone.attach(caneGrp);
      mobilityAidGroup = caneGrp;

      bones['UpperArmL'].bone.quaternion.copy(savedUpperQ);
      bones['LowerArmL'].bone.quaternion.copy(savedLowerQ);
      bodyPivot.updateMatrixWorld(true);
    }

    return {
      root,
      bodyPivot,
      selectRing,
      hitMesh,
      handCup,
      handFile,
      orthosisMesh,
      mobilityAidGroup,
      blinkLids,
      brows,
      mouthLower,
      mouthSeam,
      eyePivots,
      niqabVeil,
      isSkinnedGlb: true,
      isRealisticScan,
      isRocketboxScan,
      morphMeshes: isRealisticScan ? morphMeshes : undefined,
      smoothedMorphs: isRealisticScan ? {} : undefined,
      fppBehavior:
        isRealisticScan
          ? {
              lastTimeSec: -1,
              focusMode: 'therapist',
              nextModeAt: 2.8 + (seedIdx % 5) * 0.45,
              modeYaw: 0,
              modePitch: 0,
              modeRoll: 0,
              nextGlanceAt: 4.5,
              glanceUntil: 0,
              glanceYaw: 0,
              glancePitch: 0,
              nextSaccadeAt: 1.4,
              sacYaw: 0,
              sacPitch: 0,
              nextNodAt: 3.4,
              nodUntil: 0,
              nodStrength: 0,
              nextSighAt: 11.0 + (seedIdx % 7) * 1.6,
              sighUntil: 0,
              breathPhase: (seedIdx % 19) * 0.42,
              nextShiftAt: 5.5 + (seedIdx % 6) * 0.85,
              shiftUntil: 0,
              shiftLean: 0,
              shiftTurn: 0,
              shiftArmR: 0,
              shiftArmL: 0,
              shiftElbowR: 0,
              shiftKnee: 0,
              nextHalfBlinkAt: 2.1 + (seedIdx % 4) * 0.5,
              halfBlinkUntil: 0,
              nextLipPressAt: 6.2 + (seedIdx % 5) * 0.9,
              lipPressUntil: 0,
              curHeadYaw: 0,
              curHeadPitch: 0,
              curHeadRoll: 0,
              curEyeYaw: 0,
              curEyePitch: 0,
              curGestureAmp: 0,
              curLean: 0,
              curTurn: 0,
              curArmR: 0,
              curArmL: 0,
              curElbowR: 0,
              curKnee: 0,
            }
          : undefined,
      hipHeight: measuredHipH,
      heightScale: hScale,
      bones,
    };
  }

  return {
    root,
    bodyPivot,
    selectRing,
    hitMesh,
    isSkinnedGlb: false,
  };
}

const _charQuat = new THREE.Quaternion();
const _swingQuat = new THREE.Quaternion();
const _twistQuat = new THREE.Quaternion();
const _localDeltaQuat = new THREE.Quaternion();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);

function applyCharEuler(ref: SkinnedBoneRef | undefined, rx: number, ry: number, rz: number) {
  if (!ref) return;
  _euler.set(rx, ry, rz, 'XYZ');
  _charQuat.setFromEuler(_euler);
  _localDeltaQuat.copy(ref.invWorldQ).multiply(_charQuat).multiply(ref.restWorldQ);
  ref.bone.quaternion.copy(ref.restQuat).multiply(_localDeltaQuat);
}

/**
 * Lowers T-pose arm cleanly to the side of the torso (dropZ), swings forward/back (swingX),
 * and optionally adducts inward across chest/midline (adductY).
 */
function applyArmSagittal(
  ref: SkinnedBoneRef | undefined,
  dropZ: number,
  swingX: number,
  adductY = 0
) {
  if (!ref) return;
  _charQuat.setFromAxisAngle(_axisZ, dropZ);
  _swingQuat.setFromAxisAngle(_axisX, swingX);
  _swingQuat.multiply(_charQuat);
  if (Math.abs(adductY) > 1e-4) {
    _twistQuat.setFromAxisAngle(_axisY, adductY);
    _twistQuat.multiply(_swingQuat);
    _localDeltaQuat.copy(ref.invWorldQ).multiply(_twistQuat).multiply(ref.restWorldQ);
  } else {
    _localDeltaQuat.copy(ref.invWorldQ).multiply(_swingQuat).multiply(ref.restWorldQ);
  }
  ref.bone.quaternion.copy(ref.restQuat).multiply(_localDeltaQuat);
}

/** Flexes elbow purely forward along the bone's anatomical local hinge axis. */
function applyLocalElbowFlex(
  ref: SkinnedBoneRef | undefined,
  isLeft: boolean,
  flexRad: number,
  isRealisticScan = false,
  isRocketboxScan = false
) {
  if (!ref) return;
  if (isRocketboxScan) {
    // Rocketbox Bip01 Forearm has ~0.16 rad natural rest elbow flex; both L and R flex forward along local -Z
    const adj = Math.max(0, flexRad - 0.16);
    _swingQuat.setFromAxisAngle(_axisZ, -adj);
    ref.bone.quaternion.copy(ref.restQuat).multiply(_swingQuat);
    return;
  }
  const sign = isRealisticScan ? (isLeft ? 1 : -1) : isLeft ? -1 : 1;
  _swingQuat.setFromAxisAngle(_axisZ, sign * flexRad);
  ref.bone.quaternion.copy(ref.restQuat).multiply(_swingQuat);
}

/** Relaxes or curls all 5 fingers naturally in anatomical character space (zero robot hands). */
function applyLocalFingerAngle(ref: SkinnedBoneRef | undefined, axis: THREE.Vector3, angle: number) {
  if (!ref) return;
  _swingQuat.setFromAxisAngle(axis, angle);
  ref.bone.quaternion.copy(ref.restQuat).multiply(_swingQuat);
}

function applyNaturalHandFingers(
  b: Record<string, SkinnedBoneRef>,
  side: 'L' | 'R',
  baseCurl: number,
  isRealisticScan: boolean,
  isRocketboxScan = false,
  fidgetAmt = 0,
  fidgetPhase = 0
) {
  if (!isRealisticScan) return;
  const sideBias = side === 'L' ? 0.0 : 2.15;
  const f1Off = fidgetAmt > 0 ? fidgetAmt * Math.sin(fidgetPhase * 1.15 + 0.4 + sideBias) * 0.095 : 0;
  const f2Off = fidgetAmt > 0 ? fidgetAmt * Math.sin(fidgetPhase * 0.87 + 1.9 + sideBias) * 0.11 : 0;
  const f3Off = fidgetAmt > 0 ? fidgetAmt * Math.sin(fidgetPhase * 1.33 + 3.2 + sideBias) * 0.115 : 0;
  const f4Off = fidgetAmt > 0 ? fidgetAmt * Math.sin(fidgetPhase * 0.94 + 4.7 + sideBias) * 0.13 : 0;
  const thOff = fidgetAmt > 0 ? fidgetAmt * Math.sin(fidgetPhase * 0.72 + 2.5 + sideBias) * 0.08 : 0;

  const iCurl = THREE.MathUtils.clamp(baseCurl * 0.72 + f1Off, 0.02, 1.15);
  const mCurl = THREE.MathUtils.clamp(baseCurl * 0.92 + f2Off, 0.02, 1.2);
  const rCurl = THREE.MathUtils.clamp(baseCurl * 1.12 + f3Off, 0.02, 1.25);
  const pCurl = THREE.MathUtils.clamp(baseCurl * 1.28 + f4Off, 0.02, 1.3);
  const tBase = THREE.MathUtils.clamp(baseCurl + thOff, 0.02, 1.1);

  if (isRocketboxScan) {
    // Both Rocketbox Left & Right fingers flex cleanly inward toward palm along local +Z
    applyLocalFingerAngle(b[`Index1${side}`], _axisZ, iCurl * 0.75);
    applyLocalFingerAngle(b[`Index2${side}`], _axisZ, iCurl * 0.95);
    applyLocalFingerAngle(b[`Index3${side}`], _axisZ, iCurl * 0.70);

    applyLocalFingerAngle(b[`Middle1${side}`], _axisZ, mCurl * 0.78);
    applyLocalFingerAngle(b[`Middle2${side}`], _axisZ, mCurl * 0.95);
    applyLocalFingerAngle(b[`Middle3${side}`], _axisZ, mCurl * 0.70);

    applyLocalFingerAngle(b[`Ring1${side}`], _axisZ, rCurl * 0.78);
    applyLocalFingerAngle(b[`Ring2${side}`], _axisZ, rCurl * 0.95);
    applyLocalFingerAngle(b[`Ring3${side}`], _axisZ, rCurl * 0.70);

    applyLocalFingerAngle(b[`Pinky1${side}`], _axisZ, pCurl * 0.78);
    applyLocalFingerAngle(b[`Pinky2${side}`], _axisZ, pCurl * 0.95);
    applyLocalFingerAngle(b[`Pinky3${side}`], _axisZ, pCurl * 0.70);

    applyLocalFingerAngle(b[`Thumb1${side}`], _axisY, -0.26 * tBase);
    applyLocalFingerAngle(b[`Thumb2${side}`], _axisZ, 0.24 * tBase);
    applyLocalFingerAngle(b[`Thumb3${side}`], _axisZ, 0.18 * tBase);
    return;
  }

  const curlSign = side === 'L' ? -1 : 1;

  applyCharEuler(b[`Index1${side}`], 0, 0, curlSign * iCurl * 0.78);
  applyCharEuler(b[`Index2${side}`], 0, 0, curlSign * iCurl);
  applyCharEuler(b[`Index3${side}`], 0, 0, curlSign * iCurl * 0.75);

  applyCharEuler(b[`Middle1${side}`], 0, 0, curlSign * mCurl * 0.80);
  applyCharEuler(b[`Middle2${side}`], 0, 0, curlSign * mCurl);
  applyCharEuler(b[`Middle3${side}`], 0, 0, curlSign * mCurl * 0.75);

  applyCharEuler(b[`Ring1${side}`], 0, 0, curlSign * rCurl * 0.80);
  applyCharEuler(b[`Ring2${side}`], 0, 0, curlSign * rCurl);
  applyCharEuler(b[`Ring3${side}`], 0, 0, curlSign * rCurl * 0.75);

  applyCharEuler(b[`Pinky1${side}`], 0, 0, curlSign * pCurl * 0.80);
  applyCharEuler(b[`Pinky2${side}`], 0, 0, curlSign * pCurl);
  applyCharEuler(b[`Pinky3${side}`], 0, 0, curlSign * pCurl * 0.75);

  const thumbAbduct = side === 'L' ? 0.16 : -0.16;
  applyCharEuler(
    b[`Thumb1${side}`],
    0.26 * tBase,
    thumbAbduct * tBase,
    curlSign * 0.34 * tBase
  );
  applyCharEuler(b[`Thumb2${side}`], 0.18 * tBase, 0, curlSign * 0.28 * tBase);
  applyCharEuler(b[`Thumb3${side}`], 0.12 * tBase, 0, curlSign * 0.20 * tBase);
}

function dampMorphTarget(
  rig: HumanoidRig,
  name: string,
  target: number,
  speed: number,
  dt: number
) {
  const morphList = rig.morphMeshes;
  if (!morphList || !rig.smoothedMorphs) return;
  const prev = rig.smoothedMorphs[name] ?? 0;
  const val = THREE.MathUtils.damp(prev, THREE.MathUtils.clamp(target, 0, 1), speed, dt);
  rig.smoothedMorphs[name] = val;
  for (let i = 0; i < morphList.length; i++) {
    const morphRef: MorphMeshRef = morphList[i];
    const idx = morphRef.dict[name];
    if (idx !== undefined && morphRef.mesh.morphTargetInfluences) {
      morphRef.mesh.morphTargetInfluences[idx] = val;
    }
  }
}

const _handEuler = new THREE.Euler(0, 0, 0, 'YXZ');
function applyLocalHandPose(
  ref: SkinnedBoneRef | undefined,
  extX: number,
  pronY: number,
  latZ = 0,
  isRocketboxScan = false
) {
  if (!ref) return;
  if (Math.abs(extX) < 1e-4 && Math.abs(pronY) < 1e-4 && Math.abs(latZ) < 1e-4) {
    ref.bone.quaternion.copy(ref.restQuat);
    return;
  }
  if (isRocketboxScan) {
    _handEuler.set(pronY, latZ, extX, 'XZY');
  } else {
    _handEuler.set(extX, pronY, latZ, 'YXZ');
  }
  _swingQuat.setFromEuler(_handEuler);
  ref.bone.quaternion.copy(ref.restQuat).multiply(_swingQuat);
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
    seatHeight?: number;
    lyingHeight?: number;
    bedBodyZOffset?: number;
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
    tiltPitch = -Math.PI / 2,
    bodyRoll = 0,
    proneBlend = 0,
    rightSideBlend = 0,
    leftSideBlend = 0,
    facingRad,
    timeSec,
    isSelected,
    inTreatment,
    activeGait,
    gaitSpeed = 1,
    activeBike = false,
    bikeRpm = 60,
    activeParallelBars = false,
    activeWallBars = false,
    activePulley = false,
    activeBalance = false,
    isDrinking,
    drinkStage = isDrinking ? 'sipping' : 'none',
    drinkElapsedMs,
    holdingFile = false,
    pickingFile = false,
    pickElapsedMs,
    placingFile = false,
    placeElapsedMs,
    actorSeed = 0,
    seatedActivity = 'idle',
    stairClimb = 0,
    turnLean = 0,
    lookTargetWorld = null,
    attentionTargetWorld = null,
    attentionActive = false,
    clinicalPainRegion = 'general',
    isSpeaking = false,
    isFppSession = false,
    vasPain = 4,
    hasRelief = false,
    handshakeBlend = 0,
    handshakeOsc = 0,
    handshakeSmile = 0,
    stimLevel = 0,
    stimPulse = 0,
    stimSpike = 0,
    stimKind = 'electrical',
    stimRegion = 'general',
  } = opts;

  const isRealScan = Boolean(rig.isRealisticScan);
  const isRocketbox = Boolean(rig.isRocketboxScan);
  const useFppPoise = isRealScan;
  const rbArmOffset = isRocketbox ? 0.76 : 0;
  const fppBeh = rig.fppBehavior;
  let frameDt = 0.016;
  if (!rig.stimState) {
    rig.stimState = {
      lastTimeSec: -1,
      level: 0,
      spike: 0,
      pulse: 0,
      squirmPhase: (Math.abs(actorSeed) % 19) * 0.37,
      sideDir: actorSeed % 2 === 0 ? 1 : -1,
    };
  }
  const stState = rig.stimState;
  if (stState.lastTimeSec >= 0) {
    frameDt = THREE.MathUtils.clamp(timeSec - stState.lastTimeSec, 0.001, 0.08);
  }
  stState.lastTimeSec = timeSec;

  if (fppBeh) {
    fppBeh.lastTimeSec = timeSec;
  }

  const rawStimLvl = isFppSession ? THREE.MathUtils.clamp(stimLevel, 0, 1.25) : 0;
  const rawStimPulse = isFppSession ? THREE.MathUtils.clamp(stimPulse, -1, 1) : 0;
  const rawStimSpike = isFppSession ? THREE.MathUtils.clamp(stimSpike, 0, 1) : 0;
  stState.level = THREE.MathUtils.damp(stState.level, rawStimLvl, rawStimLvl > stState.level ? 9.5 : 4.2, frameDt);
  stState.spike = THREE.MathUtils.damp(stState.spike, rawStimSpike, rawStimSpike > stState.spike ? 24 : 5.5, frameDt);
  stState.pulse = THREE.MathUtils.damp(stState.pulse, rawStimPulse, 26, frameDt);

  const sLvl = stState.level;
  const sSpike = stState.spike;
  const sPulse = stState.pulse;
  // Normal therapeutic range (<0.38) keeps the patient relaxed; discomfort builds only at high/excessive intensities
  const effDiscomfort = THREE.MathUtils.clamp((sLvl - 0.40) / 0.65, 0, 1.12);
  const highDiscomfort = THREE.MathUtils.clamp((sLvl - 0.65) / 0.42, 0, 1.15);
  const stimTwitch = sPulse * THREE.MathUtils.clamp((sLvl - 0.08) * 0.78, 0, 0.95);

  if (highDiscomfort > 0.04) {
    stState.squirmPhase += frameDt * (1.7 + highDiscomfort * 2.1);
  }
  if (stimRegion === 'upper_l' || stimRegion === 'thigh_l' || stimRegion === 'shin_l') {
    stState.sideDir = 1;
  } else if (stimRegion === 'upper_r' || stimRegion === 'thigh_r' || stimRegion === 'shin_r') {
    stState.sideDir = -1;
  }
  const stimDir = stState.sideDir;
  const stimSq1 = highDiscomfort * Math.sin(stState.squirmPhase);
  const stimSq2 = highDiscomfort * Math.cos(stState.squirmPhase * 0.67 + 0.5);

  const lie = THREE.MathUtils.clamp(lieBlend ?? (pose === 'lying' ? 1 : 0), 0, 1);
  const sit = THREE.MathUtils.clamp(sitBlend ?? (pose === 'seated' ? 1 : 0), 0, 1);
  const hScale = rig.heightScale ?? 1;

  const pWeightRaw = THREE.MathUtils.clamp(proneBlend, 0, 1);
  const rWeightRaw = THREE.MathUtils.clamp(rightSideBlend, 0, 1);
  const lWeightRaw = THREE.MathUtils.clamp(leftSideBlend, 0, 1);
  const totalAltW = pWeightRaw + rWeightRaw + lWeightRaw;
  const altScaleW = totalAltW > 1 ? 1 / totalAltW : 1;
  const proneW = pWeightRaw * altScaleW;
  const rightW = rWeightRaw * altScaleW;
  const leftW = lWeightRaw * altScaleW;
  const sideW = rightW + leftW;
  const supineW = Math.max(0, 1 - proneW - sideW);
  const sideSign = rightW - leftW;

  const speakingActive = isSpeaking && (lie < 0.2 || proneW < 0.35);
  const hsArmBlendPre = THREE.MathUtils.clamp(handshakeBlend, 0, 1) * (1 - lie);
  const hsActivePre =
    hsArmBlendPre > 0.002 && !isDrinking && !pickingFile && !placingFile;

  // Individualized non-periodic respiration, deep sighs, natural blinks & human FPP attention engine
  const seedMod = Math.abs(actorSeed) % 13;
  const t = timeSec + (actorSeed % 97) * 1.43;
  const breathFreq = (1.38 + seedMod * 0.042) * (1 + effDiscomfort * 0.34);
  let sighAmt = 0;
  let breathWave = Math.sin(t * breathFreq) * (1 + highDiscomfort * 0.48);
  let halfBlinkAmt = 0;
  let lipPressAmt = 0;
  let focusCalmRest = 0;
  let focusScanBlend = 0;
  let focusProbeBlend = 0;
  let focusPainBlend = 0;
  let focusThinkBlend = 0;

  if (fppBeh) {
    const breathSlowMod = 1 + 0.14 * Math.sin(t * 0.19) + 0.09 * Math.cos(t * 0.31);
    fppBeh.breathPhase += frameDt * breathFreq * breathSlowMod;
    if (isFppSession) {
      if (timeSec >= fppBeh.nextSighAt && !speakingActive && highDiscomfort < 0.25) {
        fppBeh.sighUntil = timeSec + 2.85;
        const reliefBonus = hasRelief ? 2.5 : 0;
        fppBeh.nextSighAt =
          timeSec + 13.5 + reliefBonus + Math.abs(Math.sin(timeSec * 3.7 + actorSeed)) * 9.5;
      }
      if (timeSec < fppBeh.sighUntil) {
        const uSigh = 1 - (fppBeh.sighUntil - timeSec) / 2.85;
        sighAmt =
          uSigh < 0.36
            ? Math.sin((uSigh / 0.36) * (Math.PI * 0.5))
            : Math.cos(((uSigh - 0.36) / 0.64) * (Math.PI * 0.5));
        sighAmt = Math.max(0, sighAmt);
      }
      if (timeSec >= fppBeh.nextHalfBlinkAt) {
        fppBeh.halfBlinkUntil = timeSec + 0.28 + Math.abs(Math.sin(timeSec * 5.9)) * 0.18;
        fppBeh.nextHalfBlinkAt =
          timeSec + 3.4 + Math.abs(Math.cos(timeSec * 4.1 + actorSeed)) * 3.8;
      }
      if (timeSec < fppBeh.halfBlinkUntil) {
        const hbDur = 0.34;
        const hbU = THREE.MathUtils.clamp(1 - (fppBeh.halfBlinkUntil - timeSec) / hbDur, 0, 1);
        halfBlinkAmt = Math.sin(hbU * Math.PI) * 0.42;
      }
      if (timeSec >= fppBeh.nextLipPressAt && !speakingActive && highDiscomfort < 0.2) {
        fppBeh.lipPressUntil = timeSec + 0.95;
        fppBeh.nextLipPressAt =
          timeSec + 7.2 + Math.abs(Math.sin(timeSec * 2.9 + actorSeed)) * 6.5;
      }
      if (timeSec < fppBeh.lipPressUntil && !speakingActive) {
        const lpU = THREE.MathUtils.clamp(1 - (fppBeh.lipPressUntil - timeSec) / 0.95, 0, 1);
        lipPressAmt = Math.sin(lpU * Math.PI) * 0.58;
      }
    }
    breathWave =
      Math.sin(fppBeh.breathPhase) * (1 + highDiscomfort * 0.48) + sighAmt * 0.92;
  }

  // Multi-state FPP human attention & autonomous posture micro-shift updates (upright AND lying)
  if (useFppPoise && isFppSession && fppBeh) {
    const canProbeWatch = Boolean(attentionActive && attentionTargetWorld && !hsActivePre);
    const hasNotablePain = !hasRelief && vasPain >= 3.5;

    // Immediate human reactivity when speaking begins, handshake starts, or clinician brings probe near bed
    if (hsActivePre) {
      fppBeh.focusMode = 'therapist';
      fppBeh.nextModeAt = Math.max(fppBeh.nextModeAt, timeSec + 1.2);
    } else if (canProbeWatch && fppBeh.focusMode !== 'probe_watch') {
      fppBeh.focusMode = 'probe_watch';
      fppBeh.nextModeAt = timeSec + 1.45;
      fppBeh.nextSaccadeAt = timeSec + 0.35;
    } else if (
      speakingActive &&
      fppBeh.focusMode !== 'therapist' &&
      fppBeh.focusMode !== 'thoughtful_away' &&
      fppBeh.focusMode !== 'pain_check'
    ) {
      fppBeh.focusMode = 'therapist';
      fppBeh.nextModeAt = timeSec + 2.4 + Math.abs(Math.sin(timeSec * 3.1)) * 1.4;
    } else if (timeSec >= fppBeh.nextModeAt) {
      const rnd = (Math.sin(timeSec * 17.37 + actorSeed * 3.19) * 0.5 + 0.5) % 1;
      const rnd2 = (Math.cos(timeSec * 11.83 + actorSeed * 5.41) * 0.5 + 0.5) % 1;
      const rndSigned = Math.sin(timeSec * 9.73 + actorSeed * 2.11);

      if (canProbeWatch) {
        fppBeh.focusMode = rnd < 0.76 ? 'probe_watch' : 'therapist';
        fppBeh.nextModeAt = timeSec + (fppBeh.focusMode === 'probe_watch' ? 2.1 + rnd2 * 1.8 : 1.15);
      } else if (speakingActive) {
        // Real conversationalists break eye contact naturally ~30% of the time when explaining symptoms
        if (rnd < 0.66) {
          fppBeh.focusMode = 'therapist';
          fppBeh.nextModeAt = timeSec + 2.1 + rnd2 * 1.9;
        } else if (rnd < 0.86 || !hasNotablePain) {
          fppBeh.focusMode = 'thoughtful_away';
          fppBeh.nextModeAt = timeSec + 1.15 + rnd2 * 0.95;
        } else {
          fppBeh.focusMode = 'pain_check';
          fppBeh.nextModeAt = timeSec + 1.2 + rnd2 * 0.85;
        }
      } else if (lie >= 0.45) {
        // Lying patient: restful ceiling/side gaze, room scanning, checking clinician, or glancing at painful limb
        if (rnd < 0.34) {
          fppBeh.focusMode = 'calm_rest';
          fppBeh.nextModeAt = timeSec + 3.2 + rnd2 * 2.8;
        } else if (rnd < 0.64) {
          fppBeh.focusMode = 'room_scan';
          fppBeh.nextModeAt = timeSec + 2.4 + rnd2 * 2.4;
        } else if (rnd < 0.84) {
          fppBeh.focusMode = 'therapist';
          fppBeh.nextModeAt = timeSec + 1.9 + rnd2 * 1.6;
        } else {
          fppBeh.focusMode = hasNotablePain ? 'pain_check' : 'thoughtful_away';
          fppBeh.nextModeAt = timeSec + 1.6 + rnd2 * 1.2;
        }
      } else {
        // Upright seated/standing idle: natural room awareness + clinician check-ins + pain awareness
        if (rnd < 0.30) {
          fppBeh.focusMode = 'therapist';
          fppBeh.nextModeAt = timeSec + 2.2 + rnd2 * 2.0;
        } else if (rnd < 0.62) {
          fppBeh.focusMode = 'room_scan';
          fppBeh.nextModeAt = timeSec + 2.3 + rnd2 * 2.3;
        } else if (rnd < 0.78 && hasNotablePain) {
          fppBeh.focusMode = 'pain_check';
          fppBeh.nextModeAt = timeSec + 1.5 + rnd2 * 1.1;
        } else if (rnd < 0.92) {
          fppBeh.focusMode = 'thoughtful_away';
          fppBeh.nextModeAt = timeSec + 1.5 + rnd2 * 1.3;
        } else {
          fppBeh.focusMode = 'calm_rest';
          fppBeh.nextModeAt = timeSec + 2.4 + rnd2 * 1.8;
        }
      }

      // Sample natural non-repetitive gaze offsets whenever entering a new mode
      const dirSign = rndSigned >= 0 ? 1 : -1;
      if (fppBeh.focusMode === 'room_scan') {
        const baySpot = Math.floor(rnd2 * 4);
        if (baySpot === 0) {
          // Glance toward side wall / equipment cart
          fppBeh.modeYaw = dirSign * (0.36 + rnd * 0.16);
          fppBeh.modePitch = -0.04 + (rnd2 - 0.5) * 0.10;
          fppBeh.modeRoll = dirSign * 0.028;
        } else if (baySpot === 1) {
          // Look up subtly toward room ceiling / wall plaque
          fppBeh.modeYaw = dirSign * (0.14 + rnd * 0.18);
          fppBeh.modePitch = -0.17 - rnd * 0.06;
          fppBeh.modeRoll = -dirSign * 0.022;
        } else if (baySpot === 2) {
          // Scan across toward doorway / hallway side
          fppBeh.modeYaw = -dirSign * (0.42 + rnd * 0.14);
          fppBeh.modePitch = 0.02 + rnd2 * 0.06;
          fppBeh.modeRoll = dirSign * 0.024;
        } else {
          // Casual mid-room glance near bay shelf
          fppBeh.modeYaw = dirSign * (0.24 + rnd * 0.16);
          fppBeh.modePitch = 0.07 + rnd2 * 0.06;
          fppBeh.modeRoll = 0.015 * dirSign;
        }
      } else if (fppBeh.focusMode === 'thoughtful_away') {
        fppBeh.modeYaw = dirSign * (0.20 + rnd2 * 0.14);
        fppBeh.modePitch = rnd > 0.45 ? 0.11 + rnd2 * 0.05 : -0.09 - rnd2 * 0.04;
        fppBeh.modeRoll = -dirSign * 0.038;
      } else if (fppBeh.focusMode === 'pain_check') {
        if (clinicalPainRegion === 'shoulder') {
          fppBeh.modeYaw = -0.26 * stimDir;
          fppBeh.modePitch = 0.19;
          fppBeh.modeRoll = -0.045 * stimDir;
        } else if (clinicalPainRegion === 'neck') {
          fppBeh.modeYaw = 0.18 * stimDir;
          fppBeh.modePitch = 0.12;
          fppBeh.modeRoll = 0.055 * stimDir;
        } else if (clinicalPainRegion === 'knee' || clinicalPainRegion === 'ankle') {
          fppBeh.modeYaw = dirSign * 0.09;
          fppBeh.modePitch = 0.25;
          fppBeh.modeRoll = dirSign * 0.02;
        } else if (clinicalPainRegion === 'wrist') {
          fppBeh.modeYaw = -0.22;
          fppBeh.modePitch = 0.22;
          fppBeh.modeRoll = -0.03;
        } else {
          fppBeh.modeYaw = -0.18 * stimDir;
          fppBeh.modePitch = 0.18;
          fppBeh.modeRoll = 0.025 * stimDir;
        }
      } else if (fppBeh.focusMode === 'calm_rest') {
        fppBeh.modeYaw = dirSign * (0.06 + rnd * 0.08);
        fppBeh.modePitch = lie >= 0.45 ? -0.03 : 0.04;
        fppBeh.modeRoll = dirSign * 0.032;
      } else {
        // Therapist / probe_watch: slight natural asymmetric head tilt so engagement feels alive
        fppBeh.modeYaw = 0;
        fppBeh.modePitch = 0;
        fppBeh.modeRoll = dirSign * (0.018 + rnd2 * 0.026);
      }
      // Eye saccade fires on transition
      fppBeh.nextSaccadeAt = 0;
    }

    focusCalmRest = fppBeh.focusMode === 'calm_rest' ? 1 : 0;
    focusScanBlend = fppBeh.focusMode === 'room_scan' ? 1 : 0;
    focusProbeBlend = fppBeh.focusMode === 'probe_watch' ? 1 : 0;
    focusPainBlend = fppBeh.focusMode === 'pain_check' ? 1 : 0;
    focusThinkBlend = fppBeh.focusMode === 'thoughtful_away' ? 1 : 0;

    // Autonomous full-body posture micro-shifts (seated, standing & lying comfort adjustments every 6-10s)
    if (timeSec >= fppBeh.nextShiftAt && !hsActivePre) {
      const shR1 = Math.sin(timeSec * 14.7 + actorSeed * 2.3);
      const shR2 = Math.cos(timeSec * 9.3 + actorSeed * 4.1);
      const shR3 = Math.sin(timeSec * 6.9 + actorSeed * 1.7);
      fppBeh.shiftLean = shR1 * 0.026;
      fppBeh.shiftTurn = shR2 * 0.034;
      fppBeh.shiftArmR = shR3 * 0.045;
      fppBeh.shiftArmL = -shR2 * 0.035;
      fppBeh.shiftElbowR = Math.abs(shR1) * 0.14;
      fppBeh.shiftKnee = shR2 * 0.10;
      fppBeh.shiftUntil = timeSec + 3.4 + Math.abs(shR3) * 2.2;
      fppBeh.nextShiftAt = timeSec + 6.2 + Math.abs(shR1) * 4.4;
    }
    const shiftRate = timeSec < fppBeh.shiftUntil ? 2.1 : 1.1;
    fppBeh.curLean = THREE.MathUtils.damp(fppBeh.curLean, fppBeh.shiftLean, shiftRate, frameDt);
    fppBeh.curTurn = THREE.MathUtils.damp(fppBeh.curTurn, fppBeh.shiftTurn, shiftRate, frameDt);
    fppBeh.curArmR = THREE.MathUtils.damp(fppBeh.curArmR, fppBeh.shiftArmR, shiftRate, frameDt);
    fppBeh.curArmL = THREE.MathUtils.damp(fppBeh.curArmL, fppBeh.shiftArmL, shiftRate, frameDt);
    fppBeh.curElbowR = THREE.MathUtils.damp(fppBeh.curElbowR, fppBeh.shiftElbowR, shiftRate, frameDt);
    fppBeh.curKnee = THREE.MathUtils.damp(fppBeh.curKnee, fppBeh.shiftKnee, shiftRate * 0.8, frameDt);
  }

  const blinkPeriod = 3.6 + seedMod * 0.24;
  const cyclePos = t % blinkPeriod;
  const isDouble = Math.floor(t / blinkPeriod) % 4 === 2;
  let blinkAmt = 0;
  if (cyclePos < 0.16) {
    blinkAmt = Math.sin((cyclePos / 0.16) * Math.PI);
  } else if (isDouble && cyclePos >= 0.24 && cyclePos < 0.39) {
    blinkAmt = Math.sin(((cyclePos - 0.24) / 0.15) * Math.PI);
  }
  const stimBlink = Math.max(sSpike * 0.85, highDiscomfort * 0.22);
  const effBlinkAmt = Math.min(1, Math.max(blinkAmt, halfBlinkAmt * 0.65, stimBlink));

  if (rig.blinkLids) {
    const lidRx = THREE.MathUtils.lerp(-0.98, 0.42, effBlinkAmt);
    rig.blinkLids[0].rotation.x = lidRx;
    rig.blinkLids[1].rotation.x = lidRx;
  }

  if (rig.niqabVeil) {
    const veilSpeakPulse = speakingActive
      ? Math.max(0, Math.sin(t * 9.5) * 0.65 + Math.sin(t * 14.3) * 0.35)
      : 0;
    const veilBreathLift = Math.max(0, breathWave) * (0.008 + highDiscomfort * 0.006 + sighAmt * 0.006);
    const veilMotion = veilSpeakPulse * 0.015 + veilBreathLift;
    rig.niqabVeil.scale.set(1, 1, 1 + veilMotion);
    rig.niqabVeil.rotation.x = -veilMotion;
  }
  const hsSmile = THREE.MathUtils.clamp(handshakeSmile, 0, 1) * Math.max(0, 1 - effDiscomfort * 1.1);
  if (rig.mouthLower && rig.mouthSeam) {
    if (speakingActive) {
      const cadence = Math.max(0, Math.sin(t * 9.5) * 0.65 + Math.sin(t * 14.3) * 0.35);
      rig.mouthLower.position.y = -cadence * 0.0040;
      rig.mouthSeam.position.y = -cadence * 0.0014;
      rig.mouthSeam.scale.set(1 + hsSmile * 0.06, 1, 1);
      rig.mouthSeam.rotation.x = -hsSmile * 0.12 + effDiscomfort * 0.14;
    } else {
      const screamJawDrop = THREE.MathUtils.clamp((sLvl - 0.82) / 0.32, 0, 1) * 0.0042;
      const gaspDrop = sSpike * 0.003 + highDiscomfort * 0.0014 + screamJawDrop;
      rig.mouthLower.position.y = hsSmile * 0.0007 - gaspDrop;
      rig.mouthSeam.position.y = hsSmile * 0.0004 - gaspDrop * 0.35;
      rig.mouthSeam.scale.set(1 + hsSmile * 0.10 - effDiscomfort * 0.05, 1, 1);
      rig.mouthSeam.rotation.x = -hsSmile * 0.18 + effDiscomfort * 0.22;
    }
  }
  if (rig.brows) {
    const browFurrowY = -effDiscomfort * 0.0022 - sSpike * 0.0014;
    rig.brows[0].position.y = hsSmile * 0.0018 + browFurrowY;
    rig.brows[1].position.y = hsSmile * 0.0018 + browFurrowY;
  }

  // Lifelike facial blendshape animation for photorealistic scanned characters (FPP close-up only)
  if (isRealScan && isFppSession && rig.morphMeshes && rig.morphMeshes.length > 0) {
    rig.hasActiveMorphs = true;
    const painIntensity =
      isFppSession && !hasRelief ? THREE.MathUtils.clamp((vasPain - 3) / 7, 0, 1) : 0;
    const rawVasWince =
      painIntensity > 0.1
        ? painIntensity *
          (0.18 * focusPainBlend +
            Math.max(0, Math.sin(timeSec * 0.72) * 0.45 + Math.sin(timeSec * 1.45) * 0.32))
        : 0;
    const stimWincePulse =
      effDiscomfort * (0.48 + 0.24 * Math.max(0, sPulse) + 0.22 * Math.sin(timeSec * 2.4)) +
      sSpike * 0.52;
    const rawWince = Math.min(1.15, Math.max(rawVasWince, stimWincePulse));
    const winceWave = rawWince * (1 - hsSmile * 0.85);
    const calmFactor = Math.max(0, 1 - effDiscomfort * 1.18 - sSpike * 0.8);
    const warmBaseline =
      (hasRelief ? 0.22 : isFppSession ? 0.11 * (1 - winceWave * 0.6) : 0.10) *
      calmFactor *
      (1 - focusThinkBlend * 0.45);
    const talkWarmth = speakingActive ? 0.14 * calmFactor : 0;
    const blinkL = Math.min(
      1,
      Math.max(blinkAmt * 0.96, halfBlinkAmt * 0.58, sSpike * 0.84 + highDiscomfort * 0.20)
    );
    const blinkR = Math.min(
      1,
      Math.max(blinkAmt * 0.94, halfBlinkAmt * 0.55, sSpike * 0.82 + highDiscomfort * 0.20)
    );
    const smileAmt = Math.min(0.76, warmBaseline + talkWarmth * 0.45 + hsSmile * 0.46) * calmFactor;
    const focusCuriousBrow = (focusProbeBlend * 0.16 + focusScanBlend * 0.11 + focusThinkBlend * 0.14) * calmFactor;
    const browTalkLift =
      ((speakingActive
        ? Math.max(0, Math.sin(timeSec * 2.9 + 0.4) * 0.16 + Math.sin(timeSec * 1.3) * 0.10)
        : Math.max(0, Math.sin(timeSec * 0.65) - 0.55) * 0.20) +
        focusCuriousBrow) *
        calmFactor +
      hsSmile * 0.14;
    const stimSquintBoost = effDiscomfort * 0.44 + sSpike * 0.36;
    const stimFrownBoost = effDiscomfort * 0.46 + highDiscomfort * 0.28 + sSpike * 0.24;
    const screamJaw = THREE.MathUtils.clamp((sLvl - 0.82) / 0.32, 0, 1);
    const screamOpen = screamJaw * (0.42 + 0.14 * Math.abs(Math.sin(timeSec * 14.5)));
    const stimGaspJaw = !speakingActive
      ? Math.min(0.68, sSpike * 0.34 + highDiscomfort * 0.14 + screamOpen)
      : 0;
    const calmLidSoftness =
      (focusCalmRest * 0.18 + (lie >= 0.45 ? 0.07 : 0.03) + focusThinkBlend * 0.08) *
      Math.max(0, 1 - sSpike);
    const browAsymL = 1 + 0.14 * focusThinkBlend;
    const browAsymR = 1 - 0.10 * focusThinkBlend;

    if (isRocketbox) {
      // Microsoft Rocketbox ARKit (AK_*) + Oculus Viseme (AA_VI_*) blendshapes
      dampMorphTarget(rig, 'AK_09_EyeBlinkLeft', Math.min(1, blinkL + calmLidSoftness * 0.25), 42, frameDt);
      dampMorphTarget(rig, 'AK_10_EyeBlinkRight', Math.min(1, blinkR + calmLidSoftness * 0.25), 42, frameDt);
      dampMorphTarget(rig, 'AU_41_LidDroop', calmLidSoftness * (1 - blinkL * 0.7), 6, frameDt);
      dampMorphTarget(
        rig,
        'AK_21_EyeWideLeft',
        Math.min(0.45, focusProbeBlend * 0.08 + sSpike * 0.26) * (1 - blinkL),
        14,
        frameDt
      );
      dampMorphTarget(
        rig,
        'AK_22_EyeWideRight',
        Math.min(0.45, focusProbeBlend * 0.08 + sSpike * 0.26) * (1 - blinkR),
        14,
        frameDt
      );

      // Authentic eyelid follow-through matched to live eye gaze (human upper lids droop slightly when looking down)
      const eyePitchNow = fppBeh ? fppBeh.curEyePitch : 0;
      const eyeYawNow = fppBeh ? fppBeh.curEyeYaw : 0;
      const gazeDownAmt = THREE.MathUtils.clamp(eyePitchNow * 2.2, 0, 0.48);
      const gazeUpAmt = THREE.MathUtils.clamp(-eyePitchNow * 2.2, 0, 0.44);
      const gazeRightAmt = THREE.MathUtils.clamp(eyeYawNow * 2.2, 0, 0.48);
      const gazeLeftAmt = THREE.MathUtils.clamp(-eyeYawNow * 2.2, 0, 0.48);
      dampMorphTarget(rig, 'AK_11_EyeLookDownLeft', gazeDownAmt, 20, frameDt);
      dampMorphTarget(rig, 'AK_12_EyeLookDownRight', gazeDownAmt, 20, frameDt);
      dampMorphTarget(rig, 'AK_17_EyeLookUpLeft', gazeUpAmt, 20, frameDt);
      dampMorphTarget(rig, 'AK_18_EyeLookUpRight', gazeUpAmt, 20, frameDt);
      dampMorphTarget(rig, 'AK_13_EyeLookInLeft', gazeRightAmt, 20, frameDt);
      dampMorphTarget(rig, 'AK_16_EyeLookOutRight', gazeRightAmt, 20, frameDt);
      dampMorphTarget(rig, 'AK_15_EyeLookOutLeft', gazeLeftAmt, 20, frameDt);
      dampMorphTarget(rig, 'AK_14_EyeLookInRight', gazeLeftAmt, 20, frameDt);

      const probeSquint = focusProbeBlend * 0.14 * calmFactor;
      dampMorphTarget(
        rig,
        'AK_19_EyeSquintLeft',
        Math.min(0.95, warmBaseline * 0.42 + winceWave * 0.36 + stimSquintBoost + hsSmile * 0.20 + probeSquint),
        14,
        frameDt
      );
      dampMorphTarget(
        rig,
        'AK_20_EyeSquintRight',
        Math.min(0.95, warmBaseline * 0.40 + winceWave * 0.36 + stimSquintBoost + hsSmile * 0.20 + probeSquint),
        14,
        frameDt
      );
      dampMorphTarget(
        rig,
        'AK_07_CheekSquintLeft',
        Math.min(0.9, smileAmt * 0.48 + winceWave * 0.26 + effDiscomfort * 0.20 + hsSmile * 0.16),
        12,
        frameDt
      );
      dampMorphTarget(
        rig,
        'AK_08_CheekSquintRight',
        Math.min(0.9, smileAmt * 0.46 + winceWave * 0.26 + effDiscomfort * 0.20 + hsSmile * 0.16),
        12,
        frameDt
      );
      const nodBrowBoost = fppBeh && timeSec < fppBeh.nodUntil ? 0.10 * calmFactor : 0;
      dampMorphTarget(
        rig,
        'AK_03_BrowInnerUp',
        browTalkLift * (1 - winceWave * 0.5) + winceWave * 0.24 + effDiscomfort * 0.14 + nodBrowBoost,
        9,
        frameDt
      );
      dampMorphTarget(rig, 'AK_04_BrowOuterUpLeft', browTalkLift * 0.65 * browAsymL, 8, frameDt);
      dampMorphTarget(rig, 'AK_05_BrowOuterUpRight', browTalkLift * 0.60 * browAsymR, 8, frameDt);
      dampMorphTarget(
        rig,
        'AK_01_BrowDownLeft',
        Math.min(0.92, winceWave * 0.45 + effDiscomfort * 0.36 + sSpike * 0.22 + focusProbeBlend * 0.08),
        10,
        frameDt
      );
      dampMorphTarget(
        rig,
        'AK_02_BrowDownRight',
        Math.min(0.92, winceWave * 0.45 + effDiscomfort * 0.36 + sSpike * 0.22 + focusProbeBlend * 0.08),
        10,
        frameDt
      );

      dampMorphTarget(rig, 'AK_44_MouthSmileLeft', smileAmt * 0.85, 7, frameDt);
      dampMorphTarget(rig, 'AK_45_MouthSmileRight', smileAmt * 0.78, 7, frameDt);
      dampMorphTarget(rig, 'AK_28_MouthDimpleLeft', smileAmt * 0.35 + lipPressAmt * 0.22, 8, frameDt);
      dampMorphTarget(rig, 'AK_29_MouthDimpleRight', smileAmt * 0.32 + lipPressAmt * 0.22, 8, frameDt);
      dampMorphTarget(rig, 'AK_36_MouthPressLeft', lipPressAmt * 0.42, 10, frameDt);
      dampMorphTarget(rig, 'AK_37_MouthPressRight', lipPressAmt * 0.40, 10, frameDt);
      dampMorphTarget(
        rig,
        'HB_14_NosetrilInflated',
        Math.min(0.55, sighAmt * 0.28 + effDiscomfort * 0.24 + sSpike * 0.26),
        10,
        frameDt
      );
      dampMorphTarget(rig, 'AK_30_MouthFrownLeft', Math.min(0.88, winceWave * 0.32 + stimFrownBoost), 9, frameDt);
      dampMorphTarget(rig, 'AK_31_MouthFrownRight', Math.min(0.88, winceWave * 0.32 + stimFrownBoost), 9, frameDt);

      if (speakingActive) {
        const sylGate = THREE.MathUtils.clamp(0.65 + 0.55 * Math.sin(timeSec * 4.2 + 0.3), 0, 1);
        const jaw = Math.max(0, Math.sin(timeSec * 11.4) * 0.44 + Math.sin(timeSec * 16.9) * 0.26 + 0.12) * sylGate;
        const phPhase = (timeSec * 5.2) % 4;
        const vAA = Math.max(0, 1 - Math.abs(phPhase - 0.6)) * 0.38 * sylGate;
        const vO = Math.max(0, 1 - Math.abs(phPhase - 1.6)) * 0.32 * sylGate;
        const vE = Math.max(0, 1 - Math.abs(phPhase - 2.6)) * 0.34 * sylGate;
        const vU = Math.max(0, 1 - Math.abs(phPhase - 3.4)) * 0.26 * sylGate;
        const vPP = jaw < 0.12 ? 0.22 : 0;

        dampMorphTarget(rig, 'AK_25_JawOpen', jaw * 0.36, 24, frameDt);
        dampMorphTarget(rig, 'AA_VI_10_aa', vAA, 22, frameDt);
        dampMorphTarget(rig, 'AA_VI_13_O', vO, 22, frameDt);
        dampMorphTarget(rig, 'AA_VI_11_E', vE, 22, frameDt);
        dampMorphTarget(rig, 'AA_VI_14_U', vU, 22, frameDt);
        dampMorphTarget(rig, 'AA_VI_01_PP', vPP, 24, frameDt);
      } else {
        const sighPart = sighAmt * 0.14 * (1 - hsSmile);
        dampMorphTarget(rig, 'AK_25_JawOpen', Math.max(stimGaspJaw, sighPart), 16, frameDt);
        dampMorphTarget(rig, 'AA_VI_10_aa', Math.max(stimGaspJaw * 0.45, sighPart * 0.35), 14, frameDt);
        dampMorphTarget(rig, 'AA_VI_13_O', stimKind === 'cold' ? stimGaspJaw * 0.35 : sighPart * 0.25, 14, frameDt);
        dampMorphTarget(rig, 'AA_VI_11_E', 0, 14, frameDt);
        dampMorphTarget(rig, 'AA_VI_14_U', 0, 14, frameDt);
        dampMorphTarget(rig, 'AA_VI_01_PP', lipPressAmt * 0.28, 14, frameDt);
      }
    } else {
      // Mixamo FACS h_expressions.* & h_teeth.* blendshapes (eyelid-gaze follow-through, micro-expressions, consonant/vowel lip-sync)
      const eyePitchNow = fppBeh ? fppBeh.curEyePitch : 0;
      const gazeDownLid = THREE.MathUtils.clamp(eyePitchNow * 1.25 + calmLidSoftness * 0.65, 0, 0.28);
      const gazeUpOpen = THREE.MathUtils.clamp(-eyePitchNow * 1.6 + sSpike * 0.18 + focusProbeBlend * 0.06, 0, 0.36);
      const nodBrowBoost = fppBeh && timeSec < fppBeh.nodUntil ? 0.12 * calmFactor : 0;
      const browExpr = browTalkLift * (1 - winceWave * 0.5) + nodBrowBoost;
      const microAsym = 0.94 + 0.06 * Math.sin(timeSec * 0.7 + actorSeed);

      dampMorphTarget(rig, 'h_expressions.LeyeClose_h', Math.min(1, Math.max(blinkL, gazeDownLid)), 42, frameDt);
      dampMorphTarget(rig, 'h_expressions.ReyeClose_h', Math.min(1, Math.max(blinkR, gazeDownLid)), 42, frameDt);
      dampMorphTarget(rig, 'h_expressions.LeyeOpen_h', gazeUpOpen * (1 - blinkL), 18, frameDt);
      dampMorphTarget(rig, 'h_expressions.ReyeOpen_h', gazeUpOpen * (1 - blinkR), 18, frameDt);
      dampMorphTarget(
        rig,
        'h_expressions.LlowLid_h',
        Math.min(0.9, 0.14 + blinkL * 0.18 + warmBaseline * 0.36 + effDiscomfort * 0.30 + hsSmile * 0.18 + focusProbeBlend * 0.09),
        16,
        frameDt
      );
      dampMorphTarget(
        rig,
        'h_expressions.RlowLid_h',
        Math.min(0.9, 0.14 + blinkR * 0.18 + warmBaseline * 0.36 + effDiscomfort * 0.30 + hsSmile * 0.18 + focusProbeBlend * 0.09),
        16,
        frameDt
      );
      dampMorphTarget(
        rig,
        'h_expressions.Lsquint_h',
        Math.min(0.95, warmBaseline * 0.48 + winceWave * 0.38 + stimSquintBoost + hsSmile * 0.24 + focusProbeBlend * 0.10),
        12,
        frameDt
      );
      dampMorphTarget(
        rig,
        'h_expressions.Rsquint_h',
        Math.min(0.95, warmBaseline * 0.48 + winceWave * 0.38 + stimSquintBoost + hsSmile * 0.24 + focusProbeBlend * 0.10),
        12,
        frameDt
      );

      dampMorphTarget(rig, 'h_expressions.LsmileClose_h', smileAmt * microAsym, 7, frameDt);
      dampMorphTarget(rig, 'h_expressions.RsmileClose_h', smileAmt * 0.92, 7, frameDt);
      dampMorphTarget(rig, 'h_expressions.LbrowUp_h', browExpr * browAsymL, 8, frameDt);
      dampMorphTarget(rig, 'h_expressions.RbrowUp_h', browExpr * 0.92 * browAsymR, 8, frameDt);
      dampMorphTarget(rig, 'h_expressions.LLbrowUp_h', browExpr * 0.65 * browAsymL, 8, frameDt);
      dampMorphTarget(rig, 'h_expressions.RRbrowUp_h', browExpr * 0.58 * browAsymR, 8, frameDt);
      dampMorphTarget(
        rig,
        'h_expressions.LbrowDown_h',
        Math.min(0.92, winceWave * 0.40 + effDiscomfort * 0.36 + sSpike * 0.24 + focusProbeBlend * 0.08),
        10,
        frameDt
      );
      dampMorphTarget(
        rig,
        'h_expressions.RbrowDown_h',
        Math.min(0.92, winceWave * 0.40 + effDiscomfort * 0.36 + sSpike * 0.24 + focusProbeBlend * 0.08),
        10,
        frameDt
      );
      const pityAmt = Math.min(0.65, painIntensity * 0.26 + winceWave * 0.28 + effDiscomfort * 0.24);
      dampMorphTarget(rig, 'h_expressions.Lpityful_h', pityAmt, 9, frameDt);
      dampMorphTarget(rig, 'h_expressions.Rpityful_h', pityAmt, 9, frameDt);
      dampMorphTarget(rig, 'h_expressions.Lsad_h', Math.min(0.75, winceWave * 0.22 + stimFrownBoost * 0.52), 9, frameDt);
      dampMorphTarget(rig, 'h_expressions.Rsad_h', Math.min(0.75, winceWave * 0.22 + stimFrownBoost * 0.52), 9, frameDt);
      dampMorphTarget(rig, 'h_expressions.LmouthSad_h', Math.min(0.82, winceWave * 0.34 + stimFrownBoost * 0.65), 9, frameDt);
      dampMorphTarget(rig, 'h_expressions.RmouthSad_h', Math.min(0.82, winceWave * 0.34 + stimFrownBoost * 0.65), 9, frameDt);
      const winceGrimace = Math.min(0.45, winceWave * 0.20 + highDiscomfort * 0.22 + sSpike * 0.26);
      dampMorphTarget(rig, 'h_expressions.Ldisgust_h', winceGrimace, 12, frameDt);
      dampMorphTarget(rig, 'h_expressions.Rdisgust_h', winceGrimace * 0.9, 12, frameDt);
      const nostrilFlare = Math.min(
        0.52,
        Math.max(0, breathWave) * (0.06 + painIntensity * 0.14) + sighAmt * 0.18 + effDiscomfort * 0.22 + sSpike * 0.24
      );
      dampMorphTarget(rig, 'h_expressions.Lnostril_h', nostrilFlare, 12, frameDt);
      dampMorphTarget(rig, 'h_expressions.Rnostril_h', nostrilFlare, 12, frameDt);
      const neckClench = Math.min(0.55, effDiscomfort * 0.28 + sSpike * 0.30 + painIntensity * 0.18);
      dampMorphTarget(rig, 'h_expressions.LneckTension_h', neckClench, 10, frameDt);
      dampMorphTarget(rig, 'h_expressions.RneckTension_h', neckClench, 10, frameDt);
      dampMorphTarget(rig, 'h_expressions.Glotis_h', lipPressAmt * 0.36, 12, frameDt);

      if (speakingActive) {
        const sylGate = THREE.MathUtils.clamp(0.62 + 0.56 * Math.sin(timeSec * 4.1 + 0.3) + 0.16 * Math.sin(timeSec * 1.9), 0, 1);
        const jaw = Math.max(0, Math.sin(timeSec * 10.8) * 0.44 + Math.sin(timeSec * 16.4) * 0.26 + 0.12) * sylGate;
        const phPhase = (timeSec * 5.6) % 6;
        const vAA = Math.max(0, 1 - Math.abs(phPhase - 0.6)) * 0.40 * sylGate;
        const vAO = Math.max(0, 1 - Math.abs(phPhase - 1.5)) * 0.32 * sylGate;
        const vAxE = Math.max(0, 1 - Math.abs(phPhase - 2.4)) * 0.36 * sylGate;
        const vUH = Math.max(0, 1 - Math.abs(phPhase - 3.3)) * 0.26 * sylGate;
        const vS = Math.max(0, 1 - Math.abs(phPhase - 4.2)) * 0.32 * sylGate;
        const vFV = Math.max(0, 1 - Math.abs(phPhase - 5.1)) * 0.28 * sylGate;
        const vMpb = jaw < 0.11 ? 0.22 : 0;

        dampMorphTarget(rig, 'h_expressions.MouthOpen_h', jaw * 0.40, 24, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_MouthOpen_h', jaw * 0.40, 24, frameDt);
        dampMorphTarget(rig, 'h_expressions.AE_AA_h', vAA, 22, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_AE_AA_h', vAA, 22, frameDt);
        dampMorphTarget(rig, 'h_expressions.AO_a_h', vAO, 22, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_AO_a_h', vAO, 22, frameDt);
        dampMorphTarget(rig, 'h_expressions.Ax_E_h', vAxE, 22, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_Ax_E_h', vAxE, 22, frameDt);
        dampMorphTarget(rig, 'h_expressions.UH_OO_h', vUH, 22, frameDt);
        dampMorphTarget(rig, 'h_expressions.S_h', vS, 24, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_S_h', vS, 24, frameDt);
        dampMorphTarget(rig, 'h_expressions.FV_h', vFV, 24, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_FV_h', vFV, 24, frameDt);
        dampMorphTarget(rig, 'h_expressions.TD_I_h', vAxE * 0.45, 22, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_TD_I_h', vAxE * 0.45, 22, frameDt);
        dampMorphTarget(rig, 'h_expressions.MPB_Up_h', vMpb, 24, frameDt);
        dampMorphTarget(rig, 'h_expressions.MPB_Down_h', vMpb, 24, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_MPB_h', vMpb, 24, frameDt);
        dampMorphTarget(rig, 'h_expressions.LsmileOpen_h', jaw * 0.16, 18, frameDt);
        dampMorphTarget(rig, 'h_expressions.RsmileOpen_h', jaw * 0.15, 18, frameDt);
        dampMorphTarget(rig, 'h_expressions.JawCompress_h', 0, 14, frameDt);
        dampMorphTarget(rig, 'h_expressions.Chew_h', 0, 14, frameDt);
      } else {
        const restBreathPart =
          !hsSmile && lipPressAmt < 0.08
            ? (0.016 + Math.max(0, breathWave) * 0.016 + sighAmt * 0.065 + painIntensity * 0.022) * (1 - hsSmile)
            : 0;
        const screamClenchSuppress = Math.max(0, 1 - THREE.MathUtils.clamp((sLvl - 0.82) / 0.2, 0, 1));
        const clenchAmt = Math.min(0.42, highDiscomfort * 0.34 + sSpike * 0.25 + lipPressAmt * 0.16) * screamClenchSuppress;
        dampMorphTarget(rig, 'h_expressions.MouthOpen_h', Math.max(stimGaspJaw, restBreathPart), 16, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_MouthOpen_h', Math.max(stimGaspJaw, restBreathPart), 16, frameDt);
        dampMorphTarget(rig, 'h_expressions.JawCompress_h', clenchAmt, 14, frameDt);
        dampMorphTarget(rig, 'h_expressions.Chew_h', lipPressAmt * 0.14, 12, frameDt);
        dampMorphTarget(rig, 'h_expressions.AE_AA_h', stimGaspJaw * 0.62, 16, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_AE_AA_h', stimGaspJaw * 0.62, 16, frameDt);
        dampMorphTarget(rig, 'h_expressions.AO_a_h', sighAmt * 0.10, 14, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_AO_a_h', 0, 14, frameDt);
        dampMorphTarget(rig, 'h_expressions.Ax_E_h', 0, 14, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_Ax_E_h', 0, 14, frameDt);
        dampMorphTarget(rig, 'h_expressions.UH_OO_h', 0, 14, frameDt);
        dampMorphTarget(rig, 'h_expressions.S_h', 0, 16, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_S_h', 0, 16, frameDt);
        dampMorphTarget(rig, 'h_expressions.FV_h', 0, 16, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_FV_h', 0, 16, frameDt);
        dampMorphTarget(rig, 'h_expressions.TD_I_h', 0, 16, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_TD_I_h', 0, 16, frameDt);
        dampMorphTarget(rig, 'h_expressions.MPB_Up_h', lipPressAmt * 0.34, 14, frameDt);
        dampMorphTarget(rig, 'h_expressions.MPB_Down_h', lipPressAmt * 0.32, 14, frameDt);
        dampMorphTarget(rig, 'h_teeth.t_MPB_h', lipPressAmt * 0.28, 14, frameDt);
        dampMorphTarget(rig, 'h_expressions.LsmileOpen_h', 0, 12, frameDt);
        dampMorphTarget(rig, 'h_expressions.RsmileOpen_h', 0, 12, frameDt);
      }
    }
  } else if (isRealScan && !isFppSession && rig.hasActiveMorphs && rig.morphMeshes && rig.smoothedMorphs) {
    // Smoothly relax any remaining FPP facial morphs back to zero outside FPP close-up
    let anyActive = false;
    for (const mName in rig.smoothedMorphs) {
      const curVal = rig.smoothedMorphs[mName] ?? 0;
      if (curVal > 0.002) {
        dampMorphTarget(rig, mName, 0, 10, frameDt);
        anyActive = true;
      } else if (curVal !== 0) {
        rig.smoothedMorphs[mName] = 0;
        for (let i = 0; i < rig.morphMeshes.length; i++) {
          const idx = rig.morphMeshes[i].dict[mName];
          if (idx !== undefined && rig.morphMeshes[i].mesh.morphTargetInfluences) {
            rig.morphMeshes[i].mesh.morphTargetInfluences![idx] = 0;
          }
        }
      }
    }
    if (!anyActive) {
      rig.hasActiveMorphs = false;
    }
  }

  rig.selectRing.visible = isSelected;
  if (isSelected) {
    const s = 1 + Math.sin(timeSec * 5) * 0.08;
    rig.selectRing.scale.set(s, s, 1);
  }

  const smoothstep01 = (v: number) => {
    const c = THREE.MathUtils.clamp(v, 0, 1);
    return c * c * (3 - 2 * c);
  };

  // Continuous water-drinking kinematic parameters (fills cup -> reaches & lifts smoothly to mouth -> 2 sips -> lowers -> returns cup)
  const activeDrink = !isMoving && sit < 0.2 && lie < 0.05 && drinkStage !== 'none';
  let drinkRaise = 0; // 0: dispenser reach/ready, 1: cup rim at mouth
  let drinkSipAmt = 0; // 0..1 gentle lip tilt during actual sips
  let drinkFillReach = 0; // reaching toward spout / return tray
  let drinkCupRx = 0;
  let drinkCupRz = 0.42;

  if (activeDrink) {
    if (drinkElapsedMs !== undefined) {
      if (drinkElapsedMs < 1450) {
        drinkFillReach = smoothstep01(drinkElapsedMs / 380);
        // At 1220..1450ms smoothly tuck hand in and grab cup off drip tray
        const grab = smoothstep01((drinkElapsedMs - 1220) / 230);
        drinkRaise = grab * 0.14;
        drinkCupRx = -0.35 * (1 - grab);
        drinkCupRz = THREE.MathUtils.lerp(0.18, 0.46, grab);
      } else if (drinkElapsedMs < 3450) {
        const u = THREE.MathUtils.clamp((drinkElapsedMs - 1450) / 2000, 0, 1);
        const liftUp = smoothstep01(u / 0.24);
        const lowerDown = u > 0.78 ? smoothstep01((u - 0.78) / 0.22) : 0;
        drinkRaise = liftUp * (1 - lowerDown);

        // Two unhurried, realistic sips at mouth level (first sip 0.24..0.48, pause, second sip 0.54..0.78)
        const sip1 = u >= 0.24 && u <= 0.48 ? Math.sin(((u - 0.24) / 0.24) * Math.PI) : 0;
        const sip2 = u >= 0.54 && u <= 0.78 ? Math.sin(((u - 0.54) / 0.24) * Math.PI) : 0;
        drinkSipAmt = Math.max(sip1, sip2);

        // Keep cup rim upright while lifting, then tilt slightly toward mouth during sip
        drinkCupRx = THREE.MathUtils.lerp(0.0, -0.14 - drinkSipAmt * 0.24, drinkRaise);
        drinkCupRz = THREE.MathUtils.lerp(0.46, -0.22 - drinkSipAmt * 0.08, drinkRaise);
      } else {
        const retU = THREE.MathUtils.clamp((drinkElapsedMs - 3450) / 400, 0, 1);
        drinkFillReach = smoothstep01(retU < 0.7 ? retU / 0.7 : 1 - (retU - 0.7) / 0.3) * 0.85;
        drinkCupRx = -0.25 * drinkFillReach;
        drinkCupRz = 0.22;
      }
    } else if (drinkStage === 'filling') {
      drinkFillReach = 0.85;
    } else if (drinkStage === 'sipping') {
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 3.8);
      drinkRaise = 0.92;
      drinkSipAmt = wave;
      drinkCupRx = -0.14 - wave * 0.24;
      drinkCupRz = -0.22;
    } else {
      drinkFillReach = 0.65;
    }
  }

  if (rig.handCup) {
    const showCup =
      activeDrink &&
      pose === 'standing' &&
      (drinkStage === 'sipping' ||
        (drinkStage === 'filling' && (drinkElapsedMs ?? 0) >= 1250) ||
        (drinkStage === 'returning' && (drinkElapsedMs ?? 3500) < 3720));
    rig.handCup.visible = showCup;
    if (showCup) {
      rig.handCup.rotation.set(drinkCupRx, 0, drinkCupRz);
    }
  }

  const activePickFile = pickingFile && !activeDrink && sit < 0.25 && lie < 0.05;
  const pickMs = pickElapsedMs ?? ((timeSec * 1000) % 1450);
  const pickReach = activePickFile ? smoothstep01(pickMs / 500) : 0;
  const pickGrasp = activePickFile && pickMs >= 550 ? smoothstep01((pickMs - 550) / 820) : 0;

  const activePlaceFile = placingFile && !activeDrink && sit < 0.25 && lie < 0.05;
  const placeMs = placeElapsedMs ?? 0;
  const placeReach = activePlaceFile
    ? placeMs < 520
      ? smoothstep01(placeMs / 470)
      : 1 - smoothstep01((placeMs - 520) / 380)
    : 0;
  const placeReleased = activePlaceFile && placeMs >= 520;
  const placeFingerOpen = activePlaceFile && placeMs >= 450 ? smoothstep01((placeMs - 450) / 140) : 0;

  if (rig.handFile) {
    const showFile =
      !activeDrink &&
      sit < 0.25 &&
      lie < 0.05 &&
      ((activePickFile && pickMs >= 550) ||
        (activePlaceFile && !placeReleased && holdingFile) ||
        (holdingFile && !activePickFile && !activePlaceFile));
    rig.handFile.visible = showFile;
  }

  if (rig.orthosisMesh) {
    rig.orthosisMesh.visible = !isFppSession;
  }
  if (rig.mobilityAidGroup) {
    rig.mobilityAidGroup.visible = !isFppSession && lie < 0.12 && sit < 0.30 && !activeDrink && !holdingFile;
  }

  if (rig.isSkinnedGlb && rig.bones) {
    const b = rig.bones;
    rig.root.rotation.y = facingRad;

    const isTilted = Math.abs(tiltPitch + Math.PI / 2) > 0.1;
    const lieBreath = breathWave * 0.5 + 0.5;
    const scanScaleMul = isRealScan ? 1.54 / 1.34 : 1;
    const liePosZ =
      bedBodyZOffset ??
      (isTilted ? 0.56 * hScale * scanScaleMul : (isRealScan ? 0.74 : 0.67) * hScale);
    const fppLieShiftTurn = useFppPoise && isFppSession && fppBeh ? fppBeh.curTurn : 0;
    const fppLieShiftKnee = useFppPoise && isFppSession && fppBeh ? fppBeh.curKnee : 0;
    const fppLieShiftArmL = useFppPoise && isFppSession && fppBeh ? fppBeh.curArmL : 0;
    const fppLieShiftArmR = useFppPoise && isFppSession && fppBeh ? fppBeh.curArmR : 0;
    const fppLieShiftElbowR = useFppPoise && isFppSession && fppBeh ? fppBeh.curElbowR : 0;

    const hipShift = isTilted ? 0 : Math.sin(t * 0.21) * 0.020 + fppLieShiftTurn * 0.35;
    let lieHeadYaw =
      (isRealScan ? 0.055 : 0) + Math.sin(t * 0.28) * 0.14 + Math.sin(t * 0.13 + 0.9) * 0.06;
    let lieHeadPitch = (isRealScan ? 0.115 : 0.145) + Math.sin(t * 0.37) * 0.022 + lieBreath * 0.014;
    let lieHeadRoll = Math.sin(t * 0.23) * 0.036;
    let lieEyeYaw = Math.sin(t * 0.45) * 0.04;
    let lieEyePitch = 0.03;

    // Living FPP gaze & eye-first saccades while lying on the treatment table (no early-return freeze!)
    if (useFppPoise && isFppSession && fppBeh && lie >= 0.35) {
      const fppActiveGazeTarget =
        fppBeh.focusMode === 'probe_watch' && attentionTargetWorld
          ? attentionTargetWorld
          : lookTargetWorld;
      const headWorldX = rig.root.position.x - Math.sin(facingRad) * (0.68 * hScale);
      const headWorldZ = rig.root.position.z - Math.cos(facingRad) * (0.68 * hScale);
      const headWorldY = rig.root.position.y + lyingHeight + 0.14 * hScale;

      let baseYaw = 0;
      let basePitch = isRealScan ? 0.105 : 0.13;
      if (fppActiveGazeTarget) {
        const hx = fppActiveGazeTarget.x - headWorldX;
        const hy = fppActiveGazeTarget.y - headWorldY;
        const hz = fppActiveGazeTarget.z - headWorldZ;
        const fwdC = hx * Math.sin(facingRad) + hz * Math.cos(facingRad);
        const leftC = hx * Math.cos(facingRad) - hz * Math.sin(facingRad);
        const targetSupYaw = THREE.MathUtils.clamp(Math.atan2(leftC, Math.max(0.30, hy)), -0.52, 0.52);
        const targetSupPitch = THREE.MathUtils.clamp(
          0.07 + Math.atan2(fwdC, Math.max(0.36, hy)) * 0.32,
          -0.06,
          0.28
        );
        if (fppBeh.focusMode === 'therapist' || fppBeh.focusMode === 'probe_watch') {
          baseYaw = targetSupYaw;
          basePitch = targetSupPitch;
        } else {
          baseYaw = THREE.MathUtils.lerp(targetSupYaw * 0.22, fppBeh.modeYaw, 0.82);
          basePitch = THREE.MathUtils.clamp(0.09 + fppBeh.modePitch * 0.55, -0.05, 0.26);
        }
      }
      if (timeSec >= fppBeh.nextSaccadeAt) {
        // Alternate eye focus slightly (left eye / right eye / room detail) instead of fixed stare
        fppBeh.sacYaw = Math.sin(timeSec * 19.3 + actorSeed) * 0.048;
        fppBeh.sacPitch = Math.cos(timeSec * 23.1 + actorSeed) * 0.032;
        fppBeh.nextSaccadeAt =
          timeSec + 0.75 + Math.abs(Math.sin(timeSec * 7.1 + actorSeed)) * 1.45;
      }
      const nodL =
        timeSec < fppBeh.nodUntil && !speakingActive
          ? Math.sin((1 - (fppBeh.nodUntil - timeSec) / 0.95) * Math.PI * 2) * 0.032
          : 0;
      const supineOnly = supineW + sideW * 0.35;
      const desiredHeadY = baseYaw * supineOnly;
      const desiredHeadP = (basePitch + nodL) * supineW + 0.10 * (1 - supineW);
      const desiredHeadR = fppBeh.modeRoll * supineW;

      fppBeh.curHeadYaw = THREE.MathUtils.damp(fppBeh.curHeadYaw, desiredHeadY * 0.72, 3.8, frameDt);
      fppBeh.curHeadPitch = THREE.MathUtils.damp(fppBeh.curHeadPitch, desiredHeadP * 0.85, 4.0, frameDt);
      fppBeh.curHeadRoll = THREE.MathUtils.damp(fppBeh.curHeadRoll, desiredHeadR, 3.6, frameDt);

      const wantLieEyeY = THREE.MathUtils.clamp(
        desiredHeadY - fppBeh.curHeadYaw + fppBeh.sacYaw,
        -0.22,
        0.22
      );
      const wantLieEyeP = THREE.MathUtils.clamp(
        (desiredHeadP - fppBeh.curHeadPitch) * 0.75 + fppBeh.sacPitch,
        -0.14,
        0.14
      );
      fppBeh.curEyeYaw = THREE.MathUtils.damp(fppBeh.curEyeYaw, wantLieEyeY, 26, frameDt);
      fppBeh.curEyePitch = THREE.MathUtils.damp(fppBeh.curEyePitch, wantLieEyeP, 26, frameDt);

      lieHeadYaw = fppBeh.curHeadYaw;
      lieHeadPitch = fppBeh.curHeadPitch + lieBreath * 0.012;
      lieHeadRoll = fppBeh.curHeadRoll;
      lieEyeYaw = fppBeh.curEyeYaw;
      lieEyePitch = fppBeh.curEyePitch;
    }

    const kneeRestBaseL = isTilted ? 0.03 : isRealScan ? 0.16 : 0.11;
    const kneeRestBaseR = isTilted ? 0.03 : isRealScan ? 0.24 : 0.11;
    const kneeRelaxL =
      kneeRestBaseL +
      (isTilted
        ? 0
        : Math.pow(Math.max(0, Math.sin(t * 0.19)), 1.5) * 0.18 + Math.max(0, fppLieShiftKnee) * 0.9);
    const kneeRelaxR =
      kneeRestBaseR +
      (isTilted
        ? 0
        : Math.pow(Math.max(0, Math.sin(t * 0.19 + 2.55)), 1.5) * 0.16 +
          Math.max(0, -fppLieShiftKnee) * 0.9);
    const ankleL = Math.sin(t * 0.54) * 0.045;
    const ankleR = Math.sin(t * 0.47 + 1.4) * 0.045;
    const armRelaxL =
      Math.pow(Math.max(0, Math.sin(t * 0.23 + 0.6)), 1.4) * 0.12 +
      Math.max(0, fppLieShiftArmL) * 0.6;
    const armRelaxR =
      Math.pow(Math.max(0, Math.cos(t * 0.21)), 1.4) * 0.12 + fppLieShiftElbowR * 0.55;

    // Unified anatomical targets for horizontal bed postures (Supine, Prone, Right Side, Left Side)
    const hipShiftEff = hipShift * (supineW + 0.35 * proneW);
    const lieHipsY = hipShiftEff * 0.55;
    const lieHipsZ = hipShiftEff - sideSign * 0.04;
    const lieTorsoX =
      supineW * (0.018 + lieBreath * (0.022 + sighAmt * 0.016)) +
      proneW * (-0.018 - lieBreath * 0.015) +
      sideW * (0.045 + lieBreath * 0.012);
    const lieTorsoY =
      (Math.sin(t * 0.24) * 0.018 + fppLieShiftTurn * 0.45) * (1 - 0.5 * sideW) + sideSign * 0.04;
    const lieTorsoZ = -hipShiftEff * 0.5 + sideSign * 0.03;
    const lieChestX =
      supineW * (0.015 + lieBreath * (0.030 + sighAmt * 0.024)) +
      proneW * (-0.012 - lieBreath * 0.022) +
      sideW * (0.035 + lieBreath * 0.02);
    const lieChestY = Math.sin(t * 0.26) * 0.015 * (1 - 0.5 * sideW);
    const lieChestZ = sideSign * 0.025;
    const lieShLZ =
      (isRealScan ? -0.028 : -0.045) -
      lieBreath * (0.015 + sighAmt * 0.018) +
      rightW * 0.03 -
      leftW * 0.05;
    const lieShRZ =
      (isRealScan ? 0.028 : 0.045) +
      lieBreath * (0.015 + sighAmt * 0.018) -
      leftW * 0.03 +
      rightW * 0.05;

    const lieULX =
      supineW * (-0.04 - kneeRelaxL * 0.58) + proneW * 0.035 + rightW * -0.46 + leftW * -0.18;
    const lieULY =
      supineW * ((isRealScan ? 0.13 : 0.065) + Math.sin(t * 0.17) * 0.024) +
      proneW * 0.04 +
      rightW * -0.08 +
      leftW * 0.02;
    const lieULZ = supineW * 0.052 + proneW * 0.048 + rightW * -0.095 + leftW * 0.015;
    const lieLLX =
      supineW * ((isTilted ? 0.06 : 0.10) + kneeRelaxL * 1.1) +
      proneW * (0.24 + Math.sin(t * 0.35) * 0.03) +
      rightW * 0.7 +
      leftW * 0.28;
    const lieFootLX =
      supineW * ((isTilted ? 0.05 : isRealScan ? 0.22 : 0.14) + ankleL) +
      proneW * (0.26 + ankleL * 0.5) +
      rightW * 0.16 +
      leftW * 0.12;
    const lieFootLY = supineW * 0.045;

    const lieURX =
      supineW * (-0.04 - kneeRelaxR * 0.58) + proneW * 0.035 + rightW * -0.18 + leftW * -0.46;
    const lieURY =
      supineW * ((isRealScan ? -0.13 : -0.065) - Math.cos(t * 0.16) * 0.024) +
      proneW * -0.04 +
      rightW * -0.02 +
      leftW * 0.08;
    const lieURZ = supineW * -0.052 + proneW * -0.048 + rightW * -0.015 + leftW * 0.095;
    const lieLRX =
      supineW * ((isTilted ? 0.06 : 0.10) + kneeRelaxR * 1.1) +
      proneW * (0.24 + Math.cos(t * 0.32) * 0.03) +
      rightW * 0.28 +
      leftW * 0.7;
    const lieFootRX =
      supineW * ((isTilted ? 0.05 : isRealScan ? 0.24 : 0.14) + ankleR) +
      proneW * (0.26 + ankleR * 0.5) +
      rightW * 0.12 +
      leftW * 0.16;
    const lieFootRY = supineW * -0.045;

    const liePainGuardR =
      useFppPoise && isFppSession && !hasRelief && vasPain >= 4.5 && (clinicalPainRegion === 'shoulder' || clinicalPainRegion === 'neck')
        ? THREE.MathUtils.clamp((vasPain - 4.0) / 6.0, 0, 1) * supineW
        : 0;

    // Anatomically grounded lying arms: zero hip/ribcage/mattress clipping across supine, prone & side postures
    const lieArmDropL = (isRealScan
      ? supineW * -1.33 + proneW * -1.33 + rightW * -1.34 + leftW * -1.48
      : supineW * -1.41 + proneW * -1.35 + rightW * -1.53 + leftW * -1.28) + rbArmOffset;
    const lieArmSwingL = isRealScan
      ? supineW * (0.12 + Math.sin(t * 0.31) * 0.015 + fppLieShiftArmL * 0.45) +
        proneW * 0.05 +
        rightW * 0.02 +
        leftW * -0.58
      : supineW * (-0.06 + Math.sin(t * 0.31) * 0.035 - armRelaxL * 0.16) +
        proneW * 0.08 +
        rightW * -0.14 +
        leftW * -0.34;
    const lieArmAdductL = isRealScan
      ? leftW * -0.35 + supineW * (fppLieShiftArmL < 0 ? -0.04 : 0)
      : 0;
    const lieElbowL = isRealScan
      ? supineW * (0.16 + armRelaxL * 0.25) + proneW * 0.05 + rightW * 0.36 + leftW * 0.85
      : supineW * (0.26 + armRelaxL) + proneW * 0.14 + rightW * 0.44 + leftW * 0.72;

    const lieArmDropR = (isRealScan
      ? supineW * 1.33 + proneW * 1.33 + rightW * 1.48 + leftW * 1.34
      : supineW * 1.41 + proneW * 1.35 + rightW * 1.28 + leftW * 1.53) - rbArmOffset;
    const lieArmSwingR = isRealScan
      ? supineW * (0.12 + Math.cos(t * 0.28) * 0.015 - lieBreath * 0.012 + fppLieShiftArmR * 0.45 - liePainGuardR * 0.08) +
        proneW * 0.05 +
        rightW * -0.58 +
        leftW * 0.02
      : supineW * (-0.075 + Math.cos(t * 0.28) * 0.035 - armRelaxR * 0.16) +
        proneW * 0.08 +
        rightW * -0.34 +
        leftW * -0.14;
    const lieArmAdductR = isRealScan
      ? rightW * 0.35 + supineW * (liePainGuardR * 0.12)
      : 0;
    const lieElbowR = isRealScan
      ? supineW * (0.20 + armRelaxR * 0.28 + lieBreath * 0.02 + liePainGuardR * 0.24) +
        proneW * 0.06 +
        rightW * 0.85 +
        leftW * 0.36
      : supineW * (0.28 + armRelaxR) + proneW * 0.14 + rightW * 0.72 + leftW * 0.44;

    const lieNeckX = supineW * (0.04 + lieHeadPitch * 0.22) + proneW * -0.08 + sideW * 0.04;
    const lieNeckY = supineW * (lieHeadYaw * 0.42) + proneW * 0.32 + sideW * (sideSign * -0.06 + lieHeadYaw * 0.2);
    const lieNeckZ = supineW * (lieHeadRoll * 0.35) + proneW * -0.04 + sideW * (sideSign * 0.06);
    const effLieHeadPitch = supineW * lieHeadPitch + proneW * -0.12 + sideW * 0.1;
    const effLieHeadYaw =
      useFppPoise && isFppSession
        ? supineW * (lieHeadYaw * 0.82) +
          proneW * (0.66 + Math.sin(t * 0.24) * 0.04) +
          sideW * (sideSign * -0.1 + lieHeadYaw * 0.45)
        : supineW * (lieHeadYaw * 0.72) +
          proneW * (0.66 + Math.sin(t * 0.24) * 0.04) +
          sideW * (sideSign * -0.1 + Math.sin(t * 0.22) * 0.05);
    const effLieHeadRoll =
      supineW * lieHeadRoll + proneW * -0.08 + sideW * (sideSign * 0.09);

    // Anatomical regional stimulation offsets (local muscle twitches + high-intensity natural squirm & bracing)
    const twUpperL = stimRegion === 'upper_l' ? 1 : stimRegion === 'general' ? 0.3 : 0;
    const twUpperR = stimRegion === 'upper_r' ? 1 : stimRegion === 'general' ? 0.3 : 0;
    const twThighL = stimRegion === 'thigh_l' || stimRegion === 'shin_l' ? 1 : stimRegion === 'general' ? 0.35 : 0;
    const twThighR = stimRegion === 'thigh_r' || stimRegion === 'shin_r' ? 1 : stimRegion === 'general' ? 0.35 : 0;
    const twTorso = stimRegion === 'torso' ? 1 : stimRegion === 'neck' ? 0.45 : stimRegion === 'general' ? 0.35 : 0.12;
    const twNeck = stimRegion === 'neck' ? 1 : stimRegion === 'upper_l' || stimRegion === 'upper_r' ? 0.35 : 0.15;
    const absTwitch = Math.max(0, stimTwitch);

    const lieShrug = highDiscomfort * 0.036 + sSpike * 0.032;
    const lieArmBrace = highDiscomfort * 0.16 + sSpike * 0.12;
    const lieTorsoSquirmX =
      supineW * (highDiscomfort * 0.035 + stimSq2 * 0.025 + absTwitch * twTorso * 0.028) +
      proneW * (-highDiscomfort * 0.02 - absTwitch * twTorso * 0.018) +
      sideW * (stimSq2 * 0.028);
    const lieTorsoSquirmY = stimSq1 * 0.055 * (1 - 0.35 * sideW) + sSpike * stimDir * 0.045;
    const lieKneePull =
      (supineW + sideW * 0.75) * (highDiscomfort * 0.11 + sSpike * 0.09 + stimSq1 * 0.035);
    const lieShinFlex =
      (supineW * 1.45 + proneW * 0.95 + sideW * 1.1) * (highDiscomfort * 0.12 + sSpike * 0.10);
    const lieHeadAvertYaw = stimDir * (highDiscomfort * 0.16 + sSpike * 0.12 + stimSq2 * 0.05);
    const lieHeadAvertPitch =
      supineW * (highDiscomfort * 0.05 + sSpike * 0.04) + proneW * (-highDiscomfort * 0.03);
    const lieHeadAvertRoll = -stimDir * (highDiscomfort * 0.055 + sSpike * 0.04);

    // Fast path for full horizontal bed posture (Supine / Prone / Right Side / Left Side)
    if (lie >= 0.999) {
      rig.bodyPivot.rotation.set(tiltPitch, bodyRoll, 0);
      rig.bodyPivot.position.set(0, lyingHeight, liePosZ);

      applyCharEuler(b['Hips'], 0, lieHipsY + stimSq1 * 0.028, lieHipsZ + stimSq2 * 0.018);
      if (isRealScan && b['Abdomen']) {
        applyCharEuler(
          b['Abdomen'],
          (lieTorsoX + lieTorsoSquirmX) * 0.45,
          (lieTorsoY + lieTorsoSquirmY) * 0.45,
          lieTorsoZ * 0.45
        );
      }
      applyCharEuler(
        b['Torso'],
        (lieTorsoX + lieTorsoSquirmX) * (isRealScan ? 0.65 : 1),
        (lieTorsoY + lieTorsoSquirmY) * (isRealScan ? 0.65 : 1),
        lieTorsoZ * (isRealScan ? 0.65 : 1)
      );
      applyCharEuler(
        b['Chest'],
        lieChestX + lieTorsoSquirmX * 0.55,
        lieChestY + lieTorsoSquirmY * 0.45,
        lieChestZ
      );
      applyCharEuler(b['ShoulderL'], 0, 0, lieShLZ - lieShrug - absTwitch * twUpperL * 0.042);
      applyCharEuler(b['ShoulderR'], 0, 0, lieShRZ + lieShrug + absTwitch * twUpperR * 0.042);

      applyCharEuler(
        b['UpperLegL'],
        lieULX - lieKneePull * 0.55 - absTwitch * twThighL * 0.038,
        lieULY,
        lieULZ
      );
      applyCharEuler(
        b['UpperLegR'],
        lieURX - lieKneePull * 0.55 - absTwitch * twThighR * 0.038,
        lieURY,
        lieURZ
      );
      applyCharEuler(b['LowerLegL'], lieLLX + lieShinFlex + absTwitch * twThighL * 0.072, 0, 0);
      applyCharEuler(b['LowerLegR'], lieLRX + lieShinFlex + absTwitch * twThighR * 0.072, 0, 0);
      applyCharEuler(b['FootL'], lieFootLX + absTwitch * twThighL * 0.045, lieFootLY, 0);
      applyCharEuler(b['FootR'], lieFootRX + absTwitch * twThighR * 0.045, lieFootRY, 0);

      applyArmSagittal(
        b['UpperArmL'],
        lieArmDropL,
        lieArmSwingL - supineW * (absTwitch * twUpperL * 0.055 + lieArmBrace * 0.35),
        lieArmAdductL
      );
      applyArmSagittal(
        b['UpperArmR'],
        lieArmDropR,
        lieArmSwingR - supineW * (absTwitch * twUpperR * 0.055 + lieArmBrace * 0.35),
        lieArmAdductR
      );
      applyLocalElbowFlex(
        b['LowerArmL'],
        true,
        lieElbowL + lieArmBrace + absTwitch * twUpperL * 0.085,
        isRealScan,
        isRocketbox
      );
      applyLocalElbowFlex(
        b['LowerArmR'],
        false,
        lieElbowR + lieArmBrace + absTwitch * twUpperR * 0.085,
        isRealScan,
        isRocketbox
      );
      if (isRealScan) {
        const lieHandPron = supineW * 1.05 + proneW * 0.25 + rightW * 0.35 - leftW * 0.35;
        applyLocalHandPose(
          b['HandL'],
          -highDiscomfort * 0.14 + fppLieShiftArmL * 0.08,
          lieHandPron + fppLieShiftArmL * 0.25,
          0,
          isRocketbox
        );
        applyLocalHandPose(
          b['HandR'],
          -highDiscomfort * 0.14 + fppLieShiftArmR * 0.08,
          -lieHandPron - fppLieShiftArmR * 0.25,
          0,
          isRocketbox
        );
      }
      const lieCurlGrip = THREE.MathUtils.clamp(0.28 + highDiscomfort * 0.32 + sSpike * 0.24, 0, 0.92);
      const fingerLife = useFppPoise && isFppSession ? 1 : 0;
      applyNaturalHandFingers(b, 'L', lieCurlGrip, isRealScan, isRocketbox, fingerLife, t);
      applyNaturalHandFingers(b, 'R', lieCurlGrip, isRealScan, isRocketbox, fingerLife, t);

      applyCharEuler(
        b['Neck'],
        lieNeckX + lieHeadAvertPitch * 0.35 + absTwitch * twNeck * 0.025,
        lieNeckY + lieHeadAvertYaw * 0.42,
        lieNeckZ + lieHeadAvertRoll * 0.35
      );
      applyCharEuler(
        b['Head'],
        effLieHeadPitch + lieHeadAvertPitch,
        effLieHeadYaw + lieHeadAvertYaw * 0.65,
        effLieHeadRoll + lieHeadAvertRoll
      );
      if (isRealScan) {
        applyCharEuler(b['EyeL'], lieEyePitch, lieEyeYaw - lieHeadAvertYaw * 0.22, 0);
        applyCharEuler(b['EyeR'], lieEyePitch, lieEyeYaw - lieHeadAvertYaw * 0.22, 0);
      }
      if (rig.eyePivots) {
        const clampedLieEyeYaw = THREE.MathUtils.clamp(lieEyeYaw - lieHeadAvertYaw * 0.22, -0.15, 0.15);
        const clampedLieEyePitch = THREE.MathUtils.clamp(lieEyePitch, -0.10, 0.10);
        rig.eyePivots[0].rotation.set(clampedLieEyePitch, clampedLieEyeYaw, 0);
        rig.eyePivots[1].rotation.set(clampedLieEyePitch, clampedLieEyeYaw, 0);
      }
      return;
    }

    const gaitActive = Boolean(activeGait ?? inTreatment) && pose !== 'seated' && lie < 0.05;
    const activeBlend = (gaitActive ? 1 : walkBlend ?? (isMoving ? 1 : 0)) * (1 - sit) * (1 - lie);
    const pushAmt = THREE.MathUtils.clamp(doorPush, 0, 1) * (1 - sit) * (1 - lie);
    const breath = breathWave * 0.015;
    const standIdleAmt = (1 - activeBlend) * (1 - sit) * (1 - pushAmt) * (1 - lie);

    // Organic weight shift that settles gently on one leg before shifting to the other
    const standWeightWave = Math.tanh(Math.sin(t * 0.34) * 2.1);
    const standWeight =
      (standWeightWave * 0.68 + Math.sin(t * 0.15 + 1.2) * 0.32) * standIdleAmt;

    // Exact hip-joint world alignment: itemBase(0.08) + seatHeight + seatedThighPad - rootY(0.02) - hipHeight
    const hipH = rig.hipHeight ?? (isRealScan ? 0.833 : 0.63) * hScale;
    const sitThighPad = isRealScan
      ? seatHeight <= 0.44
        ? 0.032
        : 0.056
      : 0.068 * hScale;
    const sitHipY = THREE.MathUtils.clamp(
      0.06 + seatHeight + sitThighPad - hipH,
      -0.72,
      0.25
    );

    const phase = gaitActive
      ? timeSec * 4.2 * THREE.MathUtils.clamp(gaitSpeed, 0.35, 1.8)
      : walkPhase;
    const sinP = Math.sin(phase);
    const stride = sinP + 0.075 * Math.sin(phase * 2);
    const armStride = Math.sin(phase - 0.22);
    const cosP = Math.cos(phase);
    const cos2 = Math.cos(phase * 2);
    const climbAmt = THREE.MathUtils.clamp(stairClimb, 0, 1) * activeBlend;
    const descAmt = THREE.MathUtils.clamp(-stairClimb, 0, 1) * activeBlend;
    const stairEffort = Math.max(climbAmt, descAmt);

    // Smooth human double-peaked COM vertical trajectory (+cos2 rises at mid-stance, dips softly at double support)
    const floorStandingY = isRealScan ? 0.060 : 0.042;
    const walkVerticalBob = isRealScan
      ? (cos2 * 0.011 - 0.009) * activeBlend
      : (-cos2 * 0.015 - 0.008) * activeBlend;
    const standY =
      floorStandingY +
      walkVerticalBob +
      0.024 * Math.abs(sinP) * climbAmt -
      0.014 * descAmt -
      Math.abs(standWeight) * 0.007;
    const standX = -cosP * (isRealScan ? 0.012 : 0.016) * activeBlend + standWeight * 0.036;

    const sitBackOffset = isRealScan ? (seatHeight <= 0.44 ? -0.055 : -0.025) : -0.012;
    const basePosX = standX;
    const basePosY = THREE.MathUtils.lerp(standY, sitHipY, sit);
    const basePosZ = THREE.MathUtils.lerp(0, sitBackOffset, sit);

    // Anchor the hip joint (0, hipH, 0) along a physically grounded trajectory instead of linearly
    // lerping foot-origin bodyPivot across a 90deg rotation (which otherwise balloons hips +14cm mid-air).
    const theta = THREE.MathUtils.lerp(0, tiltPitch, lie);
    const hipStartY = basePosY + hipH;
    const hipStartZ = basePosZ;
    const hipEndY = lyingHeight + hipH * Math.cos(tiltPitch);
    const hipEndZ = liePosZ + hipH * Math.sin(tiltPitch);
    const hipShiftArc = Math.sin(lie * Math.PI) * 0.012;
    const hipTargetY = THREE.MathUtils.lerp(hipStartY, hipEndY, lie) + hipShiftArc;
    const hipTargetZ = THREE.MathUtils.lerp(hipStartZ, hipEndZ, lie);

    const rollBlend = smoothstep01((lie - 0.18) / 0.72);
    rig.bodyPivot.rotation.set(theta, bodyRoll * rollBlend, 0);
    rig.bodyPivot.position.set(
      THREE.MathUtils.lerp(basePosX, 0, lie),
      hipTargetY - hipH * Math.cos(theta),
      hipTargetZ - hipH * Math.sin(theta)
    );

    const walkHipY = -stride * (isRocketbox ? 0.082 : 0.070) * activeBlend + standWeight * 0.040;
    const walkHipZ = stride * (isRocketbox ? 0.036 : 0.032) * activeBlend + standWeight * 0.055;
    const sitHipSway = Math.sin(t * 0.33) * 0.014 * (seatedActivity === 'idle' ? 1 : 0.4);
    const baseHipX = isRealScan ? THREE.MathUtils.lerp(0.0, seatHeight <= 0.44 ? -0.08 : -0.04, sit) : 0;
    const baseHipY = walkHipY * (1 - sit);
    const baseHipZ = walkHipZ * (1 - sit) + sitHipSway * sit;
    applyCharEuler(
      b['Hips'],
      THREE.MathUtils.lerp(baseHipX, 0, lie),
      THREE.MathUtils.lerp(baseHipY, lieHipsY, lie),
      THREE.MathUtils.lerp(baseHipZ, lieHipsZ, lie)
    );

    // Subtle clinical guarding vs. visible post-treatment relaxation in FPP
    const fppPainGuard =
      useFppPoise && isFppSession && lie < 0.25 && !hasRelief
        ? THREE.MathUtils.clamp((vasPain - 3.5) / 6.5, 0, 1)
        : 0;
    const fppReliefEase = useFppPoise && isFppSession && hasRelief && lie < 0.25 ? 1 : 0;

    // Gentle torso/chest orientation toward the clinician when walking around the patient in FPP
    let fppClinicianYawRaw = 0;
    if (
      useFppPoise &&
      isFppSession &&
      lookTargetWorld &&
      lie < 0.2 &&
      !activeDrink &&
      !activePickFile &&
      !activePlaceFile
    ) {
      let dy = Math.atan2(lookTargetWorld.x - rig.root.position.x, lookTargetWorld.z - rig.root.position.z) - facingRad;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      fppClinicianYawRaw = THREE.MathUtils.clamp(dy, -0.78, 0.78);
    }
    const fppTorsoFollowYaw =
      useFppPoise && isFppSession && fppBeh
        ? THREE.MathUtils.clamp(fppBeh.curHeadYaw * 0.24 + fppClinicianYawRaw * 0.08, -0.18, 0.18) * (1 - lie)
        : 0;

    // Subtle seated posture micro-adjustments while listening in FPP (~autonomous 6-10s shifts)
    const fppShiftLean = useFppPoise && isFppSession && fppBeh ? fppBeh.curLean : 0;
    const fppShiftTurn = useFppPoise && isFppSession && fppBeh ? fppBeh.curTurn : 0;
    const fppShiftArmL = useFppPoise && isFppSession && fppBeh ? fppBeh.curArmL : 0;
    const fppShiftArmR = useFppPoise && isFppSession && fppBeh ? fppBeh.curArmR : 0;
    const fppShiftElbowR = useFppPoise && isFppSession && fppBeh ? fppBeh.curElbowR : 0;
    const fppShiftKnee = useFppPoise && isFppSession && fppBeh ? fppBeh.curKnee : 0;
    const fppPainGuardUpper =
      fppPainGuard > 0.1 && (clinicalPainRegion === 'shoulder' || clinicalPainRegion === 'neck')
        ? fppPainGuard
        : 0;
    const fppSitMicro =
      useFppPoise && isFppSession && sit > 0.5 && lie < 0.1 && !speakingActive
        ? Math.pow(Math.max(0, (Math.sin(t * 0.34 + 0.8) - 0.52) / 0.48), 2)
        : 0;

    // Seated torso, arms & head targets based on natural activity
    let sitTorsoX = isRealScan
      ? (seatHeight <= 0.44 ? -0.050 : 0.040) +
        (isFppSession
          ? (speakingActive ? 0.036 : 0.014) - fppPainGuard * 0.024 + fppReliefEase * 0.010 + fppShiftLean
          : 0) +
        Math.sin(t * 0.24) * 0.014 +
        breath * 0.38
      : -0.068 + Math.sin(t * 0.24) * 0.026 + breath * 0.4;
    let sitTorsoY =
      Math.sin(t * 0.36) * (isFppSession ? 0.016 : 0.038) + fppTorsoFollowYaw * 0.55 + fppShiftTurn;
    let sitTorsoZ =
      Math.sin(t * 0.29) * (isFppSession ? 0.012 : 0.018) + fppPainGuard * 0.018 * stimDir + fppShiftTurn * 0.35;
    let sitChestX =
      (isRealScan ? (seatHeight <= 0.44 ? 0.020 : -0.035) : -0.035) +
      (isFppSession ? (speakingActive ? 0.020 : 0.010) - fppPainGuard * 0.012 + fppShiftLean * 0.5 : 0) +
      breath * (0.88 + sighAmt * 0.65);
    let sitArmLSwing =
      (isRealScan ? -0.18 : -0.12) + Math.sin(t * 0.37) * 0.016 - fppSitMicro * 0.04 + fppShiftArmL * 0.65;
    let sitArmRSwing =
      (isRealScan ? -0.20 : -0.12) +
      Math.cos(t * 0.33) * 0.016 -
      fppSitMicro * 0.11 +
      fppShiftArmR * 0.75 -
      fppPainGuard * (isFppSession ? 0.08 + fppPainGuardUpper * 0.14 : 0);
    let sitElbowLFlex =
      (isRealScan ? 0.70 : 0.56) + Math.sin(t * 0.41) * 0.020 + fppSitMicro * 0.05 + fppShiftArmL * 0.35;
    let sitElbowRFlex =
      (isRealScan ? 0.73 : 0.56) +
      Math.cos(t * 0.39) * 0.020 +
      fppSitMicro * 0.14 +
      fppShiftElbowR * 0.7 +
      fppPainGuard * (isFppSession ? 0.18 + fppPainGuardUpper * 0.32 : 0);
    const rawSitGlance = Math.sin(t * 0.34);
    const easedSitGlance = Math.pow(Math.abs(rawSitGlance), 2.1) * Math.sign(rawSitGlance);
    let sitLookYaw = easedSitGlance * 0.22 + Math.sin(t * 0.14 + 0.8) * 0.06;
    let sitLookPitch = Math.sin(t * 0.46) * 0.028 + Math.sin(t * 0.19) * 0.018;

    let sitArmLAdduct = isRealScan ? -0.22 : 0;
    let sitArmRAdduct = isRealScan ? 0.22 : 0;

    const typingCycle = (t + seedMod * 2.7) % 6.6;
    const typingBurst =
      seatedActivity === 'typing' && typingCycle < 4.4
        ? smoothstep01(typingCycle / 0.35) * (typingCycle > 4.05 ? smoothstep01((4.4 - typingCycle) / 0.35) : 1)
        : 0;
    const typingMouseBlend =
      seatedActivity === 'typing' && typingCycle >= 4.4 && typingCycle < 6.1
        ? Math.sin(((typingCycle - 4.4) / 1.7) * Math.PI)
        : 0;
    const typingTapL = typingBurst * Math.sin(timeSec * 14.2);
    const typingTapR = typingBurst * Math.cos(timeSec * 15.8);

    if (seatedActivity === 'typing') {
      sitTorsoX = 0.095 + breath * 0.35;
      sitTorsoY = Math.sin(t * 0.65) * 0.022 - typingMouseBlend * 0.032;
      sitTorsoZ = Math.sin(t * 0.42) * 0.012;
      sitChestX = 0.05 + breath * 0.7;
      sitArmLSwing = -0.49 + typingBurst * Math.sin(timeSec * 4.4) * 0.022 + typingTapL * 0.012;
      sitArmRSwing =
        -0.49 +
        typingBurst * Math.cos(timeSec * 4.7) * 0.022 +
        typingTapR * 0.012 -
        typingMouseBlend * 0.03 +
        typingMouseBlend * Math.sin(timeSec * 3.1) * 0.015;
      sitArmLAdduct = isRealScan ? -0.16 : -0.06;
      sitArmRAdduct = (isRealScan ? 0.16 : 0.06) - typingMouseBlend * 0.19;
      sitElbowLFlex = 1.24 + typingTapL * 0.058;
      sitElbowRFlex = 1.24 + typingTapR * 0.058 - typingMouseBlend * 0.08;
      sitLookYaw = Math.sin(t * 0.85) * 0.062 - typingMouseBlend * 0.045;
      sitLookPitch = 0.048 + Math.sin(t * 1.45) * 0.018;
    } else if (seatedActivity === 'writing') {
      sitTorsoX = 0.115 + breath * 0.3;
      sitTorsoY = -0.065 + Math.sin(timeSec * 1.9) * 0.014;
      sitTorsoZ = -0.018;
      sitChestX = 0.055 + breath * 0.6;
      sitArmLSwing = -0.34 + Math.sin(t * 0.9) * 0.015;
      sitArmRSwing = -0.47 + Math.sin(timeSec * 4.8) * 0.036;
      sitArmLAdduct = isRealScan ? -0.14 : -0.04;
      sitArmRAdduct = isRealScan ? 0.05 : -0.06;
      sitElbowLFlex = 1.02;
      sitElbowRFlex = 1.14 + Math.cos(timeSec * 6.4) * 0.052;
      sitLookYaw = -0.115 + Math.sin(timeSec * 2.3) * 0.032;
      sitLookPitch = 0.19 + Math.sin(t * 1.6) * 0.022;
    } else if (seatedActivity === 'glance') {
      sitTorsoX = -0.02 + breath * 0.4;
      sitTorsoY = Math.sin(t * 0.72) * 0.065;
      sitTorsoZ = Math.sin(t * 0.42) * 0.018;
      sitChestX = 0.005 + breath * 0.8;
      sitArmLSwing = -0.22 + Math.sin(t * 0.65) * 0.03;
      sitArmRSwing = -0.26 + Math.cos(t * 0.72) * 0.04;
      sitArmLAdduct = isRealScan ? -0.15 : 0.02;
      sitArmRAdduct = isRealScan ? 0.15 : -0.02;
      sitElbowLFlex = 0.82;
      sitElbowRFlex = 0.88 + Math.sin(t * 1.05) * 0.055;
      sitLookYaw = Math.sin(t * 0.84) * 0.28;
      sitLookPitch = -0.035 + Math.sin(t * 0.68) * 0.038;
    } else if (seatedActivity === 'rest') {
      sitTorsoX = -0.095 + breath * 0.5;
      sitTorsoY = Math.sin(t * 0.35) * 0.04;
      sitTorsoZ = Math.sin(t * 0.28) * 0.024;
      sitChestX = -0.045 + breath;
      sitArmLSwing = -0.10 + Math.sin(t * 0.45) * 0.025;
      sitArmRSwing = -0.10 + Math.cos(t * 0.41) * 0.025;
      sitArmLAdduct = isRealScan ? -0.18 : 0.05;
      sitArmRAdduct = isRealScan ? 0.18 : -0.05;
      sitElbowLFlex = 0.56;
      sitElbowRFlex = 0.56 + Math.sin(t * 0.5) * 0.04;
      sitLookYaw = Math.sin(t * 0.52) * 0.22;
      sitLookPitch = -0.025 + Math.sin(t * 0.4) * 0.032;
    } else if (activeBike && lie < 0.05) {
      // Lean forward gently to grip ergometer handlebars while cycling
      sitTorsoX = 0.14 + breath * 0.45;
      sitTorsoY = Math.sin(timeSec * 1.1) * 0.018;
      sitChestX = 0.06 + breath * 0.7;
      sitArmLSwing = -0.78 + Math.sin(timeSec * 2.2) * 0.025;
      sitArmRSwing = -0.78 + Math.cos(timeSec * 2.2) * 0.025;
      sitElbowLFlex = 0.46;
      sitElbowRFlex = 0.46;
      sitLookYaw = Math.sin(t * 0.5) * 0.06;
      sitLookPitch = 0.08;
    } else if (!inTreatment && lie < 0.05 && !isRealScan) {
      // Waiting room / courtyard seated subtle hand adjustment
      const gestCycle = Math.sin(t * 0.39 + 0.5);
      const sitGest = Math.max(0, (gestCycle - 0.64) / 0.36);
      const smoothGest = sitGest * sitGest * (3 - 2 * sitGest);
      sitArmRSwing -= smoothGest * 0.22;
      sitElbowRFlex += smoothGest * 0.36;
    }

    // Smoothly blend between seated activities so transitions (typing -> glancing -> resting) never snap
    if (!rig.smoothedSeated) {
      rig.smoothedSeated = {
        torsoX: sitTorsoX,
        torsoY: sitTorsoY,
        torsoZ: sitTorsoZ,
        chestX: sitChestX,
        armLSwing: sitArmLSwing,
        armRSwing: sitArmRSwing,
        armLAdduct: sitArmLAdduct,
        armRAdduct: sitArmRAdduct,
        elbowL: sitElbowLFlex,
        elbowR: sitElbowRFlex,
        lookYaw: sitLookYaw,
        lookPitch: sitLookPitch,
        init: false,
      };
    }
    const ss = rig.smoothedSeated;
    if (sit > 0.2 && lie < 0.1) {
      if (!ss.init) {
        ss.torsoX = sitTorsoX;
        ss.torsoY = sitTorsoY;
        ss.torsoZ = sitTorsoZ;
        ss.chestX = sitChestX;
        ss.armLSwing = sitArmLSwing;
        ss.armRSwing = sitArmRSwing;
        ss.armLAdduct = sitArmLAdduct;
        ss.armRAdduct = sitArmRAdduct;
        ss.elbowL = sitElbowLFlex;
        ss.elbowR = sitElbowRFlex;
        ss.lookYaw = sitLookYaw;
        ss.lookPitch = sitLookPitch;
        ss.init = true;
      } else {
        const sRate = 6.8;
        const armRate = seatedActivity === 'typing' ? 12.5 : 6.8;
        ss.torsoX = THREE.MathUtils.damp(ss.torsoX, sitTorsoX, sRate, frameDt);
        ss.torsoY = THREE.MathUtils.damp(ss.torsoY, sitTorsoY, sRate, frameDt);
        ss.torsoZ = THREE.MathUtils.damp(ss.torsoZ, sitTorsoZ, sRate, frameDt);
        ss.chestX = THREE.MathUtils.damp(ss.chestX, sitChestX, sRate, frameDt);
        ss.armLSwing = THREE.MathUtils.damp(ss.armLSwing, sitArmLSwing, armRate, frameDt);
        ss.armRSwing = THREE.MathUtils.damp(ss.armRSwing, sitArmRSwing, armRate, frameDt);
        ss.armLAdduct = THREE.MathUtils.damp(ss.armLAdduct, sitArmLAdduct, sRate, frameDt);
        ss.armRAdduct = THREE.MathUtils.damp(ss.armRAdduct, sitArmRAdduct, sRate, frameDt);
        ss.elbowL = THREE.MathUtils.damp(ss.elbowL, sitElbowLFlex, armRate, frameDt);
        ss.elbowR = THREE.MathUtils.damp(ss.elbowR, sitElbowRFlex, armRate, frameDt);
        ss.lookYaw = THREE.MathUtils.damp(ss.lookYaw, sitLookYaw, sRate, frameDt);
        ss.lookPitch = THREE.MathUtils.damp(ss.lookPitch, sitLookPitch, sRate, frameDt);
      }
      sitTorsoX = ss.torsoX;
      sitTorsoY = ss.torsoY;
      sitTorsoZ = ss.torsoZ;
      sitChestX = ss.chestX;
      sitArmLSwing = ss.armLSwing;
      sitArmRSwing = ss.armRSwing;
      sitArmLAdduct = ss.armLAdduct;
      sitArmRAdduct = ss.armRAdduct;
      sitElbowLFlex = ss.elbowL;
      sitElbowRFlex = ss.elbowR;
      sitLookYaw = ss.lookYaw;
      sitLookPitch = ss.lookPitch;
    } else if (sit <= 0.1) {
      ss.init = false;
    }

    const hsArmBlend = THREE.MathUtils.clamp(handshakeBlend, 0, 1) * (1 - lie);
    const hsActive = hsArmBlend > 0.002 && !activeDrink && !activePickFile && !activePlaceFile;
    const hsLeanX = hsActive ? hsArmBlend * 0.048 : 0;
    const hsTurnY = hsActive ? -hsArmBlend * 0.045 : 0;

    const pickTorsoLean = activePickFile ? THREE.MathUtils.lerp(0.095, 0.025, pickGrasp) * pickReach : 0;
    const placeTorsoLean = activePlaceFile ? 0.23 * placeReach : 0;
    const fppStandEngageLean =
      useFppPoise && isFppSession && sit < 0.35 && lie < 0.15
        ? (speakingActive ? 0.032 : 0.014) - fppPainGuard * 0.022 + fppReliefEase * 0.010 + fppShiftLean
        : 0;
    const torsoStandX =
      (isRealScan ? 0.044 * activeBlend + 0.012 * (1 - activeBlend) : 0.038 * activeBlend) +
      0.13 * climbAmt -
      0.055 * descAmt -
      pushAmt * 0.065 +
      pickTorsoLean +
      placeTorsoLean +
      hsLeanX +
      fppStandEngageLean +
      breath * 0.65;
    const torsoStandY =
      stride * (isRocketbox ? 0.060 : 0.052) * activeBlend -
      pushAmt * 0.09 -
      standWeight * 0.05 +
      hsTurnY +
      fppTorsoFollowYaw * 0.65 +
      fppShiftTurn * (1 - activeBlend) +
      (activePickFile ? -0.05 * pickReach * (1 - pickGrasp * 0.7) : 0) +
      (activePlaceFile ? -0.1 * placeReach : 0);
    const walkTurnLean = THREE.MathUtils.clamp(turnLean, -0.09, 0.09) * activeBlend * (1 - sit) * (1 - lie);
    const torsoStandZ = -stride * 0.018 * activeBlend - standWeight * 0.042 + walkTurnLean;
    const stimTorsoLean =
      -sSpike * 0.055 +
      highDiscomfort * (-0.04 + stimSq2 * 0.035) +
      absTwitch * twTorso * 0.025;
    const stimTorsoTurn = stimSq1 * 0.065 + sSpike * stimDir * 0.05;
    const stimTorsoSide = stimSq2 * 0.042 * (1 - lie);
    const baseTorsoX = THREE.MathUtils.lerp(torsoStandX, sitTorsoX + hsLeanX * 0.85, sit) + stimTorsoLean;
    const baseTorsoY = THREE.MathUtils.lerp(torsoStandY, sitTorsoY + hsTurnY, sit) + stimTorsoTurn;
    const baseTorsoZ = THREE.MathUtils.lerp(torsoStandZ, sitTorsoZ, sit) + stimTorsoSide;
    if (isRealScan && b['Abdomen']) {
      applyCharEuler(
        b['Abdomen'],
        THREE.MathUtils.lerp(baseTorsoX, lieTorsoX + lieTorsoSquirmX, lie) * 0.52,
        THREE.MathUtils.lerp(baseTorsoY, lieTorsoY + lieTorsoSquirmY, lie) * 0.45,
        THREE.MathUtils.lerp(baseTorsoZ, lieTorsoZ, lie) * 0.45
      );
    }
    applyCharEuler(
      b['Torso'],
      THREE.MathUtils.lerp(baseTorsoX, lieTorsoX + lieTorsoSquirmX, lie) * (isRealScan ? 0.65 : 1),
      THREE.MathUtils.lerp(baseTorsoY, lieTorsoY + lieTorsoSquirmY, lie) * (isRealScan ? 0.65 : 1),
      THREE.MathUtils.lerp(baseTorsoZ, lieTorsoZ, lie) * (isRealScan ? 0.65 : 1)
    );

    const baseChestX =
      THREE.MathUtils.lerp(
        (isRealScan ? -0.022 * (1 - activeBlend * 0.5) : 0.018 * activeBlend) +
          0.05 * climbAmt -
          0.02 * descAmt -
          pushAmt * 0.04 +
          pickTorsoLean * 0.6 +
          placeTorsoLean * 0.45 +
          breath,
        sitChestX,
        sit
      ) +
      stimTorsoLean * 0.55;
    const baseChestY =
      THREE.MathUtils.lerp(
        stride * (isRocketbox ? 0.072 : 0.068) * activeBlend -
          pushAmt * 0.08 -
          standWeight * 0.03 +
          fppTorsoFollowYaw * 0.55 +
          (activePlaceFile ? -0.06 * placeReach : 0),
        sitTorsoY * 0.45 + fppTorsoFollowYaw * 0.45,
        sit
      ) +
      stimTorsoTurn * 0.45;
    const baseChestZ = THREE.MathUtils.lerp(
      -stride * 0.022 * activeBlend - standWeight * 0.025 + walkTurnLean * 0.55,
      -sitTorsoZ * 0.3,
      sit
    );
    applyCharEuler(
      b['Chest'],
      THREE.MathUtils.lerp(baseChestX, lieChestX + lieTorsoSquirmX * 0.55, lie),
      THREE.MathUtils.lerp(baseChestY, lieChestY + lieTorsoSquirmY * 0.45, lie),
      THREE.MathUtils.lerp(baseChestZ, lieChestZ, lie)
    );

    const restShrug = seatedActivity === 'rest' ? Math.sin(t * 1.1) * 0.022 * sit * (1 - lie) : 0;
    const fppBreathShrug =
      useFppPoise && isFppSession
        ? (breathWave * 0.014 + fppPainGuard * 0.016 - fppReliefEase * 0.014) * (1 - lie)
        : 0;
    const stimShrugL = highDiscomfort * 0.042 + sSpike * 0.038 + absTwitch * twUpperL * 0.042;
    const stimShrugR = highDiscomfort * 0.042 + sSpike * 0.038 + absTwitch * twUpperR * 0.042;
    const baseShoulderLY = -stride * 0.05 * activeBlend * (1 - sit);
    const baseShoulderRY =
      activeDrink
        ? THREE.MathUtils.lerp(0.16 * drinkFillReach, 0.28 + drinkSipAmt * 0.03, drinkRaise)
        : activePickFile
          ? THREE.MathUtils.lerp(0.24, 0.12, pickGrasp) * pickReach
          : activePlaceFile
            ? 0.18 * placeReach
            : (-stride * 0.05 * activeBlend - pushAmt * 0.12) * (1 - sit);
    const shoulderRestL = isRealScan ? -0.025 : -0.04;
    const shoulderRestR = isRealScan ? 0.025 : 0.04;
    applyCharEuler(
      b['ShoulderL'],
      0,
      THREE.MathUtils.lerp(baseShoulderLY, 0, lie),
      THREE.MathUtils.lerp(shoulderRestL - restShrug - fppBreathShrug - stimShrugL, lieShLZ - lieShrug, lie)
    );
    applyCharEuler(
      b['ShoulderR'],
      0,
      THREE.MathUtils.lerp(baseShoulderRY, 0, lie),
      THREE.MathUtils.lerp(
        activeDrink || activePickFile || activePlaceFile
          ? -0.04
          : shoulderRestR + restShrug + fppBreathShrug + stimShrugR,
        lieShRZ + lieShrug,
        lie
      )
    );

    // Legs transition seamlessly between gait, stance, seated pedaling, grounded chair sit (or low floor mat sit), and relaxed lying
    const bikeActive = Boolean(activeBike) && sit > 0.7 && lie < 0.05;
    const bikeRadRate = (THREE.MathUtils.clamp(bikeRpm, 25, 110) / 60) * Math.PI * 2;
    const pedal = bikeActive ? Math.sin(timeSec * bikeRadRate) * 0.34 : 0;
    const sitLegFidget =
      sit > 0.7 && !inTreatment && seatedActivity === 'idle' && lie < 0.05
        ? Math.sin(t * 0.31) * 0.028
        : 0;
    const toeTapMask =
      sit > 0.7 && !inTreatment && seatedActivity === 'idle' && lie < 0.05
        ? Math.max(0, (Math.sin(t * 0.17 + 1.1) - 0.58) / 0.42)
        : 0;
    const toeTap = Math.sin(t * 3.1) * toeTapMask * 0.08;

    // Low floor mat (seatHeight < 0.24) tucks knees softly forward instead of pushing shins into floor
    const lowMatFactor = THREE.MathUtils.clamp((0.24 - seatHeight) / 0.18, 0, 1);
    const sitThighAngle = THREE.MathUtils.lerp(
      isRealScan ? (seatHeight <= 0.44 ? -1.52 : -1.44) : -1.3,
      -1.5,
      lowMatFactor
    );
    const sitKneeAngle = THREE.MathUtils.lerp(
      isRealScan ? (seatHeight <= 0.44 ? 1.54 : 1.48) : 1.34,
      0.62,
      lowMatFactor
    );
    const sitFootAngle = THREE.MathUtils.lerp(isRealScan ? 0.05 : 0.04, 0.28, lowMatFactor);

    const swing = stride * (isRocketbox ? 0.29 : isRealScan ? 0.33 : 0.36) * activeBlend * (1 - 0.22 * descAmt);
    const stairThighLiftL = Math.max(0, cosP) * 0.34 * climbAmt + Math.max(0, sinP) * 0.14 * climbAmt;
    const stairThighLiftR = Math.max(0, -cosP) * 0.34 * climbAmt + Math.max(0, -sinP) * 0.14 * climbAmt;
    const stairKneeL =
      Math.max(0, cosP) * 0.42 * climbAmt + (0.24 + Math.max(0, -cosP) * 0.16) * descAmt;
    const stairKneeR =
      Math.max(0, -cosP) * 0.42 * climbAmt + (0.24 + Math.max(0, cosP) * 0.16) * descAmt;
    const stairFootL = -Math.max(0, cosP) * 0.16 * climbAmt + 0.14 * descAmt;
    const stairFootR = -Math.max(0, -cosP) * 0.16 * climbAmt + 0.14 * descAmt;

    // Anatomical human gait knee flexion: swing ground clearance + stance heel-strike loading yield
    const swingClearL = Math.pow(Math.max(0, cosP), isRealScan ? 1.05 : 0.92) * (isRealScan ? 0.68 : 0.72);
    const loadYieldL = Math.max(0, sinP) * Math.max(0, -cosP) * (isRealScan ? 0.22 : 0.24);
    const swingClearR = Math.pow(Math.max(0, -cosP), isRealScan ? 1.05 : 0.92) * (isRealScan ? 0.68 : 0.72);
    const loadYieldR = Math.max(0, -sinP) * Math.max(0, cosP) * (isRealScan ? 0.22 : 0.24);

    const idleKneeL = Math.max(0, -standWeight) * 0.13 + (isRealScan ? 0.05 : 0.04) * standIdleAmt;
    const idleKneeR = Math.max(0, standWeight) * 0.13 + (isRealScan ? 0.07 : 0.04) * standIdleAmt;
    const standKneeL =
      0.04 +
      idleKneeL +
      (swingClearL + loadYieldL) * activeBlend +
      stairKneeL;
    const standKneeR =
      0.04 +
      idleKneeR +
      (swingClearR + loadYieldR) * activeBlend +
      stairKneeR;

    const shinFrac = THREE.MathUtils.clamp((lie - 0.1) / 0.72, 0, 1);
    const shinBlend = shinFrac * shinFrac * (3 - 2 * shinFrac);
    const legSwingLift = Math.sin(lie * Math.PI) * (isTilted ? 0.08 : 0.16);
    const ankleLift = Math.sin(lie * Math.PI) * 0.1;

    const sitTurnoutL = isRealScan ? 0.14 : 0.05;
    const sitTurnoutR = isRealScan ? -0.12 : -0.05;
    const stimLegTwitchL = absTwitch * twThighL * 0.055 + highDiscomfort * Math.max(0, stimSq1) * 0.045;
    const stimLegTwitchR = absTwitch * twThighR * 0.055 + highDiscomfort * Math.max(0, -stimSq1) * 0.045;
    const baseULX =
      THREE.MathUtils.lerp(
        -swing - stairThighLiftL - idleKneeL * 0.45,
        sitThighAngle - pedal + (isRealScan ? -0.01 : 0),
        sit
      ) -
      stimLegTwitchL * 0.55;
    const baseULY = THREE.MathUtils.lerp(
      (isRealScan ? 0.05 : 0.025) * (1 - activeBlend * 0.35),
      sitTurnoutL + sitLegFidget * 0.35,
      sit
    );
    const baseULZ = THREE.MathUtils.lerp(0.018 + standWeight * 0.03, 0.048, sit);
    applyCharEuler(
      b['UpperLegL'],
      THREE.MathUtils.lerp(baseULX, lieULX - lieKneePull * 0.55, lie) - legSwingLift,
      THREE.MathUtils.lerp(baseULY, lieULY, lie),
      THREE.MathUtils.lerp(baseULZ, lieULZ, lie)
    );

    const baseURX =
      THREE.MathUtils.lerp(
        swing - stairThighLiftR - idleKneeR * 0.45,
        sitThighAngle + pedal + (isRealScan ? 0.01 : 0),
        sit
      ) -
      stimLegTwitchR * 0.55;
    const baseURY = THREE.MathUtils.lerp(
      (isRealScan ? -0.05 : -0.025) * (1 - activeBlend * 0.35),
      sitTurnoutR - sitLegFidget * 0.35,
      sit
    );
    const baseURZ = THREE.MathUtils.lerp(-0.018 + standWeight * 0.03, -0.048, sit);
    applyCharEuler(
      b['UpperLegR'],
      THREE.MathUtils.lerp(baseURX, lieURX - lieKneePull * 0.55, lie) - legSwingLift,
      THREE.MathUtils.lerp(baseURY, lieURY, lie),
      THREE.MathUtils.lerp(baseURZ, lieURZ, lie)
    );

    const baseLLX =
      THREE.MathUtils.lerp(
        standKneeL,
        sitKneeAngle + (isRealScan ? 0.02 : 0) + pedal * 0.65 + sitLegFidget + Math.max(0, fppShiftKnee) * 0.55,
        sit
      ) +
      stimLegTwitchL * 1.1;
    const baseLRX =
      THREE.MathUtils.lerp(
        standKneeR,
        sitKneeAngle + (isRealScan ? -0.04 : 0) - pedal * 0.65 - sitLegFidget + Math.max(0, -fppShiftKnee) * 0.55,
        sit
      ) +
      stimLegTwitchR * 1.1;
    applyCharEuler(b['LowerLegL'], THREE.MathUtils.lerp(baseLLX, lieLLX + lieShinFlex, shinBlend), 0, 0);
    applyCharEuler(b['LowerLegR'], THREE.MathUtils.lerp(baseLRX, lieLRX + lieShinFlex, shinBlend), 0, 0);

    // Ankle dorsiflexion during swing, heel-strike & terminal stance heel-peel (keeps forefoot grounded)
    const ankleSwingL = isRealScan
      ? (-Math.max(0, cosP) * 0.12 - Math.max(0, sinP) * 0.15 - Math.max(0, -sinP) * 0.14) * activeBlend
      : (-Math.max(0, cosP) * 0.14 - Math.max(0, sinP) * 0.08 + Math.max(0, -sinP) * 0.18) * activeBlend;
    const ankleSwingR = isRealScan
      ? (-Math.max(0, -cosP) * 0.12 - Math.max(0, -sinP) * 0.15 - Math.max(0, sinP) * 0.14) * activeBlend
      : (-Math.max(0, -cosP) * 0.14 - Math.max(0, -sinP) * 0.08 + Math.max(0, sinP) * 0.18) * activeBlend;
    const baseFootLX =
      THREE.MathUtils.lerp(ankleSwingL + stairFootL - idleKneeL * 0.35, sitFootAngle + toeTap, sit) +
      absTwitch * twThighL * 0.045;
    const baseFootRX =
      THREE.MathUtils.lerp(
        ankleSwingR + stairFootR - idleKneeR * 0.35,
        sitFootAngle + (isRealScan ? 0.02 : 0),
        sit
      ) +
      absTwitch * twThighR * 0.045;
    applyCharEuler(
      b['FootL'],
      THREE.MathUtils.lerp(baseFootLX, lieFootLX, shinBlend) - ankleLift,
      THREE.MathUtils.lerp(isRealScan ? THREE.MathUtils.lerp(0.04, 0.06, sit) : 0, lieFootLY, lie),
      0
    );
    applyCharEuler(
      b['FootR'],
      THREE.MathUtils.lerp(baseFootRX, lieFootRX, shinBlend) - ankleLift,
      THREE.MathUtils.lerp(isRealScan ? THREE.MathUtils.lerp(-0.04, -0.06, sit) : 0, lieFootRY, lie),
      0
    );

    // Toe-off dorsiflexion during push-off phase of walk stride
    if (isRealScan) {
      const toePushL = Math.max(0, -sinP) * 0.24 * activeBlend * (1 - sit);
      const toePushR = Math.max(0, sinP) * 0.24 * activeBlend * (1 - sit);
      applyCharEuler(b['ToeL'], -toePushL, 0, 0);
      applyCharEuler(b['ToeR'], -toePushR, 0, 0);
    }

    // Arms blend smoothly across relaxed stance, human walk swing, door push, drinking, file shelf pick/carry, seated, and lying
    // Spontaneous waiting-room standing idle stances (5 natural variations keyed by actorSeed, modulated gently over time)
    const canCustomIdlePose =
      standIdleAmt > 0.02 && !activeDrink && !activePickFile && !activePlaceFile && !hsActive && !isFppSession;
    const rawStanceKind = Math.abs(Math.floor(actorSeed)) % 5;
    const idleBiasAmt = canCustomIdlePose ? standIdleAmt : 0;
    // Periodic natural micro-shifts (~every 9-14s smoothly via sine envelope)
    const stancePulse = Math.max(0, Math.sin(t * 0.27 + seedMod * 0.6));
    const smoothStancePulse = stancePulse * stancePulse * (3 - 2 * stancePulse);

    let idleArmLSwingOff = 0;
    let idleArmRSwingOff = 0;
    let idleArmLAdductOff = 0;
    let idleArmRAdductOff = 0;
    let idleArmLDropOff = 0;
    let idleArmRDropOff = 0;
    let idleElbowLOff = 0;
    let idleElbowROff = 0;
    let idleLookPitchOff = 0;
    let idleLookYawOff = 0;

    // Natural FPP standing attentive poise (gentle asymmetrical contrapposto, comfort shifts & guarding)
    const fppStandIdle = useFppPoise && isFppSession && sit < 0.35 && lie < 0.1 ? standIdleAmt : 0;
    const fppGuardBlend = fppStandIdle * fppPainGuard;
    const fppCalmStandLSwing = fppStandIdle * (-0.06 - 0.04 * standWeight + fppShiftArmL * 0.65);
    const fppCalmStandRSwing =
      fppStandIdle * (-0.08 + fppShiftArmR * 0.75 - fppGuardBlend * (0.14 + fppPainGuardUpper * 0.16));
    const fppCalmStandLElbow = fppStandIdle * (0.24 + 0.04 * smoothStancePulse + fppShiftArmL * 0.35);
    const fppCalmStandRElbow =
      fppStandIdle * (0.36 + fppShiftElbowR * 0.7 + fppGuardBlend * (0.38 + fppPainGuardUpper * 0.32));
    const fppCalmStandRAdduct = fppStandIdle * (0.04 + fppGuardBlend * (0.12 + fppPainGuardUpper * 0.08));

    if (idleBiasAmt > 0.02) {
      if (rawStanceKind === 0) {
        // Stance 0: Hands loosely clasped / resting calmly in front of waist
        idleArmLSwingOff = -0.20 * idleBiasAmt;
        idleArmRSwingOff = -0.22 * idleBiasAmt;
        idleArmLAdductOff = -0.14 * idleBiasAmt;
        idleArmRAdductOff = 0.14 * idleBiasAmt;
        idleElbowLOff = 0.52 * idleBiasAmt;
        idleElbowROff = 0.56 * idleBiasAmt;
      } else if (rawStanceKind === 1) {
        // Stance 1: Casual contrapposto with one arm relaxed akimbo near hip
        const akimboBlend = (0.55 + 0.45 * smoothStancePulse) * idleBiasAmt;
        idleArmRSwingOff = 0.10 * akimboBlend;
        idleArmRDropOff = -0.18 * akimboBlend;
        idleArmRAdductOff = -0.06 * akimboBlend;
        idleElbowROff = 0.88 * akimboBlend;
        idleArmLSwingOff = -0.04 * idleBiasAmt;
        idleElbowLOff = 0.14 * idleBiasAmt;
      } else if (rawStanceKind === 2) {
        // Stance 2: Occasional natural glance at watch / wrist / phone while waiting
        const checkWindow = Math.max(0, (Math.sin(t * 0.34 + 0.7) - 0.35) / 0.65);
        const checkSmooth = checkWindow * checkWindow * (3 - 2 * checkWindow) * idleBiasAmt;
        idleArmRSwingOff = -0.44 * checkSmooth;
        idleArmRAdductOff = 0.24 * checkSmooth;
        idleElbowROff = 1.08 * checkSmooth;
        idleLookPitchOff = 0.14 * checkSmooth;
        idleLookYawOff = -0.12 * checkSmooth;
      } else if (rawStanceKind === 3) {
        // Stance 3: Arms loosely folded across midsection with safe torso clearance
        const foldBlend = (0.55 + 0.45 * smoothStancePulse) * idleBiasAmt;
        idleArmLSwingOff = -0.24 * foldBlend;
        idleArmRSwingOff = -0.28 * foldBlend;
        idleArmLDropOff = -0.05 * foldBlend;
        idleArmRDropOff = -0.05 * foldBlend;
        idleArmLAdductOff = -0.19 * foldBlend;
        idleArmRAdductOff = 0.19 * foldBlend;
        idleElbowLOff = 0.88 * foldBlend;
        idleElbowROff = 0.96 * foldBlend;
      } else {
        // Stance 4: Relaxed conversational weight shift & occasional gentle open-hand gesture
        const gestWindow = Math.max(0, (Math.sin(t * 0.42 + 1.4) - 0.52) / 0.48);
        const gestSmooth = gestWindow * gestWindow * (3 - 2 * gestWindow) * idleBiasAmt;
        idleArmRSwingOff = -0.28 * gestSmooth;
        idleArmRDropOff = -0.08 * gestSmooth;
        idleElbowROff = 0.58 * gestSmooth + 0.12 * idleBiasAmt;
        idleArmLSwingOff = -0.08 * idleBiasAmt;
        idleElbowLOff = 0.22 * idleBiasAmt;
      }
    }

    const standArmGest = Math.max(0, (Math.sin(t * 0.31 + 0.9) - 0.62) / 0.38) * standIdleAmt;
    const smoothStandGest = standArmGest * standArmGest * (3 - 2 * standArmGest);

    // Expressive phrased human two-hand conversational gestures in FPP (both standing & seated)
    const fppSpeakHandLift =
      useFppPoise && isFppSession && speakingActive && lie < 0.1 && !activeDrink && !hsActive
        ? 0.22 + Math.sin(timeSec * 2.9) * 0.08
        : 0;
    if (fppBeh) {
      fppBeh.curGestureAmp = THREE.MathUtils.damp(
        fppBeh.curGestureAmp,
        fppSpeakHandLift > 0 ? 1 : 0,
        5.5,
        frameDt
      );
    }
    const gestFade = fppBeh ? fppBeh.curGestureAmp : 0;
    const gestPhrase = THREE.MathUtils.clamp(
      0.42 + 0.58 * Math.sin(timeSec * 1.45 + Math.cos(timeSec * 0.62 + actorSeed) * 1.15),
      0.08,
      1
    );
    const gestWaveR = (0.56 * Math.sin(timeSec * 3.2) + 0.44 * Math.sin(timeSec * 2.0 + 0.85)) * gestPhrase;
    const gestWaveL = Math.sin(timeSec * 2.45 + 1.35) * (0.42 + 0.58 * gestPhrase);

    const armSwing = armStride * (isRocketbox ? 0.28 : isRealScan ? 0.31 : 0.33) * activeBlend * (1 + 0.20 * stairEffort);
    const carryFileArm = holdingFile && !activePickFile && !activePlaceFile && sit < 0.2 && lie < 0.05;
    const armStandL =
      armSwing -
      0.03 +
      breath * 0.55 * (1 - activeBlend) +
      standWeight * 0.025 +
      idleArmLSwingOff +
      fppCalmStandLSwing -
      gestFade * (0.10 + 0.04 * gestWaveL);
    const armStandRBase =
      -armSwing -
      0.03 -
      breath * 0.55 * (1 - activeBlend) -
      smoothStandGest * 0.10 +
      idleArmRSwingOff +
      fppCalmStandRSwing -
      gestFade * (0.28 + 0.08 * gestWaveR);

    const pickArmX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(-0.18, -1.26, pickReach),
      -0.46,
      pickGrasp
    );
    const pickArmAdduct = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.0, 0.14, pickReach),
      0.24,
      pickGrasp
    );
    const pickElbowFlex = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.24, 0.32, pickReach),
      1.16,
      pickGrasp
    );

    const placeArmX = !placeReleased
      ? THREE.MathUtils.lerp(-0.44, -0.78, placeReach)
      : THREE.MathUtils.lerp(-0.04, -0.78, placeReach);
    const placeArmAdduct = !placeReleased
      ? THREE.MathUtils.lerp(0.24, 0.15, placeReach)
      : 0.15 * placeReach;
    const placeElbowFlex = !placeReleased
      ? THREE.MathUtils.lerp(1.16, 0.36, placeReach)
      : THREE.MathUtils.lerp(0.24, 0.36, placeReach);

    const armStandR = activePickFile
      ? pickArmX
      : activePlaceFile
        ? placeArmX
        : carryFileArm
          ? -0.44 + armSwing * 0.14
          : THREE.MathUtils.lerp(armStandRBase, -1.06, pushAmt);

    // Ready/Reach drink arm angles solved from character GLB skeleton -> exact mouth alignment at drinkRaise = 1
    const drinkArmReadyX = THREE.MathUtils.lerp(-0.66, -0.92, drinkFillReach);
    const drinkArmSipX = -1.14 - drinkSipAmt * 0.04;
    let rightArmSwingX = activeDrink
      ? THREE.MathUtils.lerp(drinkArmReadyX, drinkArmSipX, drinkRaise)
      : THREE.MathUtils.lerp(armStandR, sitArmRSwing - gestFade * (0.24 + 0.06 * gestWaveR), sit);

    const drinkAdductSip = isRealScan ? 0.62 : 0.49;
    const standAdductR = idleArmRAdductOff + fppCalmStandRAdduct - gestFade * 0.06;
    const effSitAdductR =
      seatedActivity === 'idle'
        ? THREE.MathUtils.lerp(sitArmRAdduct, isRealScan ? 0.08 : 0.16, gestFade)
        : sitArmRAdduct;
    let rightArmAdductY = activeDrink
      ? THREE.MathUtils.lerp(0.14 * drinkFillReach + 0.14 * (1 - drinkFillReach), drinkAdductSip + drinkSipAmt * 0.03, drinkRaise)
      : activePickFile
        ? pickArmAdduct
        : activePlaceFile
          ? placeArmAdduct
          : carryFileArm
            ? 0.24
            : THREE.MathUtils.lerp(standAdductR, effSitAdductR, sit);

    let rightArmDropZ = (activeDrink
      ? THREE.MathUtils.lerp(1.45, 1.38, drinkRaise)
      : THREE.MathUtils.lerp(
          (isRocketbox ? 1.35 : isRealScan ? 1.385 : 1.40) + idleArmRDropOff - gestFade * 0.05,
          isRealScan ? 1.38 : 1.41,
          sit
        )) - rbArmOffset;

    const standElbowR = activePickFile
      ? pickElbowFlex
      : activePlaceFile
        ? placeElbowFlex
        : carryFileArm
          ? 1.16 + Math.sin(walkPhase) * 0.03 * activeBlend
          : THREE.MathUtils.lerp(
              (isRealScan ? 0.22 : 0.24) +
                smoothStandGest * 0.24 +
                idleElbowROff +
                fppCalmStandRElbow +
                gestFade * (0.72 + gestWaveR * 0.14) +
                (Math.max(0, armStride) * 0.28 + Math.max(0, -armStride) * 0.07) * activeBlend,
              0.46,
              pushAmt
            );
    const drinkElbowReady = THREE.MathUtils.lerp(1.38, 0.64, drinkFillReach);
    const drinkElbowSip = 2.22 + drinkSipAmt * 0.06;
    const sitElbowConversationalR = sitElbowRFlex + gestFade * (0.48 + Math.sin(timeSec * 3.8) * 0.12);
    let rightElbowFlex = activeDrink
      ? THREE.MathUtils.lerp(drinkElbowReady, drinkElbowSip, drinkRaise)
      : THREE.MathUtils.lerp(standElbowR, sitElbowConversationalR, sit);

    // Active rehab equipment standing arm patterns (parallel bars grip, wall bar overhead stretch, pulley rows, balance steady)
    if (lie < 0.05 && sit < 0.25 && !activeDrink && !hsActive && !activePickFile && !activePlaceFile) {
      if (activeParallelBars) {
        rightArmSwingX = -0.34 + Math.cos(phase) * 0.06;
        rightArmAdductY = -0.08;
        rightArmDropZ = THREE.MathUtils.lerp(rightArmDropZ, isRealScan ? 1.24 : 1.26, 0.85);
        rightElbowFlex = 0.58 + Math.sin(phase) * 0.05;
      } else if (activeWallBars) {
        const wbPhase = timeSec * 1.45;
        const reachAmt = 0.5 + 0.5 * Math.sin(wbPhase);
        rightArmSwingX = -0.95 - reachAmt * 0.42;
        rightArmAdductY = 0.06;
        rightElbowFlex = 0.34 + (1 - reachAmt) * 0.28;
      } else if (activePulley) {
        const pullWave = Math.sin(timeSec * 2.1);
        rightArmSwingX = -0.78 + pullWave * 0.28;
        rightArmAdductY = 0.10;
        rightElbowFlex = 0.62 - pullWave * 0.38;
      } else if (activeBalance) {
        const balSway = Math.sin(timeSec * 1.8) * 0.14;
        rightArmSwingX = -0.22 + balSway * 0.3;
        rightArmDropZ = (isRealScan ? 1.18 : 1.20) - rbArmOffset;
        rightElbowFlex = 0.42;
      }
    }

    // Patient right arm reaches naturally out for clinician handshake with gentle vertical pump
    if (hsActive) {
      const hsArmTargetSwing = THREE.MathUtils.lerp(-0.62, -0.68, sit) - handshakeOsc * 0.055;
      const hsArmTargetAdduct = isRealScan ? 0.17 : 0.14;
      const hsArmTargetDrop =
        THREE.MathUtils.lerp(isRocketbox ? 1.36 : 1.40, isRealScan ? 1.38 : 1.41, sit) - rbArmOffset;
      const hsElbowTarget = 0.54 + handshakeOsc * 0.12;
      rightArmSwingX = THREE.MathUtils.lerp(rightArmSwingX, hsArmTargetSwing, hsArmBlend);
      rightArmAdductY = THREE.MathUtils.lerp(rightArmAdductY, hsArmTargetAdduct, hsArmBlend);
      rightArmDropZ = THREE.MathUtils.lerp(rightArmDropZ, hsArmTargetDrop, hsArmBlend);
      rightElbowFlex = THREE.MathUtils.lerp(rightElbowFlex, hsElbowTarget, hsArmBlend);
    }

    const stimArmBraceL = highDiscomfort * 0.16 + sSpike * 0.12 + absTwitch * twUpperL * 0.08;
    const stimArmBraceR = highDiscomfort * 0.16 + sSpike * 0.12 + absTwitch * twUpperR * 0.08;
    let baseArmDropL = THREE.MathUtils.lerp(
      (isRocketbox ? -1.35 : isRealScan ? -1.385 : -1.40) - idleArmLDropOff + gestFade * 0.02,
      isRealScan ? -1.38 : -1.41,
      sit
    ) + rbArmOffset;
    let baseArmSwingL =
      THREE.MathUtils.lerp(armStandL, sitArmLSwing - gestFade * (0.09 + 0.03 * gestWaveL), sit) -
      stimArmBraceL * 0.45;
    const effSitAdductL =
      seatedActivity === 'idle' && isRealScan
        ? THREE.MathUtils.lerp(sitArmLAdduct, -0.14, gestFade * 0.6)
        : sitArmLAdduct;
    let baseArmAdductL = THREE.MathUtils.lerp(
      idleArmLAdductOff + gestFade * 0.03,
      effSitAdductL,
      sit
    );

    if (lie < 0.05 && sit < 0.25 && !activeDrink && !activePickFile && !activePlaceFile) {
      if (activeParallelBars) {
        baseArmSwingL = -0.34 - Math.cos(phase) * 0.06;
        baseArmAdductL = 0.08;
        baseArmDropL = THREE.MathUtils.lerp(baseArmDropL, isRealScan ? -1.24 : -1.26, 0.85);
      } else if (activeWallBars) {
        const reachAmtL = 0.5 - 0.5 * Math.sin(timeSec * 1.45);
        baseArmSwingL = -0.95 - reachAmtL * 0.42;
        baseArmAdductL = -0.06;
      } else if (activePulley) {
        const pullWaveL = Math.sin(timeSec * 2.1);
        baseArmSwingL = -0.78 - pullWaveL * 0.28;
        baseArmAdductL = -0.10;
      } else if (activeBalance) {
        baseArmSwingL = -0.22 - Math.sin(timeSec * 1.8) * 0.04;
        baseArmDropL = (isRealScan ? -1.18 : -1.20) + rbArmOffset;
      }
    }

    applyArmSagittal(
      b['UpperArmL'],
      THREE.MathUtils.lerp(baseArmDropL, lieArmDropL, lie),
      THREE.MathUtils.lerp(baseArmSwingL, lieArmSwingL, lie),
      THREE.MathUtils.lerp(baseArmAdductL, lieArmAdductL, lie)
    );
    applyArmSagittal(
      b['UpperArmR'],
      THREE.MathUtils.lerp(rightArmDropZ, lieArmDropR, lie),
      THREE.MathUtils.lerp(rightArmSwingX - stimArmBraceR * 0.45, lieArmSwingR, lie),
      THREE.MathUtils.lerp(rightArmAdductY, lieArmAdductR, lie)
    );

    let elbowStandL =
      (isRealScan ? 0.20 : 0.24) +
      (Math.max(0, -armStride) * 0.28 + Math.max(0, armStride) * 0.07) * activeBlend +
      Math.sin(t * 0.47) * 0.025 * standIdleAmt +
      idleElbowLOff +
      fppCalmStandLElbow +
      gestFade * (0.28 + gestWaveL * 0.07);
    if (lie < 0.05 && sit < 0.25 && !activeDrink && !activePickFile && !activePlaceFile) {
      if (activeParallelBars) elbowStandL = 0.58 - Math.sin(phase) * 0.05;
      else if (activeWallBars) elbowStandL = 0.34 + (0.5 + 0.5 * Math.sin(timeSec * 1.45)) * 0.28;
      else if (activePulley) elbowStandL = 0.62 + Math.sin(timeSec * 2.1) * 0.38;
      else if (activeBalance) elbowStandL = 0.42;
    }
    const sitElbowConversationalL = sitElbowLFlex + gestFade * (0.18 + gestWaveL * 0.06);
    const baseElbowL = THREE.MathUtils.lerp(elbowStandL, sitElbowConversationalL, sit) + stimArmBraceL;
    applyLocalElbowFlex(
      b['LowerArmL'],
      true,
      THREE.MathUtils.lerp(baseElbowL, lieElbowL + lieArmBrace, lie),
      isRealScan,
      isRocketbox
    );
    applyLocalElbowFlex(
      b['LowerArmR'],
      false,
      THREE.MathUtils.lerp(rightElbowFlex + stimArmBraceR, lieElbowR + lieArmBrace, lie),
      isRealScan,
      isRocketbox
    );

    // Right wrist & finger curl for genuine file grasp, carry, drinking, handshake, thigh resting, and conversational gestures
    let handExtX = 0;
    let handPronY = 0;
    let handLatZ = 0;
    const lieHandPronGoal =
      supineW * 1.05 + proneW * 0.25 + rightW * 0.35 - leftW * 0.35;
    if (useFppPoise && gestFade > 0.02 && !activeDrink && !hsActive) {
      // Natural open-palm supination & wrist inflection phrased with speech
      const palmOpenR = isRocketbox ? -0.30 : -0.14 + Math.max(0, gestWaveR) * 0.22;
      const sitPronRestR = -1.15 * sit;
      const sitExtRest = -0.16 * sit;
      const sitLatRest = -0.08 * sit;
      handPronY = THREE.MathUtils.lerp(sitPronRestR, palmOpenR + Math.cos(timeSec * 2.8) * 0.14, gestFade);
      handExtX = THREE.MathUtils.lerp(sitExtRest, Math.sin(timeSec * 3.1) * 0.12 - 0.05, gestFade);
      handLatZ = THREE.MathUtils.lerp(sitLatRest, Math.sin(timeSec * 2.1) * 0.06, gestFade);
    } else if (lie < 0.05 && sit < 0.2 && !activeDrink) {
      if (activePickFile) {
        handPronY = THREE.MathUtils.lerp(-0.55 * pickReach, -0.34, pickGrasp);
      } else if (activePlaceFile) {
        handExtX = !placeReleased ? 0.66 * placeReach : 0.18 * placeReach;
        handPronY = !placeReleased ? THREE.MathUtils.lerp(-0.34, -1.45, placeReach) : -0.8 * placeReach;
      } else if (carryFileArm) {
        handPronY = -0.34;
      }
    } else if (useFppPoise && (sit >= 0.2 || lie >= 0.05)) {
      // Palms resting gently & naturally ON top of thighs (or flat on bed while lying)
      handExtX = THREE.MathUtils.lerp(-0.16 * sit + fppSitMicro * 0.05, 0, lie);
      handPronY = THREE.MathUtils.lerp(-1.15 * sit + fppSitMicro * 0.10, -lieHandPronGoal, lie);
      handLatZ = THREE.MathUtils.lerp(-0.08 * sit, 0, lie);
    } else if (!useFppPoise && sit >= 0.5 && lie < 0.1 && (seatedActivity === 'typing' || seatedActivity === 'writing')) {
      const deskHandBlend = smoothstep01((sit - 0.5) / 0.4);
      if (seatedActivity === 'typing') {
        handExtX = (-0.08 + typingTapR * 0.06) * deskHandBlend;
        handPronY = -1.25 * deskHandBlend;
      } else {
        handExtX = -0.12 * deskHandBlend;
        handPronY = -1.1 * deskHandBlend;
      }
    }
    if (hsActive) {
      const hsHandExtX = (isRealScan ? 0.05 : -0.04) + handshakeOsc * 0.04;
      const hsHandPronY = isRealScan ? -0.18 : -0.12;
      const hsHandLatZ = isRealScan ? -0.05 : 0;
      handExtX = THREE.MathUtils.lerp(handExtX, hsHandExtX, hsArmBlend);
      handPronY = THREE.MathUtils.lerp(handPronY, hsHandPronY, hsArmBlend);
      handLatZ = THREE.MathUtils.lerp(handLatZ, hsHandLatZ, hsArmBlend);
    }
    applyLocalHandPose(b['HandR'], handExtX, handPronY, handLatZ, isRocketbox);
    if (!useFppPoise && sit >= 0.5 && lie < 0.1 && seatedActivity === 'typing') {
      const deskHandBlendL = smoothstep01((sit - 0.5) / 0.4);
      applyLocalHandPose(
        b['HandL'],
        (-0.08 + typingTapL * 0.06) * deskHandBlendL,
        1.25 * deskHandBlendL,
        0,
        isRocketbox
      );
    }
    if (useFppPoise) {
      const sitPronRestL = 1.15 * sit;
      const sitExtRestL = -0.16 * sit;
      const sitLatRestL = -0.08 * sit;
      const handLExtX =
        gestFade > 0.02
          ? THREE.MathUtils.lerp(sitExtRestL, Math.sin(timeSec * 2.5 + 1.0) * 0.08, gestFade * 0.7)
          : THREE.MathUtils.lerp(sitExtRestL, 0, lie);
      const handLPronY =
        gestFade > 0.02
          ? THREE.MathUtils.lerp(sitPronRestL, isRocketbox ? 0.28 : 0.18, gestFade * 0.7)
          : THREE.MathUtils.lerp(sitPronRestL, lieHandPronGoal, lie);
      const handLLatZ = THREE.MathUtils.lerp(sitLatRestL, 0, lie);
      applyLocalHandPose(b['HandL'], handLExtX, handLPronY, handLLatZ, isRocketbox);
    }

    const hsClasp = hsActive ? 0.22 + Math.sin(Math.min(1, hsArmBlend) * Math.PI * 0.5) * 0.34 : 0;
    const gripAmt =
      lie < 0.05 && sit < 0.2 && !activeDrink
        ? activePickFile
          ? pickGrasp > 0 || pickMs >= 500
            ? 1
            : 0
          : activePlaceFile
            ? 1 - placeFingerOpen
            : carryFileArm
              ? 1
              : 0
        : 0;
    const effStdGrip = Math.max(gripAmt, hsActive ? hsArmBlend * hsClasp : 0);
    if (useFppPoise) {
      const tenseCurlBoost = highDiscomfort * 0.30 + sSpike * 0.22 + fppGuardBlend * 0.14;
      const gestFingerFlex = gestFade * (0.06 * Math.sin(timeSec * 3.1));
      const relaxedCurlL =
        THREE.MathUtils.lerp(0.28, 0.30, sit) +
        Math.sin(t * 0.52) * 0.03 -
        gestFade * 0.09 +
        tenseCurlBoost;
      let rightCurl = activeDrink
        ? 0.72
        : gripAmt > 0.05
          ? THREE.MathUtils.lerp(0.28, 0.88, gripAmt)
          : THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.30, 0.32, sit), 0.16 + gestFingerFlex, gestFade) +
            tenseCurlBoost;
      if (hsActive) {
        rightCurl = THREE.MathUtils.lerp(rightCurl, hsClasp, hsArmBlend);
      }
      const fingerLife = useFppPoise && isFppSession ? 1 : 0;
      applyNaturalHandFingers(b, 'L', Math.min(0.92, relaxedCurlL), true, isRocketbox, fingerLife, t);
      applyNaturalHandFingers(b, 'R', Math.min(0.92, rightCurl), true, isRocketbox, fingerLife, t);
    } else {
      const typingFingerR =
        sit >= 0.5 && lie < 0.1 && seatedActivity === 'typing' && typingBurst > 0.1
          ? 0.28 + Math.max(0, Math.sin(timeSec * 19.5)) * 0.24 * typingBurst
          : 0;
      const typingFingerR2 =
        sit >= 0.5 && lie < 0.1 && seatedActivity === 'typing' && typingBurst > 0.1
          ? 0.24 + Math.max(0, Math.cos(timeSec * 22.1)) * 0.24 * typingBurst
          : 0;
      const f1Curl = -0.68 * Math.max(effStdGrip, typingFingerR);
      const f2Curl = -0.56 * Math.max(effStdGrip, typingFingerR2);
      applyLocalHandPose(b['Index1R'], f1Curl, 0, 0);
      applyLocalHandPose(b['Index2R'], f2Curl, 0, 0);
      applyLocalHandPose(b['Middle1R'], f2Curl, 0, 0);
      applyLocalHandPose(b['Middle2R'], f1Curl * 0.85, 0, 0);
      applyLocalHandPose(b['Ring1R'], -0.68 * effStdGrip, 0, 0);
      applyLocalHandPose(b['Ring2R'], -0.56 * effStdGrip, 0, 0);
      applyLocalHandPose(b['Pinky1R'], -0.68 * effStdGrip, 0, 0);
      applyLocalHandPose(b['Pinky2R'], -0.56 * effStdGrip, 0, 0);
      applyLocalHandPose(b['Thumb1R'], 0.14 * effStdGrip, 0.22 * effStdGrip, 0.34 * effStdGrip);
      applyLocalHandPose(b['Thumb2R'], 0.18 * effStdGrip, 0, 0.24 * effStdGrip);
      if (sit >= 0.5 && lie < 0.1 && seatedActivity === 'typing') {
        const tfL =
          typingBurst > 0.1
            ? 0.28 + Math.max(0, Math.cos(timeSec * 18.4)) * 0.24 * typingBurst
            : 0.12;
        const tfL2 =
          typingBurst > 0.1
            ? 0.24 + Math.max(0, Math.sin(timeSec * 21.0)) * 0.24 * typingBurst
            : 0.12;
        applyLocalHandPose(b['Index1L'], -0.62 * tfL, 0, 0);
        applyLocalHandPose(b['Index2L'], -0.52 * tfL2, 0, 0);
        applyLocalHandPose(b['Middle1L'], -0.62 * tfL2, 0, 0);
        applyLocalHandPose(b['Middle2L'], -0.52 * tfL, 0, 0);
      }
    }

    // Natural head stabilization during walk & calm punctuated glances while standing idle
    const rawStandGlance = Math.sin(t * 0.36);
    const easedStandGlance = Math.pow(Math.abs(rawStandGlance), 2.3) * Math.sign(rawStandGlance);
    const standYaw =
      (easedStandGlance * 0.20 + Math.sin(t * 0.15 + 0.9) * 0.07 + idleLookYawOff) *
      (1 - activeBlend * 0.78) *
      (1 - pushAmt);
    const standPitch = activePickFile
      ? THREE.MathUtils.lerp(-0.07, 0.04, pickGrasp) * pickReach
      : activePlaceFile
        ? 0.24 * placeReach
        : (Math.sin(t * 0.52) * 0.022 + Math.sin(t * 0.21) * 0.015 + idleLookPitchOff) *
            (1 - activeBlend * 0.55) -
          cos2 * 0.014 * activeBlend;

    const lookYaw = activeDrink
      ? 0
      : activePickFile
        ? Math.sin(pickReach * Math.PI) * 0.05
        : activePlaceFile
          ? -0.06 * placeReach
          : THREE.MathUtils.lerp(standYaw, sitLookYaw, sit);
    const drinkHeadPitch =
      THREE.MathUtils.lerp(0.05 * drinkFillReach, -0.09 - drinkSipAmt * 0.11, drinkRaise);
    const drinkNeckPitch =
      THREE.MathUtils.lerp(0.02 * drinkFillReach, -0.04 - drinkSipAmt * 0.04, drinkRaise);
    const lookPitch = activeDrink
      ? drinkHeadPitch
      : THREE.MathUtils.lerp(standPitch, sitLookPitch, sit);
    const headTiltZ =
      (activeDrink || activePickFile || activePlaceFile
        ? 0
        : Math.sin(t * 0.37) * 0.028 * (1 - activeBlend * 0.7) * (1 - pushAmt)) -
      walkTurnLean * 0.7;

    let finalLookYaw = lookYaw;
    let finalLookPitch = lookPitch;
    let residualEyeYaw = 0;
    let residualEyePitch = 0;
    let fppHeadRollTarget = 0;

    if (lookTargetWorld && lie < 0.35 && !activeDrink && !activePickFile && !activePlaceFile) {
      const fppActiveGazeTarget =
        useFppPoise && fppBeh && fppBeh.focusMode === 'probe_watch' && attentionTargetWorld
          ? attentionTargetWorld
          : lookTargetWorld;
      const dx = fppActiveGazeTarget.x - rig.root.position.x;
      const dz = fppActiveGazeTarget.z - rig.root.position.z;
      const distXZ = Math.hypot(dx, dz);
      let dYaw = Math.atan2(dx, dz) - facingRad;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const clampedYaw = THREE.MathUtils.clamp(dYaw, -0.58, 0.58);
      const eyeRefY =
        rig.root.position.y +
        (isRealScan
          ? sit > 0.5
            ? seatHeight > 0.45
              ? 1.22
              : 1.08
            : 1.44
          : 1.02) *
          hScale;
      const targetPitch = THREE.MathUtils.clamp(
        -Math.atan2(fppActiveGazeTarget.y - eyeRefY, Math.max(0.35, distXZ)),
        -0.30,
        0.26
      );
      const speakNod = hsActive
        ? 0.055 * hsArmBlend + handshakeOsc * 0.015
        : speakingActive
          ? Math.sin(t * 4.4) * 0.032 + Math.sin(t * 1.9) * 0.016
          : Math.sin(t * 0.7) * 0.010;

      if (useFppPoise && fppBeh) {
        // Attentive listening head nods in FPP when looking at therapist
        if (
          timeSec >= fppBeh.nextNodAt &&
          !speakingActive &&
          !hsActive &&
          fppBeh.focusMode === 'therapist'
        ) {
          fppBeh.nodStrength = 0.038 + Math.abs(Math.sin(timeSec * 4.3)) * 0.022;
          fppBeh.nodUntil = timeSec + 0.95;
          fppBeh.nextNodAt = timeSec + 5.2 + seedMod * 0.42;
        }
        let listenNodOffset = 0;
        if (timeSec < fppBeh.nodUntil && !speakingActive && !hsActive) {
          const nodU = 1 - (fppBeh.nodUntil - timeSec) / 0.95;
          listenNodOffset = Math.sin(nodU * Math.PI * 2) * Math.sin(nodU * Math.PI) * fppBeh.nodStrength;
        }

        if (timeSec >= fppBeh.nextSaccadeAt) {
          // Subtle human eye darts (alternating left/right eye/mouth contact or scanning details)
          const sacRangeY = fppBeh.focusMode === 'therapist' ? 0.042 : 0.068;
          const sacRangeP = fppBeh.focusMode === 'therapist' ? 0.028 : 0.042;
          fppBeh.sacYaw = Math.sin(timeSec * 19.3 + actorSeed) * sacRangeY;
          fppBeh.sacPitch = Math.cos(timeSec * 23.1 + actorSeed) * sacRangeP;
          fppBeh.nextSaccadeAt =
            timeSec + 0.68 + Math.abs(Math.sin(timeSec * 7.1 + actorSeed)) * 1.35;
        }

        const isTrackingExternal =
          fppBeh.focusMode === 'therapist' || fppBeh.focusMode === 'probe_watch';
        const totalYaw = isTrackingExternal
          ? clampedYaw
          : THREE.MathUtils.clamp(clampedYaw * 0.25 + fppBeh.modeYaw, -0.58, 0.58);
        const totalPitch = isTrackingExternal
          ? targetPitch + speakNod + listenNodOffset
          : THREE.MathUtils.clamp(fppBeh.modePitch + speakNod * 0.35, -0.26, 0.30);

        // Human eye-first lead & smoother neck/head follow-through (~68% head, ~32% eye lead + saccades)
        const headFollowSpeed = isTrackingExternal ? 5.2 : 3.6;
        fppBeh.curHeadYaw = THREE.MathUtils.damp(fppBeh.curHeadYaw, totalYaw * 0.72, headFollowSpeed, frameDt);
        fppBeh.curHeadPitch = THREE.MathUtils.damp(fppBeh.curHeadPitch, totalPitch * 0.78, headFollowSpeed, frameDt);
        fppBeh.curHeadRoll = THREE.MathUtils.damp(fppBeh.curHeadRoll, fppBeh.modeRoll, 3.8, frameDt);
        finalLookYaw = fppBeh.curHeadYaw - fppTorsoFollowYaw * 0.55;
        finalLookPitch = fppBeh.curHeadPitch;
        fppHeadRollTarget = fppBeh.curHeadRoll;

        const wantEyeYaw = THREE.MathUtils.clamp(
          totalYaw - finalLookYaw + fppBeh.sacYaw,
          -0.24,
          0.24
        );
        const wantEyePitch = THREE.MathUtils.clamp(
          totalPitch - finalLookPitch + fppBeh.sacPitch,
          -0.15,
          0.15
        );
        fppBeh.curEyeYaw = THREE.MathUtils.damp(fppBeh.curEyeYaw, wantEyeYaw, 26, frameDt);
        fppBeh.curEyePitch = THREE.MathUtils.damp(fppBeh.curEyePitch, wantEyePitch, 26, frameDt);
        residualEyeYaw = fppBeh.curEyeYaw;
        residualEyePitch = fppBeh.curEyePitch;
      } else {
        finalLookYaw = clampedYaw;
        finalLookPitch = targetPitch + speakNod;
      }
    } else if (useFppPoise && fppBeh) {
      // Outside FPP or transitional lie: smoothly settle cached head offsets
      fppBeh.curHeadYaw = THREE.MathUtils.damp(fppBeh.curHeadYaw, lookYaw, 6, frameDt);
      fppBeh.curHeadPitch = THREE.MathUtils.damp(fppBeh.curHeadPitch, lookPitch, 6, frameDt);
      fppBeh.curHeadRoll = THREE.MathUtils.damp(fppBeh.curHeadRoll, 0, 5, frameDt);
      residualEyeYaw = Math.sin(t * 0.42) * 0.04;
      residualEyePitch = Math.sin(t * 0.31) * 0.02;
    }

    const stimHeadAvertYaw = stimDir * (highDiscomfort * 0.17 + sSpike * 0.14 + stimSq2 * 0.06);
    const stimHeadAvertPitch = highDiscomfort * 0.09 + sSpike * 0.07;
    const stimHeadAvertRoll = -stimDir * (highDiscomfort * 0.06 + sSpike * 0.045);

    const baseNeckX = activeDrink
      ? drinkNeckPitch
      : THREE.MathUtils.lerp(
          0.012 * activeBlend + (activePlaceFile ? 0.1 * placeReach : 0) + finalLookPitch * 0.24,
          -0.025 + finalLookPitch * 0.28,
          sit
        ) +
        stimHeadAvertPitch * 0.35 +
        absTwitch * twNeck * 0.025;
    const baseHeadX =
      THREE.MathUtils.lerp(finalLookPitch * 0.78, -0.02 + finalLookPitch * 0.78, sit) + stimHeadAvertPitch;
    const expressiveTilt =
      headTiltZ +
      fppHeadRollTarget +
      (useFppPoise && isFppSession && lie < 0.2
        ? speakingActive ? Math.sin(t * 1.8) * 0.024 : Math.sin(t * 0.48) * 0.016
        : 0) +
      stimHeadAvertRoll;
    const uprightLookYaw = finalLookYaw + stimHeadAvertYaw;
    applyCharEuler(
      b['Neck'],
      THREE.MathUtils.lerp(baseNeckX, lieNeckX + lieHeadAvertPitch * 0.35, lie),
      THREE.MathUtils.lerp(uprightLookYaw * 0.42, lieNeckY + lieHeadAvertYaw * 0.42, lie),
      THREE.MathUtils.lerp(expressiveTilt * 0.35, lieNeckZ + lieHeadAvertRoll * 0.35, lie)
    );
    applyCharEuler(
      b['Head'],
      THREE.MathUtils.lerp(baseHeadX, effLieHeadPitch + lieHeadAvertPitch, lie),
      THREE.MathUtils.lerp(uprightLookYaw, effLieHeadYaw + lieHeadAvertYaw * 0.65, lie),
      THREE.MathUtils.lerp(expressiveTilt, effLieHeadRoll + lieHeadAvertRoll, lie)
    );
    if (isRealScan) {
      applyCharEuler(b['EyeL'], residualEyePitch, residualEyeYaw - stimHeadAvertYaw * 0.22, 0);
      applyCharEuler(b['EyeR'], residualEyePitch, residualEyeYaw - stimHeadAvertYaw * 0.22, 0);
    }
    if (rig.eyePivots) {
      const eyePitch = THREE.MathUtils.clamp(residualEyePitch, -0.11, 0.11);
      const eyeYaw = THREE.MathUtils.clamp(residualEyeYaw - stimHeadAvertYaw * 0.22, -0.17, 0.17);
      rig.eyePivots[0].rotation.set(eyePitch, eyeYaw, 0);
      rig.eyePivots[1].rotation.set(eyePitch, eyeYaw, 0);
    }
    return;
  }
}

export function disposeHumanoid3D(rig: HumanoidRig) {
  rig.root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (!m.userData.sharedGlbGeom) {
        m.geometry?.dispose();
      }
      if (!m.userData.sharedGlbMat) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    }
  });
}
