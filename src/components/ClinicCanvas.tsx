import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useViewportProfile } from '../hooks/useViewportProfile';
import {
  CATALOG_ITEMS,
  FPP_EXCLUDED_BED_SPRITES,
  getFppDeviceCapability,
  getPostureRulesForStation,
  normalizePlayerProfile,
  PLAYER_DEFAULT_SKIN,
  resolvePlayerOutfitMeta,
} from '../data/catalog';
import {
  buildObstacleBoxes,
  clampToSolarZone,
  CLINIC_FLOOR_ELEV,
  findGridPath,
  findNearestWalkableTile,
  getCabinetApproachPoints,
  getReceptionDeskPose,
  getSurfaceElevation,
  getTreatmentBedPose,
  getValidWallRotationsForTile,
  hasContinuousLineOfSight,
  isInSolarZone,
  isTileInOutdoorGarden,
  isTileWalkable,
  isValidWallMount,
  isWorldWalkable,
  ObstacleBox,
  overlapsActiveWorldTree,
  resolveTileStep,
  resolveWorldStep,
  snapToNearestValidWallSlot,
} from '../engine/isometricMath';
import { glbRegistry, startPreloadGlbs } from '../engine3d/glbRegistry';
import {
  animateHumanoid3D,
  createHumanoid3D,
  disposeHumanoid3D,
  hashActorId,
  HumanoidRig,
  isGrab3dReadyForAppearance,
  setHumanoidMobileMode,
} from '../engine3d/humanoid3d';
import {
  BalanceStationRigMeta,
  BikeStationRigMeta,
  buildClinicWorld3D,
  ClinicDoorHandle,
  ClinicWorldHandle,
  createCatalogMesh3D,
  disposeObject3D,
  DoorActorInput,
  FountainRigMeta,
  MagnetoRigMeta,
  ParallelBarsRigMeta,
  PulleyRigMeta,
  ReceptionDeskRigMeta,
  SmartLightMeta,
  TiltTableRigMeta,
  TractionTableRigMeta,
  TreadmillStationRigMeta,
  updateDoors3D,
  updateFoliageWindTime,
  WallBarsRigMeta,
  WaterCoolerRigMeta,
  WORLD_TREES,
  WorldTreeDef,
} from '../engine3d/models3d';
import {
  createFppEquipment3D,
  FppEquipHandle,
  FppProbeWorldTarget,
  getDefaultDeviceParams,
  getDefaultProbeAnchors,
  getFppEquipCarrySpec,
  hasDeviceInteractiveScreen,
  hasDeviceProbes,
  isContinuousHandheldDevice,
} from '../engine3d/fppEquipment3d';
import type {
  PatientTransportRequest,
  PatientTransportStatus,
} from '../engine3d/sudaneseExterior3d';
import {
  createFppClinicianHands3D,
  createFppRoomBackdrop3D,
  FppHandGripTarget,
  FppHandInteractionContext,
} from '../engine3d/fppViewRig';
import { createTextureBundle, TextureBundle } from '../engine3d/textures3d';
import {
  ActiveDeviceAudioInput,
  PatientReactionKind,
  soundFx,
} from '../services/soundEffects';
import {
  CatalogItem,
  ClinicRoom,
  DeviceConsoleParams,
  FloatingFeedback,
  FppActiveDeviceState,
  FppBedSide,
  FppDeviceCommandApi,
  FppHeldDeviceInfo,
  FppNearbyDeviceInfo,
  FppPatientPosture,
  FppProbeAnchor,
  FppTargetRegion,
  Language,
  LightingMode,
  PatientAttachedDevice,
  PatientEntity,
  PlacedItem,
  PlayerCharacterConfig,
  SpriteKind,
  StaffMember,
} from '../types/clinic';

function computeFppTargetZoneInBay(
  region: FppTargetRegion,
  side: FppBedSide,
  curPosture: FppPatientPosture,
  headSign: number,
  bedHeight: number
): { ax: number; ay: number; az: number } {
  if (curPosture === 'standing') {
    if (region === 'cervical') return { ax: 0, ay: 1.34, az: 0.18 };
    if (region === 'shoulder') return { ax: side === 'front' ? -0.18 : 0.18, ay: 1.20, az: 0.18 };
    if (region === 'lumbar') return { ax: 0, ay: 0.94, az: 0.16 };
    return { ax: 0, ay: 0.48, az: 0.22 };
  }
  if (curPosture === 'sitting') {
    if (region === 'cervical') return { ax: 0, ay: bedHeight + 0.72, az: -0.02 };
    if (region === 'shoulder') return { ax: -0.18, ay: bedHeight + 0.58, az: 0.02 };
    if (region === 'lumbar') return { ax: 0, ay: bedHeight + 0.30, az: -0.08 };
    return { ax: 0, ay: bedHeight - 0.04, az: 0.28 };
  }
  const rx =
    region === 'cervical'
      ? headSign * 0.44
      : region === 'shoulder'
        ? headSign * 0.30
        : region === 'lumbar'
          ? -headSign * 0.02
          : -headSign * 0.36;
  return { ax: rx, ay: bedHeight + 0.18, az: -0.24 };
}

export interface PlacementDraft {
  catalogItem: CatalogItem;
  movingInstanceId?: string;
  rotation: 0 | 1 | 2 | 3;
  hoverX: number;
  hoverY: number;
}

interface ClinicCanvasProps {
  rooms: ClinicRoom[];
  placedItems: PlacedItem[];
  patients: PatientEntity[];
  staff: StaffMember[];
  playerProfile?: PlayerCharacterConfig;
  showPlayerCharacter?: boolean;
  monumentTitle?: string;
  graphicsQuality?: 'eco' | 'balanced' | 'high';
  floatingFeedbacks: FloatingFeedback[];
  placementDraft: PlacementDraft | null;
  editMode: boolean;
  language: Language;
  orbitStep?: number;
  lightingMode?: LightingMode;
  removedTreeIds?: string[];
  selectedTreeId?: string | null;
  firstPersonPatientId?: string | null;
  fppPosture?: FppPatientPosture;
  fppRecenterNonce?: number;
  recenterNonce?: number;
  fppMoveInputRef?: React.MutableRefObject<{ x: number; y: number }>;
  fppActiveDevice?: FppActiveDeviceState | null;
  fppCommandRef?: React.MutableRefObject<FppDeviceCommandApi | null>;
  speakingPatientId?: string | null;
  selectedBedPatientId?: string | null;
  selectedTreatmentWaitPatientId?: string | null;
  pendingStationIdForPick?: string | null;
  onTapPatient: (patient: PatientEntity) => void;
  onTapLockedRoom: (room: ClinicRoom) => void;
  onTapPlacedItem: (item: PlacedItem) => void;
  onStartDragPlacedItem?: (item: PlacedItem) => void;
  onSwitchEditingItem?: (nextItem: PlacedItem, commitCurrent?: boolean) => void;
  onTapReceptionDesk?: () => void;
  onInspectItem?: (item: PlacedItem) => void;
  onTapWorldTree?: (tree: WorldTreeDef) => void;
  onFppNearbyDeviceChange?: (info: FppNearbyDeviceInfo | null) => void;
  onFppHeldDeviceChange?: (info: FppHeldDeviceInfo | null) => void;
  onFppActiveBedDeviceChange?: (info: FppActiveDeviceState | null) => void;
  onFppHandshakeReadyChange?: (ready: boolean) => void;
  onFppHoverBodyZoneChange?: (zone: { ar: string; en: string } | null) => void;
  onFppRequirePosture?: (posture: FppPatientPosture) => void;
  onFppTapDevice?: (info: FppNearbyDeviceInfo) => void;
  onSyncPatientDevices?: (patientId: string, devices: PatientAttachedDevice[]) => void;
  onUpdatePlacementHover: (gx: number, gy: number, rotation?: 0 | 1 | 2 | 3) => void;
  onConfirmPlacement: (gx: number, gy: number, rotation?: 0 | 1 | 2 | 3) => void;
  onCancelPlacement: () => void;
  onRotatePlacement: () => void;
  onSellMovingDraft?: (instanceId: string) => void;
  onReceptionCheckinDone?: (patientId: string) => void;
  onOrbitStepDelta?: (delta: number) => void;
  shortcutsBlocked?: boolean;
  hideInternalLoader?: boolean;
  transportApiRef?: React.MutableRefObject<PatientTransportApi | null>;
  onSceneReady?: () => void;
}

export interface PatientTransportApi {
  dispatch: (req: PatientTransportRequest) => void;
  getState: (id: string) => PatientTransportStatus | null;
  notifyTransferred: (id: string) => void;
}

function probeSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function angleDiffAbs(a: number, b: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

function shortestAngleDelta(a: number, b: number): number {
  let diff = (((b - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  return diff;
}

function computeDoorPushTarget(
  x: number,
  z: number,
  vx: number,
  vz: number,
  isMoving: boolean,
  doors: ClinicDoorHandle[],
  unlockedRooms: Set<string>
): number {
  if (!isMoving) return 0;
  const speed = Math.hypot(vx, vz);
  if (speed < 0.08) return 0;

  let best = 0;
  for (let i = 0; i < doors.length; i++) {
    const door = doors[i];
    if (!door.manualPush) continue;
    if (door.requiredRoomId && !unlockedRooms.has(door.requiredRoomId)) continue;

    const dx = x - door.centerX;
    const dz = z - door.centerZ;
    const perpDist = door.kind === 'swing_z' ? Math.abs(dx) : Math.abs(dz);
    const alongDist = door.kind === 'swing_z' ? Math.abs(dz) : Math.abs(dx);
    if (alongDist > 0.6 || perpDist > 0.82) continue;

    const approachDot =
      door.kind === 'swing_z'
        ? -Math.sign(dx || 1) * (vx / speed)
        : -Math.sign(dz || 1) * (vz / speed);
    if (approachDot > 0.18 && perpDist >= 0.1) {
      const reach = 1 - Math.abs(perpDist - 0.44) / 0.42;
      if (reach > best) best = reach;
    }
  }
  return THREE.MathUtils.clamp(best, 0, 1);
}

const MIN_ZOOM = 0.74;
const MAX_ZOOM = 2.65;
const DEFAULT_ZOOM = 1.0;
const CLINIC_CENTER_X = 13.2;
const CLINIC_CENTER_Z = 12.8;
const CAM_PITCH = 0.6;
const CAM_FOV_DEG = 30;
const CAM_FOV_RAD = (CAM_FOV_DEG * Math.PI) / 180;
const HALF_FOV_TAN = Math.tan(CAM_FOV_RAD * 0.5);
const getCamBaseDist = (aspect: number): number =>
  aspect < 0.8 ? 40 : aspect > 1.55 ? 28.5 : 30;

const getGroundEdges = (zoom: number, aspect: number) => {
  const safeZoom = Math.max(MIN_ZOOM, zoom);
  const safeAspect = Math.max(0.3, aspect);
  const dist = getCamBaseDist(safeAspect) / safeZoom;
  const camY = Math.sin(CAM_PITCH) * dist;
  const camBack = Math.cos(CAM_PITCH) * dist;
  const topAngle = Math.max(0.08, CAM_PITCH - CAM_FOV_RAD * 0.5);
  const botAngle = Math.min(Math.PI * 0.48, CAM_PITCH + CAM_FOV_RAD * 0.5);
  const edgeTop = camY / Math.tan(topAngle) - camBack;
  const edgeBot = camBack - camY / Math.tan(botAngle);
  const halfW = HALF_FOV_TAN * safeAspect * dist;
  return { edgeTop, edgeBot, halfW };
};

// Camera-space (u, v) boundary keeping existing W/N/E limits identical while expanding ONLY
// the Southeast corner (`الناحية الجنوبية الشرقية`) so the SE intersection shows cleanly.
const clampPanToView = (
  x: number,
  z: number,
  zoom: number,
  yaw: number,
  aspect: number
): { x: number; z: number } => {
  const refE = getGroundEdges(0.82, aspect);
  const minE = getGroundEdges(MIN_ZOOM, aspect);
  const curE = getGroundEdges(zoom, aspect);

  const boundLeftU = Math.max(refE.halfW, 21.5);
  const boundRightU = Math.max(refE.halfW, 21.5) + 4.4;
  const boundTop = Math.max(refE.edgeTop, 25.5);
  const boundBot = Math.max(minE.edgeBot, 27.2);

  const minU = -Math.max(0, boundLeftU - curE.halfW);
  const maxU = Math.max(0, boundRightU - curE.halfW);
  const maxV = Math.max(0, boundTop - curE.edgeTop);
  const minV = -Math.max(0, boundBot - curE.edgeBot);

  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);

  const dx = x - CLINIC_CENTER_X;
  const dz = z - CLINIC_CENTER_Z;
  const u = dx * rightX + dz * rightZ;
  const v = dx * fwdX + dz * fwdZ;

  const cu = u < minU ? minU : u > maxU ? maxU : u;
  const cv = v < minV ? minV : v > maxV ? maxV : v;

  return {
    x: CLINIC_CENTER_X + rightX * cu + fwdX * cv,
    z: CLINIC_CENTER_Z + rightZ * cu + fwdZ * cv,
  };
};
const getLiveAspect = (el: HTMLElement | null): number =>
  el && el.clientHeight > 0 ? el.clientWidth / el.clientHeight : Math.max(0.4, window.innerWidth / Math.max(1, window.innerHeight));
const snapFine = (v: number): number => Math.round(v * 20) / 20;

export const ClinicCanvas: React.FC<ClinicCanvasProps> = React.memo(({
  rooms,
  placedItems,
  patients,
  staff,
  playerProfile,
  showPlayerCharacter = true,
  monumentTitle,
  graphicsQuality = 'balanced',
  floatingFeedbacks,
  placementDraft,
  editMode,
  language,
  orbitStep = 0,
  lightingMode = 'day',
  removedTreeIds = [],
  selectedTreeId = null,
  firstPersonPatientId = null,
  fppPosture,
  fppRecenterNonce = 0,
  recenterNonce = 0,
  fppMoveInputRef,
  fppActiveDevice = null,
  fppCommandRef,
  speakingPatientId = null,
  selectedBedPatientId = null,
  selectedTreatmentWaitPatientId = null,
  pendingStationIdForPick = null,
  onTapPatient,
  onTapLockedRoom,
  onTapPlacedItem,
  onStartDragPlacedItem,
  onSwitchEditingItem,
  onTapReceptionDesk,
  onInspectItem,
  onTapWorldTree,
  onFppNearbyDeviceChange,
  onFppHeldDeviceChange,
  onFppActiveBedDeviceChange,
  onFppHandshakeReadyChange,
  onFppHoverBodyZoneChange,
  onFppRequirePosture,
  onFppTapDevice,
  onSyncPatientDevices,
  onUpdatePlacementHover,
  onConfirmPlacement,
  onCancelPlacement,
  onRotatePlacement,
  onSellMovingDraft,
  onReceptionCheckinDone,
  onOrbitStepDelta,
  shortcutsBlocked = false,
  hideInternalLoader = false,
  transportApiRef,
  onSceneReady,
}) => {
  const viewport = useViewportProfile();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pointerSurfaceRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [glbsReady, setGlbsReady] = useState<boolean>(() => glbRegistry.coreReady);
  const [fppPointerLocked, setFppPointerLocked] = useState(false);
  const hoveredEditItemIdRef = useRef<string | null>(null);
  const draggingDraftActiveRef = useRef(false);
  const liveDragDraftRef = useRef<PlacementDraft | null>(null);
  const fppKeysRef = useRef({ w: false, a: false, s: false, d: false, shift: false });
  const isoKeysRef = useRef({
    w: false,
    a: false,
    s: false,
    d: false,
    plus: false,
    minus: false,
    shift: false,
  });
  const fppLastPointerRef = useRef({ x: 0, y: 0 });
  const fppCamRef = useRef({
    activeId: null as string | null,
    blend: 0,
    entryBlend: 1,
    patientX: 4.5,
    patientZ: 16.5,
    patientFacing: 0,
    patientEdgeSign: 1 as 1 | -1,
    patientStationSprite: 'treatment_bed' as SpriteKind,
    anchorX: 4.5,
    anchorZ: 17.5,
    roomMinX: 2.35,
    roomMaxX: 21.65,
    roomMinZ: 2.35,
    roomMaxZ: 21.65,
    posX: 4.5,
    posY: 1.38,
    posZ: 17.5,
    baseY: 1.38,
    baseYaw: 0,
    yawOffset: 0,
    targetYawOffset: 0,
    yaw: 0,
    pitch: -0.09,
    targetPitch: -0.09,
    walkBob: 0,
    velFwd: 0,
    velRight: 0,
    moveSpeedNorm: 0,
    prevYaw: 0,
    prevPitch: -0.09,
    yawVel: 0,
    pitchVel: 0,
    consoleTapPulse: 0,
    handshakeTimer: 0,
    handshakeBlend: 0,
    handshakeOsc: 0,
    handshakeSmile: 0,
    probeLeanBlend: 0,
    probeLeanX: 0,
    probeLeanY: 0.9,
    probeLeanZ: 0,
    focusBlend: 0,
    focusKey: '',
    focusOrbitYaw: 0,
    focusTargetOrbitYaw: 0,
    focusOrbitPitch: 0,
    focusTargetOrbitPitch: 0,
    focusPosX: 4.5,
    focusPosY: 1.5,
    focusPosZ: 17.5,
    focusTargetX: 4.5,
    focusTargetY: 0.65,
    focusTargetZ: 16.5,
  });

  const catalogMap = useMemo(() => {
    const map = new Map<string, CatalogItem>();
    CATALOG_ITEMS.forEach((c) => map.set(c.id, c));
    return map;
  }, []);

  const isPlacementValid = (gx: number, gy: number, draft: PlacementDraft): boolean => {
    if (draft.catalogItem.isWallDecor) {
      if (!isValidWallMount(gx, gy, draft.rotation, rooms)) return false;

      // Wall items only conflict with other wall items overlapping along the same wall face
      for (const existing of placedItems) {
        if (existing.instanceId === draft.movingInstanceId) continue;
        const cat = catalogMap.get(existing.catalogId);
        if (!cat?.isWallDecor) continue;
        if (
          existing.rotation === draft.rotation &&
          Math.abs(existing.gridX - gx) < 0.94 &&
          Math.abs(existing.gridY - gy) < 0.94
        ) {
          return false;
        }
      }
      return true;
    }

    const effW = draft.rotation % 2 === 0 ? draft.catalogItem.width : draft.catalogItem.depth;
    const effD = draft.rotation % 2 === 0 ? draft.catalogItem.depth : draft.catalogItem.width;
    const overlapTol = 0.03;

    if (draft.catalogItem.isSolarPanel || draft.catalogItem.id === 'solar_panel') {
      if (!isInSolarZone(gx, gy, effW, effD)) return false;
      for (const existing of placedItems) {
        if (existing.instanceId === draft.movingInstanceId) continue;
        const cat = catalogMap.get(existing.catalogId);
        if (!cat || cat.isWallDecor) continue;
        const ew = existing.rotation % 2 === 0 ? cat.width : cat.depth;
        const ed = existing.rotation % 2 === 0 ? cat.depth : cat.width;
        if (
          gx + overlapTol < existing.gridX + ew &&
          gx + effW - overlapTol > existing.gridX &&
          gy + overlapTol < existing.gridY + ed &&
          gy + effD - overlapTol > existing.gridY
        ) {
          return false;
        }
      }
      return true;
    }

    const isStreetOrGardenLamp =
      draft.catalogItem.sprite === 'street_lamp_post' ||
      draft.catalogItem.sprite === 'garden_lamp' ||
      draft.catalogItem.sprite === 'garden_spot_lamp';

    const eps = 0.015;
    const overlapsClinicInterior =
      gx + effW > 2.02 && gx < 21.98 && gy + effD > 2.02 && gy < 21.98;

    if (overlapsClinicInterior) {
      if (draft.catalogItem.indoorAllowed === false) return false;
      // Must sit cleanly inside one unlocked room so partition walls and locked rooms remain respected
      const fitsUnlockedRoom = rooms.some(
        (r) =>
          r.unlocked &&
          gx >= r.minX - eps &&
          gx + effW <= r.maxX + 1 + eps &&
          gy >= r.minY - eps &&
          gy + effD <= r.maxY + 1 + eps
      );
      if (!fitsUnlockedRoom) return false;
    } else {
      if (draft.catalogItem.outdoorAllowed === false) return false;
      const minSx = gx + 0.04;
      const maxSx = gx + effW - 0.04;
      const minSy = gy + 0.04;
      const maxSy = gy + effD - 0.04;
      const xSteps = Math.max(1, Math.ceil((maxSx - minSx) / 0.45));
      const ySteps = Math.max(1, Math.ceil((maxSy - minSy) / 0.45));
      for (let ix = 0; ix <= xSteps; ix++) {
        const sx = minSx + ((maxSx - minSx) * ix) / xSteps;
        for (let iy = 0; iy <= ySteps; iy++) {
          const sy = minSy + ((maxSy - minSy) * iy) / ySteps;
          if (!isTileInOutdoorGarden(Math.floor(sx), Math.floor(sy), isStreetOrGardenLamp)) {
            return false;
          }
        }
      }
    }

    const isFloorMat = (id: string) => id === 'floor_rug' || id === 'stone_pathway';
    const draftIsMat = isFloorMat(draft.catalogItem.id);

    for (const existing of placedItems) {
      if (existing.instanceId === draft.movingInstanceId) continue;
      const cat = catalogMap.get(existing.catalogId);
      if (!cat || cat.isWallDecor) continue;
      // Flat floor mats (rugs / stone pathways) sit cleanly underneath solid furniture & equipment
      if (draftIsMat !== isFloorMat(existing.catalogId)) continue;
      const ew = existing.rotation % 2 === 0 ? cat.width : cat.depth;
      const ed = existing.rotation % 2 === 0 ? cat.depth : cat.width;
      if (
        gx + overlapTol < existing.gridX + ew &&
        gx + effW - overlapTol > existing.gridX &&
        gy + overlapTol < existing.gridY + ed &&
        gy + effD - overlapTol > existing.gridY
      ) {
        return false;
      }
    }

    if (overlapsActiveWorldTree(gx, gy, effW, effD, removedTreeIds)) {
      return false;
    }

    return true;
  };

  const latestRef = useRef({
    rooms,
    placedItems,
    patients,
    staff,
    playerProfile,
    showPlayerCharacter,
    monumentTitle,
    graphicsQuality,
    floatingFeedbacks,
    placementDraft,
    editMode,
    language,
    lightingMode,
    removedTreeIds,
    selectedTreeId,
    firstPersonPatientId,
    fppPosture,
    fppMoveInputRef,
    fppActiveDevice,
    speakingPatientId,
    selectedBedPatientId,
    selectedTreatmentWaitPatientId,
    pendingStationIdForPick,
    catalogMap,
    isPlacementValid,
    onTapPatient,
    onTapLockedRoom,
    onTapPlacedItem,
    onTapReceptionDesk,
    onTapWorldTree,
    onFppNearbyDeviceChange,
    onFppHeldDeviceChange,
    onFppActiveBedDeviceChange,
    onFppHandshakeReadyChange,
    onFppHoverBodyZoneChange,
    onFppRequirePosture,
    onFppTapDevice,
    onSyncPatientDevices,
    onUpdatePlacementHover,
    onConfirmPlacement,
    onReceptionCheckinDone,
    onSceneReady,
  });
  latestRef.current = {
    rooms,
    placedItems,
    patients,
    staff,
    playerProfile,
    showPlayerCharacter,
    monumentTitle,
    graphicsQuality,
    floatingFeedbacks,
    placementDraft,
    editMode,
    language,
    lightingMode,
    removedTreeIds,
    selectedTreeId,
    firstPersonPatientId,
    fppPosture,
    fppMoveInputRef,
    fppActiveDevice,
    speakingPatientId,
    selectedBedPatientId,
    selectedTreatmentWaitPatientId,
    pendingStationIdForPick,
    catalogMap,
    isPlacementValid,
    onTapPatient,
    onTapLockedRoom,
    onTapPlacedItem,
    onTapReceptionDesk,
    onTapWorldTree,
    onFppNearbyDeviceChange,
    onFppHeldDeviceChange,
    onFppActiveBedDeviceChange,
    onFppHandshakeReadyChange,
    onFppHoverBodyZoneChange,
    onFppRequirePosture,
    onFppTapDevice,
    onSyncPatientDevices,
    onUpdatePlacementHover,
    onConfirmPlacement,
    onReceptionCheckinDone,
    onSceneReady,
  };

  const camStateRef = useRef({
    targetX: 13.2,
    targetZ: 12.8,
    curX: 13.2,
    curZ: 12.8,
    panVelX: 0,
    panVelZ: 0,
    targetZoom: DEFAULT_ZOOM,
    curZoom: DEFAULT_ZOOM,
    targetYaw: Math.PI / 4, // 45deg architectural angle
    curYaw: Math.PI / 4,
  });

  const fppProbeDragRef = useRef<{
    active: boolean;
    instanceId: string;
    probeId: string;
    startX: number;
    startY: number;
    moved: boolean;
  }>({
    active: false,
    instanceId: '',
    probeId: '',
    startX: 0,
    startY: 0,
    moved: false,
  });

  const fppProbeActionRef = useRef<{
    active: boolean;
    instanceId: string;
    probeId: string;
    sprite: SpriteKind;
    elapsed: number;
    duration: number;
    bayX: number;
    bayY: number;
    bayZ: number;
    nx: number;
    ny: number;
    nz: number;
    boneName?: string;
    blx?: number;
    bly?: number;
    blz?: number;
    bnx?: number;
    bny?: number;
    bnz?: number;
    committed: boolean;
    setupTimer: number;
    setupDuration: number;
    setupBayX: number;
    setupBayY: number;
    setupBayZ: number;
  }>({
    active: false,
    instanceId: '',
    probeId: '',
    sprite: 'tens_unit',
    elapsed: 0,
    duration: 0.44,
    bayX: 0,
    bayY: 0.9,
    bayZ: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    committed: false,
    setupTimer: 0,
    setupDuration: 0.44,
    setupBayX: 0,
    setupBayY: 0.6,
    setupBayZ: 0.4,
  });

  const sceneHooksRef = useRef<{
    rebuildWorld: (rooms: ClinicRoom[], removedTreeIds?: string[]) => void;
    syncItems: (items: PlacedItem[], movingId?: string) => void;
    syncDraft: (draft: PlacementDraft | null) => void;
    screenToGrid: (clientX: number, clientY: number) => { gx: number; gy: number; rawX: number; rawZ: number };
    screenToWallSlot: (
      clientX: number,
      clientY: number,
      preferredRot: 0 | 1 | 2 | 3
    ) => { gx: number; gy: number; rotation: 0 | 1 | 2 | 3 } | null;
    hitTestPatient: (clientX: number, clientY: number) => PatientEntity | null;
    hitTestDeployedPatient: (clientX: number, clientY: number) => { patient: PatientEntity; item: PlacedItem | null } | null;
    hitTestPlacedItem: (clientX: number, clientY: number) => PlacedItem | null;
    hitTestPlacedItemDetail: (clientX: number, clientY: number) => { item: PlacedItem; distSq: number } | null;
    hitTestWorldTreeDetail: (clientX: number, clientY: number) => { tree: WorldTreeDef; distSq: number } | null;
    hitTestLockedRoomDetail: (clientX: number, clientY: number) => { room: ClinicRoom; distSq: number } | null;
    hitTestFppDevice: (clientX: number, clientY: number) => FppNearbyDeviceInfo | null;
    handleFppTap: (clientX: number, clientY: number) => void;
    startFppProbeDrag: (clientX: number, clientY: number) => boolean;
    moveFppProbeDrag: (clientX: number, clientY: number) => void;
    endFppProbeDrag: (clientX: number, clientY: number, wasMoved: boolean) => void;
    hoverFppProbePlacement: (clientX: number, clientY: number) => void;
    tryPlaceSelectedProbeAtPointer: (clientX: number, clientY: number) => boolean;
    getRayGroundDistSq: (rawX: number, rawZ: number) => number;
    hitTestDraftGhost: (clientX: number, clientY: number) => boolean;
    getPanVectors: () => { right: THREE.Vector3; forward: THREE.Vector3; scale: number };
    updateFppHandsAppearance: (profile?: PlayerCharacterConfig) => void;
    grabFppDevice: (deviceId: string) => void;
    placeFppHeldDevice: () => void;
    returnFppDevice: (deviceId: string) => void;
    updateFppBedDevice: (next: FppActiveDeviceState) => void;
    openStationConsole: (deviceId: string) => void;
    triggerFppHandshake: () => void;
    interactFppPrimary: () => void;
  } | null>(null);

  // Frame newly initiated placement drafts smoothly when placed in the rear solar zone or far perimeter
  const draftIdentityKey = placementDraft
    ? `${placementDraft.catalogItem.id}_${placementDraft.movingInstanceId || 'new'}`
    : '';
  useEffect(() => {
    if (!placementDraft) return;
    const effW =
      placementDraft.rotation % 2 === 0
        ? placementDraft.catalogItem.width
        : placementDraft.catalogItem.depth;
    const effD =
      placementDraft.rotation % 2 === 0
        ? placementDraft.catalogItem.depth
        : placementDraft.catalogItem.width;
    const cx = placementDraft.hoverX + effW / 2;
    const cz = placementDraft.hoverY + effD / 2;
    const isSolar =
      placementDraft.catalogItem.isSolarPanel || placementDraft.catalogItem.id === 'solar_panel';
    const dist = Math.hypot(cx - camStateRef.current.targetX, cz - camStateRef.current.targetZ);
    if (isSolar || dist > 8.5) {
      const clamped = clampPanToView(
        cx,
        cz,
        camStateRef.current.targetZoom,
        camStateRef.current.targetYaw,
        getLiveAspect(mountRef.current)
      );
      camStateRef.current.targetX = clamped.x;
      camStateRef.current.targetZ = clamped.z;
    }
  }, [draftIdentityKey]);

  useEffect(() => {
    const nextYaw = Math.PI / 4 + orbitStep * (Math.PI / 2);
    camStateRef.current.targetYaw = nextYaw;
    const clamped = clampPanToView(
      camStateRef.current.targetX,
      camStateRef.current.targetZ,
      camStateRef.current.targetZoom,
      nextYaw,
      getLiveAspect(mountRef.current)
    );
    camStateRef.current.targetX = clamped.x;
    camStateRef.current.targetZ = clamped.z;
  }, [orbitStep]);

  useEffect(() => {
    if (!firstPersonPatientId || !fppRecenterNonce) return;
    const fpp = fppCamRef.current;
    fpp.posX = fpp.anchorX;
    fpp.posZ = fpp.anchorZ;
    fpp.posY = fpp.baseY;
    fpp.targetYawOffset = 0;
    fpp.targetPitch = -0.14;
    fpp.focusTargetOrbitYaw = 0;
    fpp.focusTargetOrbitPitch = 0;
  }, [fppRecenterNonce, firstPersonPatientId]);

  useEffect(() => {
    if (!recenterNonce) return;
    camStateRef.current.panVelX = 0;
    camStateRef.current.panVelZ = 0;
    camStateRef.current.targetX = CLINIC_CENTER_X;
    camStateRef.current.targetZ = CLINIC_CENTER_Z;
    camStateRef.current.targetZoom = DEFAULT_ZOOM;
    camStateRef.current.targetYaw = Math.PI / 4 + orbitStep * (Math.PI / 2);
  }, [recenterNonce, orbitStep]);

  useEffect(() => {
    fppKeysRef.current = { w: false, a: false, s: false, d: false, shift: false };
    if (!firstPersonPatientId) return;
    const updateKey = (e: KeyboardEvent, down: boolean) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (down && shortcutsBlocked) return;
      const k = e.key.toLowerCase();
      fppKeysRef.current.shift = e.shiftKey;
      if (k === 'w' || e.key === 'ArrowUp') fppKeysRef.current.w = down;
      else if (k === 's' || e.key === 'ArrowDown') fppKeysRef.current.s = down;
      else if (k === 'a' || e.key === 'ArrowLeft') fppKeysRef.current.a = down;
      else if (k === 'd' || e.key === 'ArrowRight') fppKeysRef.current.d = down;

      if (down && !e.repeat && !shortcutsBlocked) {
        if (k === 'e') {
          e.preventDefault();
          sceneHooksRef.current?.interactFppPrimary();
        } else if (k === 'f' && !latestRef.current.fppActiveDevice?.hasScreen) {
          e.preventDefault();
          const el = pointerSurfaceRef.current;
          if (!el) return;
          if (document.pointerLockElement === el) {
            try {
              document.exitPointerLock();
            } catch {
              // Ignore
            }
          } else {
            try {
              const res = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
              if (res && typeof res.catch === 'function') {
                res.catch(() => {});
              }
            } catch {
              // Ignore
            }
          }
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => updateKey(e, true);
    const onKeyUp = (e: KeyboardEvent) => updateKey(e, false);
    const onBlur = () => {
      fppKeysRef.current = { w: false, a: false, s: false, d: false, shift: false };
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [firstPersonPatientId, shortcutsBlocked]);

  // Pointer Lock mouse look & centered crosshair raycasting for PC FPP sessions
  useEffect(() => {
    const syncLock = () => {
      const locked = Boolean(
        pointerSurfaceRef.current && document.pointerLockElement === pointerSurfaceRef.current
      );
      setFppPointerLocked(locked);
    };
    document.addEventListener('pointerlockchange', syncLock);
    return () => {
      document.removeEventListener('pointerlockchange', syncLock);
    };
  }, []);

  useEffect(() => {
    if (!firstPersonPatientId || fppActiveDevice?.hasScreen || shortcutsBlocked) {
      if (pointerSurfaceRef.current && document.pointerLockElement === pointerSurfaceRef.current) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
      setFppPointerLocked(false);
    }
  }, [firstPersonPatientId, fppActiveDevice?.hasScreen, shortcutsBlocked]);

  useEffect(() => {
    if (!firstPersonPatientId || !fppPointerLocked) return;
    let hoverQueued = false;
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== pointerSurfaceRef.current) return;
      const ddx = e.movementX || 0;
      const ddy = e.movementY || 0;
      if (fppCamRef.current.focusBlend > 0.35) {
        fppCamRef.current.focusTargetOrbitYaw = THREE.MathUtils.clamp(
          fppCamRef.current.focusTargetOrbitYaw - ddx * 0.0024,
          -1.45,
          1.45
        );
        fppCamRef.current.focusTargetOrbitPitch = THREE.MathUtils.clamp(
          fppCamRef.current.focusTargetOrbitPitch + ddy * 0.0020,
          -0.28,
          0.32
        );
      } else {
        fppCamRef.current.targetYawOffset = THREE.MathUtils.clamp(
          fppCamRef.current.targetYawOffset - ddx * 0.0024,
          -2.6,
          2.6
        );
        fppCamRef.current.targetPitch = THREE.MathUtils.clamp(
          fppCamRef.current.targetPitch - ddy * 0.0020,
          -0.38,
          0.26
        );
      }
      if (!hoverQueued && sceneHooksRef.current) {
        hoverQueued = true;
        requestAnimationFrame(() => {
          hoverQueued = false;
          sceneHooksRef.current?.hoverFppProbePlacement(
            window.innerWidth / 2,
            window.innerHeight / 2
          );
        });
      }
    };
    document.addEventListener('mousemove', onMouseMove);
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
    };
  }, [firstPersonPatientId, fppPointerLocked]);

  // PC Keyboard WASD / Arrows pan, +/- zoom, Space/Home recenter in Isometric Clinic View
  useEffect(() => {
    isoKeysRef.current = {
      w: false,
      a: false,
      s: false,
      d: false,
      plus: false,
      minus: false,
      shift: false,
    };
    if (firstPersonPatientId) return;

    const updateIsoKey = (e: KeyboardEvent, down: boolean) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (down && shortcutsBlocked) return;
      const k = e.key.toLowerCase();
      isoKeysRef.current.shift = e.shiftKey;
      if (k === 'w' || e.key === 'ArrowUp') isoKeysRef.current.w = down;
      else if (k === 's' || e.key === 'ArrowDown') isoKeysRef.current.s = down;
      else if (k === 'a' || e.key === 'ArrowLeft') isoKeysRef.current.a = down;
      else if (k === 'd' || e.key === 'ArrowRight') isoKeysRef.current.d = down;
      else if (e.key === '+' || e.key === '=') isoKeysRef.current.plus = down;
      else if (e.key === '-' || e.key === '_') isoKeysRef.current.minus = down;

      if (
        down &&
        !e.repeat &&
        !shortcutsBlocked &&
        !placementDraft &&
        (e.code === 'Space' || e.key === 'Home') &&
        tag !== 'BUTTON'
      ) {
        e.preventDefault();
        camStateRef.current.panVelX = 0;
        camStateRef.current.panVelZ = 0;
        camStateRef.current.targetX = 13.2;
        camStateRef.current.targetZ = 12.8;
        camStateRef.current.targetZoom = DEFAULT_ZOOM;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => updateIsoKey(e, true);
    const onKeyUp = (e: KeyboardEvent) => updateIsoKey(e, false);
    const onBlur = () => {
      isoKeysRef.current = {
        w: false,
        a: false,
        s: false,
        d: false,
        plus: false,
        minus: false,
        shift: false,
      };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [firstPersonPatientId, shortcutsBlocked, placementDraft]);

  // Mount Three.js Perspective 3D Engine ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = probeSoftwareWebGL();
    const isMobileGpu =
      /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
    const hwCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
    const devMem =
      typeof navigator !== 'undefined'
        ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8)
        : 8;
    const isLowEndDevice = isMobileGpu || hwCores <= 4 || devMem <= 4;
    const isLowMemMobile = isMobileGpu && (hwCores <= 4 || devMem <= 4);
    setHumanoidMobileMode(isMobileGpu, isLowMemMobile);
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isLowMemMobile,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const gl = renderer.getContext();

    let containerW = Math.max(1, container.clientWidth);
    let containerH = Math.max(1, container.clientHeight);
    const initW = containerW;
    const initH = containerH;
    const maxTexSize = renderer.capabilities.maxTextureSize || 2048;
    const maxRbSize = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) || maxTexSize;
    const maxSurfaceSize = Math.max(512, Math.min(maxTexSize, maxRbSize));

    let adaptiveDprScale = 1.0;
    let lastGraphicsQuality = latestRef.current.graphicsQuality || 'balanced';
    const getTargetDpr = (w: number, h: number) => {
      if (isSoftwareGl) return 1;
      const rawDpr = window.devicePixelRatio || 1;
      const q = latestRef.current.graphicsQuality || 'balanced';
      const maxCap = q === 'eco' ? 1.15 : q === 'high' ? 2.25 : isLowMemMobile ? 1.65 : 2.0;
      const baseDpr = Math.min(rawDpr, maxCap);
      const minFloor = Math.min(
        baseDpr,
        q === 'eco' ? 0.9 : q === 'high' ? 1.6 : isLowMemMobile ? 1.2 : isMobileGpu ? 1.35 : 1.5
      );
      const scaled = Math.max(minFloor, baseDpr * adaptiveDprScale);
      return Math.min(scaled, maxSurfaceSize / Math.max(1, w, h));
    };
    const dpr = getTargetDpr(initW, initH);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environmentIntensity = 0.62;
    scene.fog = new THREE.FogExp2(0xeadac2, 0.00032);

    let isContextLost = gl.isContextLost();
    let envTarget: THREE.WebGLRenderTarget | null = null;
    const rebuildEnvironmentMap = () => {
      if (isContextLost || gl.isContextLost()) return;
      if (envTarget) {
        envTarget.dispose();
        envTarget = null;
      }
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    };
    rebuildEnvironmentMap();

    // Calibrated Crisp, Comfortable Khartoum Daylight Rig (balanced shadows & clear separation)
    const hemi = new THREE.HemisphereLight(0xdbeeff, 0xc9ae86, 0.68);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.95);
    sunLight.position.set(28, 29, 17);
    sunLight.target.position.set(13, 0, 12);
    scene.add(sunLight.target);
    if (!isSoftwareGl) {
      const shadowRes = isLowMemMobile
        ? Math.min(1024, maxTexSize)
        : isMobileGpu || isLowEndDevice
          ? Math.min(1536, maxTexSize)
          : Math.min(2048, maxTexSize);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(shadowRes, shadowRes);
      sunLight.shadow.radius = isLowMemMobile ? 1.5 : isMobileGpu ? 1.9 : 2.1;
      sunLight.shadow.camera.near = 6;
      sunLight.shadow.camera.far = 104;
      sunLight.shadow.camera.left = -30;
      sunLight.shadow.camera.right = 30;
      sunLight.shadow.camera.top = 30;
      sunLight.shadow.camera.bottom = -30;
      sunLight.shadow.bias = -0.0002;
      sunLight.shadow.normalBias = 0.022;
    }
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xc8e1fb, 0.52);
    fillLight.position.set(-16, 16, -12);
    scene.add(fillLight);

    // Low-FOV Architectural Perspective Camera (authentic 3D depth without distortion)
    const camera = new THREE.PerspectiveCamera(30, 1, 1.0, 215);

    let shadowsDirty = true;
    let lastShadowUpdateMs = -1000;
    let actorsOrEquipMoving = false;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const effectiveAniso = isLowMemMobile
      ? Math.min(2, maxAniso)
      : isMobileGpu
        ? Math.min(4, maxAniso)
        : Math.min(8, maxAniso);
    const textures: TextureBundle = createTextureBundle(effectiveAniso, {
      mobileOptimized: isLowMemMobile,
    });
    let lastAppliedMonumentTitle = 'عيادة د. demo';
    if (latestRef.current.monumentTitle && latestRef.current.monumentTitle !== lastAppliedMonumentTitle) {
      lastAppliedMonumentTitle = latestRef.current.monumentTitle;
      textures.updateMonumentTitle(lastAppliedMonumentTitle);
    }
    const pbrCharMaps = {
      contactShadowTex: textures.contactShadow,
      skinMicroMap: textures.skinMicroMap,
      skinRoughMap: textures.skinRoughMap,
      fabricWeaveBump: textures.fabricWeaveBump,
      leatherBump: textures.leatherBump,
      brushedMetalBump: textures.brushedMetalBump,
    };
    const worldLayer = new THREE.Group();
    const itemsLayer = new THREE.Group();
    const draftLayer = new THREE.Group();
    const actorsLayer = new THREE.Group();
    const deployedClinicEquipLayer = new THREE.Group();
    const lightsLayer = new THREE.Group();
    scene.add(camera);
    scene.add(worldLayer, itemsLayer, draftLayer, actorsLayer, deployedClinicEquipLayer, lightsLayer);

    const fppBackdrop = createFppRoomBackdrop3D(textures, effectiveAniso, {
      enableShadows: !isSoftwareGl,
    });
    const fppEquipLayer = new THREE.Group();
    fppBackdrop.group.add(fppEquipLayer);
    scene.add(fppBackdrop.group);

    interface FppBayEquipEntry {
      instanceId: string;
      catalogId: string;
      sprite: SpriteKind;
      nameEn: string;
      nameAr: string;
      handle: FppEquipHandle;
      standbyX: number;
      standbyZ: number;
      standbyRotY: number;
      curX: number;
      curY: number;
      curZ: number;
      curRotY: number;
      activeBlend: number;
      mode: 'standby' | 'held' | 'placed_room' | 'placed_bed';
      placedX: number;
      placedY: number;
      placedZ: number;
      placedRotY: number;
      bedRegion: FppTargetRegion;
      bedSide: FppBedSide;
      closeRange: boolean;
      isRunning: boolean;
      suppressNearUntilAway: boolean;
      irIntensity: number;
      irHeightOffset: number;
      irLateralOffset: number;
      irDistance: number;
      deviceParams: DeviceConsoleParams;
      probeAnchors: FppProbeAnchor[];
      selectedProbeId: string | null;
    }

    const fppEquipBayMap = new Map<string, FppBayEquipEntry>();
    const deployedClinicEquipMap = new Map<
      string,
      { key: string; handle: FppEquipHandle; activeBlend: number; sprite: SpriteKind }
    >();
    const deployedInstanceIdsScratch = new Set<string>();
    const activeDeployedKeysScratch = new Set<string>();
    const fppProbeTargetsPool = new Map<string, FppProbeWorldTarget[]>();
    const clinicProbeTargetsPool = new Map<string, FppProbeWorldTarget[]>();
    let lastFppEquipSig = '';
    let lastFppNearKey = '';
    let lastFppHeldKey = '';
    let lastFppHandshakeReady = false;
    let lastFppBodyZoneKey = '';
    let lastTimerUiSyncAt = 0;
    const _fppAimWorld = new THREE.Vector3();
    const _bayPtTmp = new THREE.Vector3();
    const _bayNrmTmp = new THREE.Vector3();
    const _bayNrmMat = new THREE.Matrix3();
    const _bayInvMat = new THREE.Matrix4();
    const _bayInvNrmMat = new THREE.Matrix3();
    const _hitNormalWorld = new THREE.Vector3();
    const _toCamVec = new THREE.Vector3();
    const _probePosWorld = new THREE.Vector3();
    const _probeNrmBay = new THREE.Vector3();
    const _reticleUpZ = new THREE.Vector3(0, 0, 1);
    const _zoneBonePos = new THREE.Vector3();
    const _lGripWorld = new THREE.Vector3();
    const _rGripWorld = new THREE.Vector3();
    const _lGripCam = new THREE.Vector3();
    const _rGripCam = new THREE.Vector3();
    const _fppGripScratch: FppHandGripTarget = {
      active: false,
      style: 'bar',
      leftX: -0.15,
      leftY: -0.25,
      leftZ: -0.45,
      rightX: 0.15,
      rightY: -0.25,
      rightZ: -0.45,
    };
    const _fppInteractionScratch: FppHandInteractionContext = {
      velRight: 0,
      velForward: 0,
      yawVel: 0,
      pitchVel: 0,
      focusBlend: 0,
      isDraggingProbe: false,
      hasSelectedProbe: false,
      probeTargetCamX: 0.14,
      probeTargetCamY: -0.1,
      probeTargetCamZ: -0.52,
      consoleTapPulse: 0,
      activeDeviceSprite: null,
      handshakeBlend: 0,
      handshakeOsc: 0,
      handshakeTargetCamX: 0.055,
      handshakeTargetCamY: -0.145,
      handshakeTargetCamZ: -0.42,
      probePressBlend: 0,
      probeReleaseBlend: 0,
      probeAxisCamX: 0,
      probeAxisCamY: 1,
      probeAxisCamZ: 0,
      probeActionMode: 'pad',
    };
    const _probeHandWorld = new THREE.Vector3();
    const _probeHandCam = new THREE.Vector3();
    const _probeAxisWorld = new THREE.Vector3(0, 1, 0);
    const _probeAxisCam = new THREE.Vector3(0, 1, 0);
    const _hsHandWorld = new THREE.Vector3();
    const _hsHandCam = new THREE.Vector3();
    const _skVA = new THREE.Vector3();
    const _skVB = new THREE.Vector3();
    const _skVC = new THREE.Vector3();
    const _skEdge1 = new THREE.Vector3();
    const _skEdge2 = new THREE.Vector3();
    const _skFaceNrm = new THREE.Vector3();
    const _boneMatTmp = new THREE.Matrix4();
    const _boneNrmMatTmp = new THREE.Matrix3();
    let fppBoneCachePid: string | null = null;
    const fppBoneCacheMap = new Map<string, THREE.Object3D>();
    const fppObjToBoneKey = new Map<THREE.Object3D, string>();
    const fppAudioDevicesScratch: ActiveDeviceAudioInput[] = [];
    type StimRegionType =
      | 'upper_l'
      | 'upper_r'
      | 'neck'
      | 'torso'
      | 'thigh_l'
      | 'thigh_r'
      | 'shin_l'
      | 'shin_r'
      | 'general';
    const fppStimState = {
      patientId: null as string | null,
      level: 0,
      pulse: 0,
      spike: 0,
      kind: 'electrical' as PatientReactionKind,
      region: 'general' as StimRegionType,
      prevLevel: 0,
      lastVoiceLevel: 0,
      lastSustainedVoiceAt: 0,
    };
    const _fppCamLookWorld = { x: 0, y: 0, z: 0 };
    const _fppProbeAttentionWorld = { x: 0, y: 0, z: 0 };
    let fppProbeAttentionActive = false;
    const stationMagMap = new Map<
      string,
      { isRunning: boolean; deviceParams: DeviceConsoleParams }
    >();
    const fppStationMagState = {
      stationId: null as string | null,
      catalogId: 'magnetotherapy',
      nameEn: 'Magnetotherapy (PEMF)',
      nameAr: 'جهاز العلاج بالمغناطيس',
      isRunning: false,
      wasLyingWhileRunning: false,
      deviceParams: getDefaultDeviceParams('magnetotherapy'),
    };
    const _magConsoleWorld = new THREE.Vector3();
    const stationTiltMap = new Map<
      string,
      { isRunning: boolean; deviceParams: DeviceConsoleParams }
    >();
    const fppStationTiltState = {
      stationId: null as string | null,
      catalogId: 'tilt_table',
      nameEn: 'Electric Tilt Table',
      nameAr: 'طاولة الإمالة الكهربائية',
      isRunning: false,
      wasLyingWhileRunning: false,
      isMotorMoving: false,
      lastUiDeg: -1,
      deviceParams: getDefaultDeviceParams('tilt_table'),
    };
    const _tiltConsoleWorld = new THREE.Vector3();
    const GYM_STATION_SPRITES = new Set<SpriteKind>([
      'traction_table',
      'exercise_bike',
      'treadmill',
      'parallel_bars',
      'wall_bars',
      'multi_gym_pulley',
      'balance_trainer',
    ]);
    const stationGymMap = new Map<
      string,
      { isRunning: boolean; deviceParams: DeviceConsoleParams }
    >();
    const fppStationGymState = {
      stationId: null as string | null,
      catalogId: 'exercise_bike',
      sprite: 'exercise_bike' as SpriteKind,
      nameEn: 'Exercise Bike',
      nameAr: 'دراجة تمارين',
      isRunning: false,
      wasActiveWhileRunning: false,
      deviceParams: getDefaultDeviceParams('exercise_bike'),
    };
    const _gymConsoleWorld = new THREE.Vector3();

    const ensureFppBoneCache = (rig: HumanoidRig, pid: string) => {
      if (fppBoneCachePid === pid && fppBoneCacheMap.size > 0) return;
      fppBoneCachePid = pid;
      fppBoneCacheMap.clear();
      fppObjToBoneKey.clear();
      if (rig.bones) {
        for (const [key, ref] of Object.entries(rig.bones)) {
          if (ref?.bone) {
            fppBoneCacheMap.set(key, ref.bone);
            fppObjToBoneKey.set(ref.bone, key);
          }
        }
      }
      rig.root.traverse((obj) => {
        if ((obj as THREE.Bone).isBone && obj.name && !fppBoneCacheMap.has(obj.name)) {
          fppBoneCacheMap.set(obj.name, obj);
        }
      });
    };

    const boneToStimRegion = (
      boneName?: string,
      bedRegion?: FppTargetRegion,
      bayX?: number
    ): StimRegionType => {
      if (boneName) {
        switch (boneName) {
          case 'ShoulderL':
          case 'UpperArmL':
          case 'LowerArmL':
          case 'HandL':
            return 'upper_l';
          case 'ShoulderR':
          case 'UpperArmR':
          case 'LowerArmR':
          case 'HandR':
            return 'upper_r';
          case 'Head':
          case 'Neck':
            return 'neck';
          case 'UpperLegL':
            return 'thigh_l';
          case 'LowerLegL':
          case 'FootL':
          case 'ToeL':
            return 'shin_l';
          case 'UpperLegR':
            return 'thigh_r';
          case 'LowerLegR':
          case 'FootR':
          case 'ToeR':
            return 'shin_r';
          case 'Chest':
          case 'Abdomen':
          case 'Torso':
          case 'Hips':
            return 'torso';
        }
      }
      if (bedRegion === 'cervical') return 'neck';
      if (bedRegion === 'shoulder') return (bayX ?? 0) >= 0 ? 'upper_l' : 'upper_r';
      if (bedRegion === 'lumbar') return 'torso';
      if (bedRegion === 'knee') return (bayX ?? 0) >= 0 ? 'shin_l' : 'shin_r';
      return 'general';
    };

    const BODY_ZONES = {
      head: { ar: 'الرأس', en: 'Head' },
      neck: { ar: 'الرقبة', en: 'Neck' },
      upper_back: { ar: 'أعلى الظهر', en: 'Upper Back' },
      chest: { ar: 'الصدر', en: 'Chest' },
      lower_back: { ar: 'أسفل الظهر', en: 'Lower Back' },
      abdomen: { ar: 'البطن / الجذع', en: 'Abdomen' },
      hips: { ar: 'الحوض والورك', en: 'Hip / Pelvis' },
      shoulder_r: { ar: 'الكتف الأيمن', en: 'Right Shoulder' },
      shoulder_l: { ar: 'الكتف الأيسر', en: 'Left Shoulder' },
      arm_r: { ar: 'أعلى الذراع الأيمن', en: 'Right Upper Arm' },
      arm_l: { ar: 'أعلى الذراع الأيسر', en: 'Left Upper Arm' },
      forearm_r: { ar: 'الساعد واليد اليمنى', en: 'Right Forearm / Hand' },
      forearm_l: { ar: 'الساعد واليد اليسرى', en: 'Left Forearm / Hand' },
      thigh_r: { ar: 'الفخذ الأيمن', en: 'Right Thigh' },
      thigh_l: { ar: 'الفخذ الأيسر', en: 'Left Thigh' },
      knee_r: { ar: 'الركبة اليمنى', en: 'Right Knee' },
      knee_l: { ar: 'الركبة اليسرى', en: 'Left Knee' },
      calf_r: { ar: 'الساق اليمنى', en: 'Right Calf / Shin' },
      calf_l: { ar: 'الساق اليسرى', en: 'Left Calf / Shin' },
      ankle_r: { ar: 'الكاحل والقدم اليمنى', en: 'Right Ankle / Foot' },
      ankle_l: { ar: 'الكاحل والقدم اليسرى', en: 'Left Ankle / Foot' },
    } as const;

    const BONE_CHECK_KEYS = [
      'Head',
      'Neck',
      'Chest',
      'Abdomen',
      'Hips',
      'ShoulderR',
      'UpperArmR',
      'LowerArmR',
      'HandR',
      'ShoulderL',
      'UpperArmL',
      'LowerArmL',
      'HandL',
      'UpperLegR',
      'LowerLegR',
      'FootR',
      'UpperLegL',
      'LowerLegL',
      'FootL',
    ] as const;

    const resolveProbeActionMode = (
      sprite: SpriteKind
    ): 'pad' | 'wand' | 'wrap' | 'aim' | 'setup' => {
      if (sprite === 'tens_unit' || sprite === 'emg_biofeedback') return 'pad';
      if (
        sprite === 'ultrasound_unit' ||
        sprite === 'laser_hilt' ||
        sprite === 'shockwave_eswt' ||
        sprite === 'pt_toolkit_cart'
      ) {
        return 'wand';
      }
      if (sprite === 'cryo_unit' || sprite === 'hydro_sink') return 'wrap';
      if (sprite === 'infrared_lamp' || sprite === 'swd_unit') return 'aim';
      return 'setup';
    };

    const pushHoverBodyZone = (zone: { ar: string; en: string } | null) => {
      const nextKey = zone ? zone.en : '';
      if (nextKey !== lastFppBodyZoneKey) {
        lastFppBodyZoneKey = nextKey;
        latestRef.current.onFppHoverBodyZoneChange?.(zone);
      }
    };

    const detectPatientBodyZone = (
      bones: Record<string, { bone: THREE.Object3D }> | undefined,
      hitWorld: THREE.Vector3,
      bayNorm: THREE.Vector3
    ): { ar: string; en: string } => {
      if (!bones) return BODY_ZONES.lower_back;
      let bestKey = 'Abdomen';
      let bestDistSq = Infinity;
      let kneeRDistSq = Infinity;
      let kneeLDistSq = Infinity;
      for (let i = 0; i < BONE_CHECK_KEYS.length; i++) {
        const key = BONE_CHECK_KEYS[i];
        const bRef = bones[key];
        if (!bRef) continue;
        bRef.bone.getWorldPosition(_zoneBonePos);
        const dSq = _zoneBonePos.distanceToSquared(hitWorld);
        if (key === 'LowerLegR') kneeRDistSq = dSq;
        if (key === 'LowerLegL') kneeLDistSq = dSq;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestKey = key;
        }
      }

      const postureNow = latestRef.current.fppPosture ?? 'sitting';
      const isBackFace =
        postureNow === 'prone'
          ? bayNorm.y > 0.1
          : postureNow === 'supine'
            ? bayNorm.y < -0.1
            : bayNorm.z < -0.22;

      switch (bestKey) {
        case 'Head':
          return BODY_ZONES.head;
        case 'Neck':
          return BODY_ZONES.neck;
        case 'Chest':
          return isBackFace ? BODY_ZONES.upper_back : BODY_ZONES.chest;
        case 'Abdomen':
          return isBackFace ? BODY_ZONES.lower_back : BODY_ZONES.abdomen;
        case 'Hips':
          return isBackFace ? BODY_ZONES.lower_back : BODY_ZONES.hips;
        case 'ShoulderR':
          return BODY_ZONES.shoulder_r;
        case 'ShoulderL':
          return BODY_ZONES.shoulder_l;
        case 'UpperArmR':
          return BODY_ZONES.arm_r;
        case 'UpperArmL':
          return BODY_ZONES.arm_l;
        case 'LowerArmR':
        case 'HandR':
          return BODY_ZONES.forearm_r;
        case 'LowerArmL':
        case 'HandL':
          return BODY_ZONES.forearm_l;
        case 'UpperLegR':
          return kneeRDistSq < 0.015 ? BODY_ZONES.knee_r : BODY_ZONES.thigh_r;
        case 'UpperLegL':
          return kneeLDistSq < 0.015 ? BODY_ZONES.knee_l : BODY_ZONES.thigh_l;
        case 'LowerLegR':
          return kneeRDistSq < 0.014 ? BODY_ZONES.knee_r : BODY_ZONES.calf_r;
        case 'LowerLegL':
          return kneeLDistSq < 0.014 ? BODY_ZONES.knee_l : BODY_ZONES.calf_l;
        case 'FootR':
          return BODY_ZONES.ankle_r;
        case 'FootL':
          return BODY_ZONES.ankle_l;
        default:
          return isBackFace ? BODY_ZONES.lower_back : BODY_ZONES.abdomen;
      }
    };

    const cloneProbeAnchors = (anchors: FppProbeAnchor[]): FppProbeAnchor[] =>
      anchors.map((a) => ({ ...a }));

    // Soft glowing placement reticle shown on floor when carrying/moving a device
    const fppDropRingGroup = new THREE.Group();
    const fppDropRingGeom = new THREE.RingGeometry(0.24, 0.30, 32);
    fppDropRingGeom.rotateX(-Math.PI / 2);
    const fppDropRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const fppDropDiscGeom = new THREE.CircleGeometry(0.24, 32);
    fppDropDiscGeom.rotateX(-Math.PI / 2);
    const fppDropDiscMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    fppDropRingGroup.add(
      new THREE.Mesh(fppDropRingGeom, fppDropRingMat),
      new THREE.Mesh(fppDropDiscGeom, fppDropDiscMat)
    );
    fppDropRingGroup.visible = false;
    fppBackdrop.group.add(fppDropRingGroup);

    // Surface-aligned anatomical reticle shown when dragging or placing an electrode/probe on patient
    const fppProbeReticleGroup = new THREE.Group();
    const fppProbeReticleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.030, 0.044, 24),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    const fppProbeReticleDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.022, 24),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    fppProbeReticleDot.position.z = 0.002;
    fppProbeReticleGroup.add(fppProbeReticleRing, fppProbeReticleDot);
    fppProbeReticleGroup.visible = false;
    fppBackdrop.group.add(fppProbeReticleGroup);
    let probeReticleHoverActive = false;

    const resolveBayEntry = (idOrCatalogId: string): FppBayEquipEntry | undefined => {
      const direct = fppEquipBayMap.get(idOrCatalogId);
      if (direct) return direct;
      for (const eq of fppEquipBayMap.values()) {
        if (eq.catalogId === idOrCatalogId) return eq;
      }
      return undefined;
    };

    const emitAttachedDevicesForActiveFpp = () => {
      const pid = fppCamRef.current.activeId;
      if (!pid || !latestRef.current.onSyncPatientDevices) return;
      const nextDevices: PatientAttachedDevice[] = [];
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode !== 'placed_bed') continue;
        nextDevices.push({
          instanceId: eq.instanceId,
          catalogId: eq.catalogId,
          sprite: eq.sprite,
          nameEn: eq.nameEn,
          nameAr: eq.nameAr,
          region: eq.bedRegion,
          side: eq.bedSide,
          closeRange: eq.closeRange,
          isRunning: eq.isRunning,
          placedX: eq.placedX,
          placedY: eq.placedY,
          placedZ: eq.placedZ,
          placedRotY: eq.placedRotY,
          irIntensity: eq.irIntensity,
          irHeightOffset: eq.irHeightOffset,
          irLateralOffset: eq.irLateralOffset,
          irDistance: eq.irDistance,
          deviceParams: { ...eq.deviceParams },
          probeAnchors: cloneProbeAnchors(eq.probeAnchors),
        });
      }
      latestRef.current.onSyncPatientDevices(pid, nextDevices);
    };

    const syncFppEquipmentBay = (
      curItems: PlacedItem[],
      curPatients: PatientEntity[],
      curRooms: ClinicRoom[],
      curFppId: string | null,
      hydrateFromPatient = false
    ) => {
      const unlockedRoomIds = new Set(curRooms.filter((r) => r.unlocked).map((r) => r.id));
      const occupiedIds = new Set<string>();
      const reservedByOthers = new Set<string>();
      const attachedToCurMap = new Map<string, PatientAttachedDevice>();

      for (const pt of curPatients) {
        if (pt.state === 'treated_leaving') continue;
        if (pt.assignedStationId) {
          occupiedIds.add(pt.assignedStationId);
        }
        if (pt.attachedDevices && pt.attachedDevices.length > 0) {
          if (curFppId && pt.id === curFppId) {
            for (const dev of pt.attachedDevices) {
              attachedToCurMap.set(dev.instanceId, dev);
            }
          } else {
            for (const dev of pt.attachedDevices) {
              reservedByOthers.add(dev.instanceId);
            }
          }
        }
      }

      const catMap = latestRef.current.catalogMap;
      const seenStandbyCatalogs = new Set<string>();
      const bayItemsList: Array<{
        instanceId: string;
        catalogId: string;
        cat: CatalogItem;
        stationary: boolean;
        saved?: PatientAttachedDevice;
      }> = [];

      // 1) Include any devices already attached to THIS patient's session (unless sold/removed)
      if (curFppId && attachedToCurMap.size > 0) {
        for (const item of curItems) {
          const saved = attachedToCurMap.get(item.instanceId);
          if (!saved) continue;
          const cat = catMap.get(item.catalogId);
          if (!cat || cat.category !== 'equipment') continue;
          if (FPP_EXCLUDED_BED_SPRITES.has(cat.sprite)) continue;
          const cap = getFppDeviceCapability(cat.sprite);
          bayItemsList.push({
            instanceId: item.instanceId,
            catalogId: cat.id,
            cat,
            stationary: !cap.canDeploy,
            saved,
          });
        }
      }

      // 2) Include 1 free standby instance per unreserved catalog item
      for (const item of curItems) {
        if (occupiedIds.has(item.instanceId)) continue;
        if (reservedByOthers.has(item.instanceId)) continue;
        if (attachedToCurMap.has(item.instanceId)) continue;
        if (item.roomId && item.roomId !== 'outdoor' && !unlockedRoomIds.has(item.roomId)) {
          continue;
        }
        const cat = catMap.get(item.catalogId);
        if (!cat || cat.category !== 'equipment') continue;
        if (FPP_EXCLUDED_BED_SPRITES.has(cat.sprite)) continue;
        if (seenStandbyCatalogs.has(cat.id)) continue;
        seenStandbyCatalogs.add(cat.id);
        const cap = getFppDeviceCapability(cat.sprite);
        bayItemsList.push({
          instanceId: item.instanceId,
          catalogId: cat.id,
          cat,
          stationary: !cap.canDeploy,
        });
      }

      // Stationary large gym units first so they get spacious flush wall bays
      bayItemsList.sort((a, b) => Number(b.stationary) - Number(a.stationary));

      const reservedSig = Array.from(reservedByOthers).sort().join(',');
      const nextSig = `${curFppId || ''}|${reservedSig}|${bayItemsList.map((u) => u.instanceId).join('|')}`;
      if (!hydrateFromPatient && nextSig === lastFppEquipSig) return;
      lastFppEquipSig = nextSig;

      // Perimeter standby slots inside roomW = 6.8 (-3.4..3.4), backZ = -1.24, frontZ = 3.60
      const stationarySlots: Array<{ x: number; z: number; rotY: number }> = [
        { x: -2.85, z: 0.25, rotY: Math.PI / 2 },
        { x: 2.85, z: 0.25, rotY: -Math.PI / 2 },
        { x: -2.85, z: 1.85, rotY: Math.PI / 2 },
        { x: 2.85, z: 1.85, rotY: -Math.PI / 2 },
        { x: -1.45, z: 3.12, rotY: Math.PI },
        { x: 1.45, z: 3.12, rotY: Math.PI },
      ];
      const mobileSlots: Array<{ x: number; z: number; rotY: number }> = [
        { x: -2.62, z: -0.42, rotY: Math.PI * 0.36 },
        { x: 2.62, z: -0.42, rotY: -Math.PI * 0.36 },
        { x: -2.74, z: 0.98, rotY: Math.PI * 0.48 },
        { x: 2.74, z: 0.98, rotY: -Math.PI * 0.48 },
        { x: -2.74, z: 2.28, rotY: Math.PI * 0.62 },
        { x: 2.74, z: 2.28, rotY: -Math.PI * 0.62 },
        { x: -2.18, z: -0.82, rotY: 0.12 },
        { x: 2.18, z: -0.82, rotY: -0.12 },
        { x: -1.92, z: 3.05, rotY: Math.PI * 0.88 },
        { x: 1.92, z: 3.05, rotY: -Math.PI * 0.88 },
        { x: -0.88, z: 3.08, rotY: Math.PI },
        { x: 0.88, z: 3.08, rotY: Math.PI },
      ];

      let stIdx = 0;
      let mbIdx = 0;
      const keepInstances = new Set(bayItemsList.map((u) => u.instanceId));

      for (const [iid, existing] of fppEquipBayMap.entries()) {
        if (!keepInstances.has(iid)) {
          fppEquipLayer.remove(existing.handle.group);
          existing.handle.dispose();
          fppEquipBayMap.delete(iid);
        }
      }

      for (const item of bayItemsList) {
        const slot = item.stationary
          ? stationarySlots[stIdx++] ?? mobileSlots[mbIdx++ % mobileSlots.length]
          : mobileSlots[mbIdx++ % mobileSlots.length];

        let sx = slot.x;
        let sz = slot.z;
        let sRotY = slot.rotY;
        if (item.cat.sprite === 'wall_bars') {
          sx = -3.26;
          sz = 1.05;
          sRotY = Math.PI / 2;
        }

        const existing = fppEquipBayMap.get(item.instanceId);
        if (existing) {
          existing.standbyX = sx;
          existing.standbyZ = sz;
          existing.standbyRotY = sRotY;
          if (hydrateFromPatient && item.saved) {
            existing.mode = 'placed_bed';
            existing.placedX = item.saved.placedX;
            existing.placedY = item.saved.placedY;
            existing.placedZ = item.saved.placedZ;
            existing.placedRotY = item.saved.placedRotY;
            existing.curX = item.saved.placedX;
            existing.curY = item.saved.placedY;
            existing.curZ = item.saved.placedZ;
            existing.curRotY = item.saved.placedRotY;
            existing.bedRegion = item.saved.region;
            existing.bedSide = item.saved.side;
            existing.closeRange = item.saved.closeRange;
            existing.isRunning = item.saved.isRunning;
            existing.irIntensity = item.saved.irIntensity ?? 0.85;
            existing.irHeightOffset = item.saved.irHeightOffset ?? 0;
            existing.irLateralOffset = item.saved.irLateralOffset ?? 0;
            existing.irDistance = item.saved.irDistance ?? (item.saved.closeRange ? 0.48 : 0.72);
            existing.deviceParams = item.saved.deviceParams
              ? { ...item.saved.deviceParams }
              : getDefaultDeviceParams(item.cat.sprite);
            existing.probeAnchors =
              item.saved.probeAnchors && item.saved.probeAnchors.length > 0
                ? cloneProbeAnchors(item.saved.probeAnchors)
                : getDefaultProbeAnchors(item.cat.sprite);
            existing.selectedProbeId = null;
            existing.activeBlend = item.saved.isRunning ? 1 : 0;
            existing.suppressNearUntilAway = true;
            existing.handle.group.position.set(existing.curX, existing.curY, existing.curZ);
            existing.handle.group.rotation.y = existing.curRotY;
          }
        } else {
          const handle = createFppEquipment3D(item.cat.sprite, textures, {
            enableShadows: !isSoftwareGl,
          });
          handle.group.userData.fppInstanceId = item.instanceId;
          handle.group.userData.fppCatalogId = item.catalogId;
          const cap = getFppDeviceCapability(item.cat.sprite);
          const saved = item.saved;
          const initX = saved ? saved.placedX : sx;
          const initY = saved ? saved.placedY : 0;
          const initZ = saved ? saved.placedZ : sz;
          const initRotY = saved ? saved.placedRotY : sRotY;
          handle.group.position.set(initX, initY, initZ);
          handle.group.rotation.y = initRotY;
          fppEquipLayer.add(handle.group);

          fppEquipBayMap.set(item.instanceId, {
            instanceId: item.instanceId,
            catalogId: item.catalogId,
            sprite: item.cat.sprite,
            nameEn: item.cat.nameEn,
            nameAr: item.cat.nameAr,
            handle,
            standbyX: sx,
            standbyZ: sz,
            standbyRotY: sRotY,
            curX: initX,
            curY: initY,
            curZ: initZ,
            curRotY: initRotY,
            activeBlend: saved && saved.isRunning ? 1 : 0,
            mode: saved ? 'placed_bed' : 'standby',
            placedX: initX,
            placedY: initY,
            placedZ: initZ,
            placedRotY: initRotY,
            bedRegion: saved ? saved.region : cap.defaultRegion,
            bedSide: saved ? saved.side : cap.defaultSide,
            closeRange: saved ? saved.closeRange : true,
            isRunning: saved ? saved.isRunning : false,
            suppressNearUntilAway: Boolean(saved),
            irIntensity: saved?.irIntensity ?? 0.85,
            irHeightOffset: saved?.irHeightOffset ?? 0,
            irLateralOffset: saved?.irLateralOffset ?? 0,
            irDistance: saved?.irDistance ?? (saved && !saved.closeRange ? 0.72 : 0.55),
            deviceParams: saved?.deviceParams
              ? { ...saved.deviceParams }
              : getDefaultDeviceParams(item.cat.sprite),
            probeAnchors:
              saved?.probeAnchors && saved.probeAnchors.length > 0
                ? cloneProbeAnchors(saved.probeAnchors)
                : getDefaultProbeAnchors(item.cat.sprite),
            selectedProbeId: null,
          });
        }
      }
    };

    const getBayDeviceSurfaceGap = (
      eq: FppBayEquipEntry,
      pBayX: number,
      pBayZ: number
    ): number => {
      const dx = pBayX - eq.curX;
      const dz = pBayZ - eq.curZ;
      const cosR = Math.cos(-eq.curRotY);
      const sinR = Math.sin(-eq.curRotY);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const halfW = eq.handle.colliderHalfW + 0.16;
      const halfD = eq.handle.colliderHalfD + 0.16;
      const gx = Math.max(0, Math.abs(lx) - halfW);
      const gz = Math.max(0, Math.abs(lz) - halfD);
      return Math.hypot(gx, gz);
    };

    const isBayDeviceFacing = (
      eq: FppBayEquipEntry,
      camBayX: number,
      camBayZ: number,
      fwdBayX: number,
      fwdBayZ: number
    ): boolean => {
      const toX = eq.curX - camBayX;
      const toZ = eq.curZ - camBayZ;
      const len = Math.hypot(toX, toZ);
      if (len < 0.25) return true;
      return (toX * fwdBayX + toZ * fwdBayZ) / len >= 0.18;
    };

    const computeBayDropPlan = (eq: FppBayEquipEntry) => {
      const fpp = fppCamRef.current;
      const curPosture: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
      const headSign = -(fpp.patientEdgeSign ?? 1);
      const pfX = Math.sin(fpp.patientFacing);
      const pfZ = Math.cos(fpp.patientFacing);
      const prX = Math.cos(fpp.patientFacing);
      const prZ = -Math.sin(fpp.patientFacing);
      const dCamX = fpp.posX - fpp.patientX;
      const dCamZ = fpp.posZ - fpp.patientZ;
      const camBayX = dCamX * prX + dCamZ * prZ;
      const camBayZ = dCamX * pfX + dCamZ * pfZ;
      const bayYaw = fpp.yaw - fpp.patientFacing;
      const fwdBayX = -Math.sin(bayYaw);
      const fwdBayZ = -Math.cos(bayYaw);

      const spec = getFppEquipCarrySpec(eq.sprite);
      let rawDropX = THREE.MathUtils.clamp(camBayX + fwdBayX * Math.max(0.68, spec.holdDist), -3.0, 3.0);
      let rawDropZ = THREE.MathUtils.clamp(camBayZ + fwdBayZ * Math.max(0.68, spec.holdDist), -0.95, 3.22);

      // Require the held device's drop spot to be genuinely beside the bed/patient before allowing bedside attachment
      const nearBed =
        curPosture === 'standing'
          ? Math.hypot(rawDropX, rawDropZ - 0.18) <= 0.98
          : Math.abs(rawDropX) <= 1.38 && rawDropZ >= -1.04 && rawDropZ <= 0.86;

      const cap = getFppDeviceCapability(eq.sprite);
      const rules = getPostureRulesForStation(fpp.patientStationSprite);
      const postureBlocked = Boolean(
        cap.requiredPosture && !rules.find((r) => r.id === cap.requiredPosture)?.available
      );

      let region: FppTargetRegion = cap.defaultRegion;
      let side: FppBedSide = rawDropZ >= -0.24 ? 'front' : 'back';
      let finalX = rawDropX;
      let finalY = eq.sprite === 'cpm_device' ? 0.02 : 0;
      let finalZ = rawDropZ;
      let finalRotY = bayYaw + Math.PI;

      if (nearBed && !postureBlocked) {
        const effPosture = cap.requiredPosture ?? curPosture;
        if (eq.sprite === 'cpm_device' || eq.sprite === 'balance_trainer') {
          region = 'knee';
        } else if (eq.sprite === 'hand_rehab_table') {
          region = 'lumbar';
        } else if (effPosture === 'standing') {
          region = fpp.pitch > -0.05 ? 'cervical' : fpp.pitch < -0.21 ? 'knee' : 'lumbar';
        } else if (effPosture === 'sitting') {
          region =
            Math.abs(camBayX) > 0.45
              ? 'shoulder'
              : fpp.pitch > -0.04
                ? 'cervical'
                : fpp.pitch < -0.22
                  ? 'knee'
                  : 'lumbar';
        } else {
          const along = rawDropX * headSign;
          if (along > 0.28) region = 'cervical';
          else if (along > 0.06) region = 'shoulder';
          else if (along > -0.20) region = 'lumbar';
          else region = 'knee';
        }

        if (eq.sprite === 'cpm_device') {
          finalX = -headSign * 0.28;
          finalY = 0;
          finalZ = -0.24;
          finalRotY = headSign < 0 ? 0 : Math.PI;
        } else if (eq.sprite === 'hand_rehab_table') {
          finalX = 0;
          finalY = 0;
          finalZ = 0.40;
          finalRotY = Math.PI;
        } else if (eq.sprite === 'balance_trainer') {
          finalX = 0;
          finalY = 0;
          finalZ = 0.54;
          finalRotY = Math.PI;
        } else {
          // Keep right where player rolled it beside the bed, clamped cleanly outside bed mattress box
          const bHalfW = 1.06;
          const bMinZ = -0.78;
          const bMaxZ = effPosture === 'standing' ? 0.58 : 0.44;
          if (Math.abs(rawDropX) < bHalfW && rawDropZ > bMinZ && rawDropZ < bMaxZ) {
            const pL = Math.abs(rawDropX + bHalfW);
            const pR = Math.abs(bHalfW - rawDropX);
            const pF = Math.abs(bMaxZ - rawDropZ);
            const pB = Math.abs(rawDropZ - bMinZ);
            const m = Math.min(pL, pR, pF, pB);
            if (m === pF) finalZ = bMaxZ;
            else if (m === pB) finalZ = bMinZ;
            else if (m === pL) finalX = -bHalfW;
            else finalX = bHalfW;
          }
          side = finalZ >= -0.24 ? 'front' : 'back';
          const dxP = camBayX - finalX;
          const dzP = camBayZ - finalZ;
          finalRotY = Math.hypot(dxP, dzP) > 0.08 ? Math.atan2(dxP, dzP) : bayYaw + Math.PI;
        }
      } else {
        // Placing freely anywhere in the room (not colliding inside bed core)
        const bHalfW = 1.04;
        const bMinZ = -0.72;
        const bMaxZ = curPosture === 'standing' ? 0.62 : 0.44;
        if (Math.abs(finalX) < bHalfW && finalZ > bMinZ && finalZ < bMaxZ) {
          const pL = Math.abs(finalX + bHalfW);
          const pR = Math.abs(bHalfW - finalX);
          const pF = Math.abs(bMaxZ - finalZ);
          const pB = Math.abs(finalZ - bMinZ);
          const m = Math.min(pL, pR, pF, pB);
          if (m === pF) finalZ = bMaxZ;
          else if (m === pB) finalZ = bMinZ;
          else if (m === pL) finalX = -bHalfW;
          else finalX = bHalfW;
        }
        const dxP = camBayX - finalX;
        const dzP = camBayZ - finalZ;
        finalRotY = Math.hypot(dxP, dzP) > 0.08 ? Math.atan2(dxP, dzP) : bayYaw + Math.PI;
      }

      return {
        nearBed: nearBed && !postureBlocked,
        rawNearBed: nearBed,
        postureBlocked,
        region,
        side,
        finalX,
        finalY,
        finalZ,
        finalRotY,
        requiredPosture: cap.requiredPosture,
      };
    };

    const buildActiveDevicePayload = (
      entry: FppBayEquipEntry,
      screenTapped = false
    ): FppActiveDeviceState => {
      const fpp = fppCamRef.current;
      const effYaw =
        fpp.focusBlend > 0.3
          ? Math.atan2(-(fpp.focusTargetX - fpp.focusPosX), -(fpp.focusTargetZ - fpp.focusPosZ))
          : fpp.yaw;
      const visualRightSign: 1 | -1 = Math.cos(effYaw - fpp.patientFacing) >= 0 ? 1 : -1;
      return {
        instanceId: entry.instanceId,
        catalogId: entry.catalogId,
        sprite: entry.sprite,
        nameEn: entry.nameEn,
        nameAr: entry.nameAr,
        region: entry.bedRegion,
        side: entry.bedSide,
        closeRange: entry.closeRange,
        isRunning: entry.isRunning,
        placementMode: entry.mode === 'placed_bed' ? 'bed' : 'room',
        hasScreen: hasDeviceInteractiveScreen(entry.sprite),
        screenTapped,
        supportsProbes: hasDeviceProbes(entry.sprite),
        probeAnchors: cloneProbeAnchors(entry.probeAnchors),
        selectedProbeId: entry.selectedProbeId,
        visualRightSign,
        irIntensity: entry.irIntensity,
        irHeightOffset: entry.irHeightOffset,
        irLateralOffset: entry.irLateralOffset,
        irDistance: entry.irDistance,
        deviceParams: { ...entry.deviceParams },
      };
    };

    const buildMagnetoStationPayload = (screenTapped = false): FppActiveDeviceState | null => {
      if (!fppStationMagState.stationId) return null;
      const fpp = fppCamRef.current;
      const effYaw =
        fpp.focusBlend > 0.3
          ? Math.atan2(-(fpp.focusTargetX - fpp.focusPosX), -(fpp.focusTargetZ - fpp.focusPosZ))
          : fpp.yaw;
      const visualRightSign: 1 | -1 = Math.cos(effYaw - fpp.patientFacing) >= 0 ? 1 : -1;
      return {
        instanceId: fppStationMagState.stationId,
        catalogId: fppStationMagState.catalogId,
        sprite: 'magnetotherapy',
        nameEn: fppStationMagState.nameEn,
        nameAr: fppStationMagState.nameAr,
        region: 'lumbar',
        side: 'front',
        closeRange: true,
        isRunning: fppStationMagState.isRunning,
        placementMode: 'bed',
        hasScreen: true,
        screenTapped,
        supportsProbes: false,
        probeAnchors: [],
        selectedProbeId: null,
        visualRightSign,
        irIntensity: 0.85,
        irHeightOffset: 0,
        irLateralOffset: 0,
        irDistance: 0.55,
        deviceParams: { ...fppStationMagState.deviceParams },
      };
    };

    const buildTiltStationPayload = (screenTapped = false): FppActiveDeviceState | null => {
      if (!fppStationTiltState.stationId) return null;
      const fpp = fppCamRef.current;
      const effYaw =
        fpp.focusBlend > 0.3
          ? Math.atan2(-(fpp.focusTargetX - fpp.focusPosX), -(fpp.focusTargetZ - fpp.focusPosZ))
          : fpp.yaw;
      const visualRightSign: 1 | -1 = Math.cos(effYaw - fpp.patientFacing) >= 0 ? 1 : -1;
      const stEntry = itemMeshes.get(fppStationTiltState.stationId);
      const ttRig = stEntry?.mesh.userData.tiltTableRig as TiltTableRigMeta | undefined;
      const liveDeg = Math.round(
        ttRig ? ttRig.currentDeg : fppStationTiltState.deviceParams.currentTiltDeg ?? 0
      );
      fppStationTiltState.deviceParams.currentTiltDeg = liveDeg;
      return {
        instanceId: fppStationTiltState.stationId,
        catalogId: fppStationTiltState.catalogId,
        sprite: 'tilt_table',
        nameEn: fppStationTiltState.nameEn,
        nameAr: fppStationTiltState.nameAr,
        region: 'lumbar',
        side: 'front',
        closeRange: true,
        isRunning: fppStationTiltState.isRunning,
        placementMode: 'bed',
        hasScreen: true,
        screenTapped,
        supportsProbes: false,
        probeAnchors: [],
        selectedProbeId: null,
        visualRightSign,
        irIntensity: 0.85,
        irHeightOffset: 0,
        irLateralOffset: 0,
        irDistance: 0.55,
        deviceParams: { ...fppStationTiltState.deviceParams },
      };
    };

    const buildGymStationPayload = (screenTapped = false): FppActiveDeviceState | null => {
      if (!fppStationGymState.stationId) return null;
      const fpp = fppCamRef.current;
      const effYaw =
        fpp.focusBlend > 0.3
          ? Math.atan2(-(fpp.focusTargetX - fpp.focusPosX), -(fpp.focusTargetZ - fpp.focusPosZ))
          : fpp.yaw;
      const visualRightSign: 1 | -1 = Math.cos(effYaw - fpp.patientFacing) >= 0 ? 1 : -1;
      return {
        instanceId: fppStationGymState.stationId,
        catalogId: fppStationGymState.catalogId,
        sprite: fppStationGymState.sprite,
        nameEn: fppStationGymState.nameEn,
        nameAr: fppStationGymState.nameAr,
        region: fppStationGymState.sprite === 'traction_table' ? 'lumbar' : 'knee',
        side: 'front',
        closeRange: true,
        isRunning: fppStationGymState.isRunning,
        placementMode: 'bed',
        hasScreen: true,
        screenTapped,
        supportsProbes: false,
        probeAnchors: [],
        selectedProbeId: null,
        visualRightSign,
        irIntensity: 0.85,
        irHeightOffset: 0,
        irLateralOffset: 0,
        irDistance: 0.55,
        deviceParams: { ...fppStationGymState.deviceParams },
      };
    };

    const openStationConsole = (deviceId: string) => {
      if (
        fppStationMagState.stationId &&
        (deviceId === fppStationMagState.stationId || deviceId === 'magnetotherapy')
      ) {
        for (const eq of fppEquipBayMap.values()) {
          eq.selectedProbeId = null;
        }
        setProbeReticlePose(null);
        fppCamRef.current.consoleTapPulse = 1.0;
        latestRef.current.onFppActiveBedDeviceChange?.(buildMagnetoStationPayload(true));
        return;
      }
      if (
        fppStationTiltState.stationId &&
        (deviceId === fppStationTiltState.stationId || deviceId === 'tilt_table')
      ) {
        for (const eq of fppEquipBayMap.values()) {
          eq.selectedProbeId = null;
        }
        setProbeReticlePose(null);
        fppCamRef.current.consoleTapPulse = 1.0;
        latestRef.current.onFppActiveBedDeviceChange?.(buildTiltStationPayload(true));
        return;
      }
      if (
        fppStationGymState.stationId &&
        (deviceId === fppStationGymState.stationId ||
          deviceId === fppStationGymState.sprite ||
          deviceId === fppStationGymState.catalogId)
      ) {
        for (const eq of fppEquipBayMap.values()) {
          eq.selectedProbeId = null;
        }
        setProbeReticlePose(null);
        fppCamRef.current.consoleTapPulse = 1.0;
        latestRef.current.onFppActiveBedDeviceChange?.(buildGymStationPayload(true));
      }
    };

    const grabFppDevice = (deviceId: string) => {
      const entry = resolveBayEntry(deviceId);
      if (!entry) return;
      const cap = getFppDeviceCapability(entry.sprite);
      if (!cap.canDeploy) return;

      const wasBed = entry.mode === 'placed_bed';

      // Return any currently held device cleanly back to standby first
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode === 'held' && eq.instanceId !== entry.instanceId) {
          eq.mode = 'standby';
          eq.activeBlend = 0;
          eq.isRunning = false;
          eq.suppressNearUntilAway = false;
          eq.selectedProbeId = null;
          eq.probeAnchors = getDefaultProbeAnchors(eq.sprite);
        }
      }

      entry.mode = 'held';
      entry.isRunning = false;
      entry.suppressNearUntilAway = false;
      entry.selectedProbeId = null;
      entry.probeAnchors = getDefaultProbeAnchors(entry.sprite);
      probeReticleHoverActive = false;
      fppProbeReticleGroup.visible = false;
      soundFx.fppEquipGrab(getFppEquipCarrySpec(entry.sprite).carryMode === 'roll');
      if (wasBed) {
        emitAttachedDevicesForActiveFpp();
      }
      const plan = computeBayDropPlan(entry);
      lastFppNearKey = '';
      latestRef.current.onFppNearbyDeviceChange?.(null);
      latestRef.current.onFppActiveBedDeviceChange?.(null);
      lastFppHeldKey = `${entry.instanceId}|${plan.nearBed ? 1 : 0}|${plan.region}|${plan.postureBlocked ? 1 : 0}`;
      latestRef.current.onFppHeldDeviceChange?.({
        instanceId: entry.instanceId,
        catalogId: entry.catalogId,
        sprite: entry.sprite,
        nameEn: entry.nameEn,
        nameAr: entry.nameAr,
        nearBed: plan.nearBed,
        nearBedRegion: plan.region,
        nearBedPostureBlocked: plan.postureBlocked,
        requiredPosture: plan.requiredPosture,
      });
    };

    const placeFppHeldDevice = () => {
      let held: FppBayEquipEntry | null = null;
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode === 'held') {
          held = eq;
          break;
        }
      }
      if (!held) return;

      const plan = computeBayDropPlan(held);
      held.placedX = plan.finalX;
      held.placedY = plan.finalY;
      held.placedZ = plan.finalZ;
      held.placedRotY = plan.finalRotY;
      held.isRunning = false;
      held.suppressNearUntilAway = true;
      held.probeAnchors = getDefaultProbeAnchors(held.sprite);
      held.selectedProbeId = null;

      if (plan.nearBed) {
        if (plan.requiredPosture && latestRef.current.fppPosture !== plan.requiredPosture) {
          latestRef.current.onFppRequirePosture?.(plan.requiredPosture);
        }
        held.mode = 'placed_bed';
        held.bedRegion = plan.region;
        held.bedSide = plan.side;
        held.closeRange = true;
        held.irHeightOffset = 0;
        held.irLateralOffset = 0;
        held.irDistance = THREE.MathUtils.clamp(
          Math.abs(plan.finalZ - (plan.side === 'front' ? 0.02 : -0.24)),
          0.42,
          0.96
        );
        if (hasDeviceProbes(held.sprite) && held.sprite !== 'infrared_lamp') {
          held.selectedProbeId = held.probeAnchors[0]?.id ?? null;
        }
      } else {
        held.mode = 'placed_room';
      }

      // Briefly guide both clinician hands to physically set down/mount the equipment cleanly
      const act = fppProbeActionRef.current;
      act.setupTimer = 0.44;
      act.setupDuration = 0.44;
      act.setupBayX = plan.finalX;
      act.setupBayY =
        held.sprite === 'cpm_device'
          ? (fppCamRef.current.patientStationSprite === 'exercise_mat' ? 0.18 : 0.62)
          : 0.68;
      act.setupBayZ = plan.finalZ;

      soundFx.fppEquipPlace(getFppEquipCarrySpec(held.sprite).carryMode === 'roll', plan.nearBed);
      emitAttachedDevicesForActiveFpp();
      lastFppHeldKey = '';
      lastFppNearKey = '';
      latestRef.current.onFppHeldDeviceChange?.(null);
      latestRef.current.onFppNearbyDeviceChange?.(null);
      if (plan.nearBed) {
        const openConsoleNow =
          !held.selectedProbeId &&
          held.sprite !== 'infrared_lamp' &&
          hasDeviceInteractiveScreen(held.sprite);
        latestRef.current.onFppActiveBedDeviceChange?.(
          buildActiveDevicePayload(held, openConsoleNow)
        );
      } else {
        latestRef.current.onFppActiveBedDeviceChange?.(null);
      }
    };

    const returnFppDevice = (deviceId: string) => {
      const entry = resolveBayEntry(deviceId);
      if (!entry) return;
      const wasHeld = entry.mode === 'held';
      const wasBed = entry.mode === 'placed_bed';
      entry.mode = 'standby';
      entry.activeBlend = 0;
      entry.isRunning = false;
      entry.suppressNearUntilAway = false;
      entry.selectedProbeId = null;
      entry.probeAnchors = getDefaultProbeAnchors(entry.sprite);
      probeReticleHoverActive = false;
      fppProbeReticleGroup.visible = false;
      soundFx.fppEquipReturn();
      if (wasBed) {
        emitAttachedDevicesForActiveFpp();
      }
      if (wasHeld) {
        lastFppHeldKey = '';
        latestRef.current.onFppHeldDeviceChange?.(null);
      }
      lastFppNearKey = '';
      const curActive = latestRef.current.fppActiveDevice;
      if (
        curActive &&
        (curActive.instanceId === entry.instanceId ||
          (!curActive.instanceId && curActive.catalogId === entry.catalogId))
      ) {
        latestRef.current.onFppActiveBedDeviceChange?.(null);
      }
    };

    const updateFppBedDevice = (next: FppActiveDeviceState) => {
      if (
        (next.sprite === 'magnetotherapy' || next.catalogId === 'magnetotherapy') &&
        fppStationMagState.stationId
      ) {
        if (next.deviceParams) {
          const prevTimerMin = fppStationMagState.deviceParams.timerMin ?? 20;
          const merged = { ...fppStationMagState.deviceParams, ...next.deviceParams };
          if (
            typeof next.deviceParams.timerMin === 'number' &&
            next.deviceParams.timerMin !== prevTimerMin &&
            next.deviceParams.timerRemainingSec === undefined &&
            !next.isRunning
          ) {
            merged.timerRemainingSec = Math.max(60, next.deviceParams.timerMin * 60);
          }
          fppStationMagState.deviceParams = merged;
        }
        const prevRunning = fppStationMagState.isRunning;
        if (next.isRunning && (fppStationMagState.deviceParams.timerRemainingSec ?? 0) <= 0) {
          fppStationMagState.deviceParams.timerRemainingSec = Math.max(
            60,
            (fppStationMagState.deviceParams.timerMin ?? 20) * 60
          );
        }
        fppStationMagState.isRunning = next.isRunning;
        if (next.isRunning && !prevRunning) {
          fppStationMagState.wasLyingWhileRunning = false;
          const curPostureNow: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
          if (curPostureNow === 'sitting' || curPostureNow === 'standing') {
            latestRef.current.onFppRequirePosture?.('supine');
          }
        }
        if (!next.isRunning) {
          fppStationMagState.wasLyingWhileRunning = false;
        }
        stationMagMap.set(fppStationMagState.stationId, {
          isRunning: fppStationMagState.isRunning,
          deviceParams: { ...fppStationMagState.deviceParams },
        });
        if (next.screenTapped || prevRunning !== fppStationMagState.isRunning) {
          fppCamRef.current.consoleTapPulse = 1.0;
        }
        if (prevRunning !== fppStationMagState.isRunning) {
          soundFx.deviceToggle(fppStationMagState.isRunning);
        }
        latestRef.current.onFppActiveBedDeviceChange?.(
          buildMagnetoStationPayload(next.screenTapped)
        );
        return;
      }

      if (
        (next.sprite === 'tilt_table' || next.catalogId === 'tilt_table') &&
        fppStationTiltState.stationId
      ) {
        if (next.deviceParams) {
          const prevTimerMin = fppStationTiltState.deviceParams.timerMin ?? 15;
          const merged = { ...fppStationTiltState.deviceParams, ...next.deviceParams };
          if (
            typeof next.deviceParams.timerMin === 'number' &&
            next.deviceParams.timerMin !== prevTimerMin &&
            next.deviceParams.timerRemainingSec === undefined &&
            !next.isRunning
          ) {
            merged.timerRemainingSec = Math.max(60, next.deviceParams.timerMin * 60);
          }
          if (typeof merged.tiltDeg === 'number') {
            merged.tiltDeg = THREE.MathUtils.clamp(Math.round(merged.tiltDeg), 0, 85);
          }
          fppStationTiltState.deviceParams = merged;
        }
        const prevRunning = fppStationTiltState.isRunning;
        if (next.isRunning && (fppStationTiltState.deviceParams.timerRemainingSec ?? 0) <= 0) {
          fppStationTiltState.deviceParams.timerRemainingSec = Math.max(
            60,
            (fppStationTiltState.deviceParams.timerMin ?? 15) * 60
          );
        }
        fppStationTiltState.isRunning = next.isRunning;
        const curPostureNow: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
        if (next.isRunning && !prevRunning) {
          fppStationTiltState.wasLyingWhileRunning = false;
          if (curPostureNow === 'sitting') {
            latestRef.current.onFppRequirePosture?.('supine');
          }
        }
        if (!next.isRunning) {
          fppStationTiltState.wasLyingWhileRunning = false;
          if (prevRunning && curPostureNow === 'standing') {
            latestRef.current.onFppRequirePosture?.('supine');
          }
        }
        stationTiltMap.set(fppStationTiltState.stationId, {
          isRunning: fppStationTiltState.isRunning,
          deviceParams: { ...fppStationTiltState.deviceParams },
        });
        if (next.screenTapped || prevRunning !== fppStationTiltState.isRunning) {
          fppCamRef.current.consoleTapPulse = 1.0;
        }
        if (prevRunning !== fppStationTiltState.isRunning) {
          soundFx.deviceToggle(fppStationTiltState.isRunning);
        }
        latestRef.current.onFppActiveBedDeviceChange?.(
          buildTiltStationPayload(next.screenTapped)
        );
        return;
      }

      if (
        fppStationGymState.stationId &&
        (next.instanceId === fppStationGymState.stationId ||
          next.sprite === fppStationGymState.sprite)
      ) {
        if (next.deviceParams) {
          const fallbackMin =
            getDefaultDeviceParams(fppStationGymState.sprite).timerMin ?? 12;
          const prevTimerMin = fppStationGymState.deviceParams.timerMin ?? fallbackMin;
          const merged = { ...fppStationGymState.deviceParams, ...next.deviceParams };
          if (
            typeof next.deviceParams.timerMin === 'number' &&
            next.deviceParams.timerMin !== prevTimerMin &&
            next.deviceParams.timerRemainingSec === undefined &&
            !next.isRunning
          ) {
            merged.timerRemainingSec = Math.max(60, next.deviceParams.timerMin * 60);
          }
          if (typeof merged.tensionKg === 'number') {
            merged.tensionKg = THREE.MathUtils.clamp(Math.round(merged.tensionKg), 5, 45);
          }
          if (typeof merged.rpm === 'number') {
            merged.rpm = THREE.MathUtils.clamp(Math.round(merged.rpm), 25, 95);
          }
          if (typeof merged.resistance === 'number') {
            merged.resistance = THREE.MathUtils.clamp(Math.round(merged.resistance), 1, 10);
          }
          if (typeof merged.speed === 'number') {
            merged.speed = Number(THREE.MathUtils.clamp(merged.speed, 0.5, 8.0).toFixed(1));
          }
          if (typeof merged.inclinePct === 'number') {
            merged.inclinePct = THREE.MathUtils.clamp(Math.round(merged.inclinePct), 0, 12);
          }
          if (typeof merged.barHeightCm === 'number') {
            merged.barHeightCm = THREE.MathUtils.clamp(Math.round(merged.barHeightCm), 70, 105);
          }
          if (typeof merged.weightKg === 'number') {
            merged.weightKg = Number(THREE.MathUtils.clamp(merged.weightKg, 2.5, 20).toFixed(1));
          }
          if (typeof merged.intensity === 'number') {
            merged.intensity = THREE.MathUtils.clamp(Math.round(merged.intensity), 1, 5);
          }
          fppStationGymState.deviceParams = merged;
        }
        const prevRunning = fppStationGymState.isRunning;
        const fallbackMin =
          getDefaultDeviceParams(fppStationGymState.sprite).timerMin ?? 12;
        if (next.isRunning && (fppStationGymState.deviceParams.timerRemainingSec ?? 0) <= 0) {
          fppStationGymState.deviceParams.timerRemainingSec = Math.max(
            60,
            (fppStationGymState.deviceParams.timerMin ?? fallbackMin) * 60
          );
        }
        fppStationGymState.isRunning = next.isRunning;
        if (next.isRunning && !prevRunning) {
          fppStationGymState.wasActiveWhileRunning = false;
          if (fppStationGymState.sprite === 'traction_table') {
            const curPostureNow: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
            if (curPostureNow === 'sitting' || curPostureNow === 'standing') {
              latestRef.current.onFppRequirePosture?.('supine');
            }
          }
        }
        if (!next.isRunning) {
          fppStationGymState.wasActiveWhileRunning = false;
        }
        stationGymMap.set(fppStationGymState.stationId, {
          isRunning: fppStationGymState.isRunning,
          deviceParams: { ...fppStationGymState.deviceParams },
        });
        if (next.screenTapped || prevRunning !== fppStationGymState.isRunning) {
          fppCamRef.current.consoleTapPulse = 1.0;
        }
        if (prevRunning !== fppStationGymState.isRunning) {
          soundFx.deviceToggle(fppStationGymState.isRunning);
        }
        latestRef.current.onFppActiveBedDeviceChange?.(
          buildGymStationPayload(next.screenTapped)
        );
        return;
      }

      const entry = next.instanceId
        ? fppEquipBayMap.get(next.instanceId) ?? resolveBayEntry(next.catalogId)
        : resolveBayEntry(next.catalogId);
      if (!entry) return;

      // Clear selected probe highlight on any other device when updating/selecting on this device
      if (next.selectedProbeId) {
        for (const other of fppEquipBayMap.values()) {
          if (other.instanceId !== entry.instanceId) {
            other.selectedProbeId = null;
          }
        }
      }

      const prevIrDist = entry.irDistance;
      const prevIrLat = entry.irLateralOffset;
      const prevIrHeight = entry.irHeightOffset;
      const nextIrDist =
        typeof next.irDistance === 'number'
          ? THREE.MathUtils.clamp(next.irDistance, 0.36, 1.05)
          : entry.irDistance;
      const nextIrLat =
        typeof next.irLateralOffset === 'number'
          ? THREE.MathUtils.clamp(next.irLateralOffset, -0.90, 0.90)
          : entry.irLateralOffset;
      const nextIrHeight =
        typeof next.irHeightOffset === 'number'
          ? THREE.MathUtils.clamp(next.irHeightOffset, -0.32, 0.44)
          : entry.irHeightOffset;

      entry.closeRange = next.closeRange;
      if (typeof next.irIntensity === 'number') {
        entry.irIntensity = THREE.MathUtils.clamp(next.irIntensity, 0.1, 1.0);
      }
      entry.irHeightOffset = nextIrHeight;
      entry.irLateralOffset = nextIrLat;
      entry.irDistance = nextIrDist;

      // Smoothly update Infrared lamp radial stand distance & reset fixed point aim if steered by joystick
      if (entry.sprite === 'infrared_lamp' && entry.mode === 'placed_bed') {
        const curPosture: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
        const dDist = nextIrDist - prevIrDist;
        const steeredByStick =
          Math.abs(nextIrLat - prevIrLat) > 0.001 || Math.abs(nextIrHeight - prevIrHeight) > 0.001;
        if (steeredByStick && entry.probeAnchors[0]?.placed) {
          entry.probeAnchors = entry.probeAnchors.map((p) => ({ ...p, placed: false }));
        }
        if (Math.abs(dDist) > 0.001) {
          const signZ = entry.placedZ >= -0.24 ? 1 : -1;
          const baseZ = curPosture === 'standing' ? 0.18 : entry.placedZ >= -0.24 ? 0.02 : -0.24;
          entry.placedZ = THREE.MathUtils.clamp(baseZ + signZ * nextIrDist, -1.35, 1.45);
          soundFx.fppEquipAdjust(performance.now() * 0.001);
        }
        if (steeredByStick) {
          soundFx.fppEquipAdjust(performance.now() * 0.001);
        }
      }

      if (next.deviceParams) {
        const prevTimerMin = entry.deviceParams.timerMin ?? 15;
        const merged = { ...entry.deviceParams, ...next.deviceParams };
        if (
          typeof next.deviceParams.timerMin === 'number' &&
          next.deviceParams.timerMin !== prevTimerMin &&
          next.deviceParams.timerRemainingSec === undefined &&
          !next.isRunning
        ) {
          merged.timerRemainingSec = Math.max(60, next.deviceParams.timerMin * 60);
        }
        entry.deviceParams = merged;
      }

      if (entry.mode !== 'placed_bed') {
        entry.isRunning = false;
        entry.selectedProbeId = null;
        probeReticleHoverActive = false;
        fppProbeReticleGroup.visible = false;
        latestRef.current.onFppActiveBedDeviceChange?.(
          buildActiveDevicePayload(entry, false)
        );
        return;
      }

      const prevRunning = entry.isRunning;
      const incomingAnchors = next.probeAnchors ?? entry.probeAnchors;
      const hasAnyProbePlaced = incomingAnchors.some((a) => a.placed);

      if (next.isRunning && isContinuousHandheldDevice(entry.sprite) && !hasAnyProbePlaced) {
        if (next.probeAnchors) {
          entry.probeAnchors = cloneProbeAnchors(next.probeAnchors);
        }
        entry.isRunning = false;
        entry.selectedProbeId = entry.probeAnchors[0]?.id ?? 'head';
        emitAttachedDevicesForActiveFpp();
        latestRef.current.onFppActiveBedDeviceChange?.(
          buildActiveDevicePayload(entry, false)
        );
        return;
      }

      if (next.isRunning && (entry.deviceParams.timerRemainingSec ?? 0) <= 0) {
        entry.deviceParams.timerRemainingSec = Math.max(60, (entry.deviceParams.timerMin ?? 15) * 60);
      }
      entry.isRunning = next.isRunning;

      if (next.probeAnchors) {
        entry.probeAnchors = cloneProbeAnchors(next.probeAnchors);
      }
      if (next.selectedProbeId !== undefined) {
        entry.selectedProbeId = next.selectedProbeId;
      }
      if (!entry.selectedProbeId) {
        probeReticleHoverActive = false;
        fppProbeReticleGroup.visible = false;
      }

      if (next.screenTapped || prevRunning !== entry.isRunning) {
        fppCamRef.current.consoleTapPulse = 1.0;
      }
      if (prevRunning !== entry.isRunning) {
        soundFx.deviceToggle(entry.isRunning);
      }

      emitAttachedDevicesForActiveFpp();
      latestRef.current.onFppActiveBedDeviceChange?.(
        buildActiveDevicePayload(entry, next.screenTapped)
      );
    };

    const triggerFppHandshake = () => {
      const fpp = fppCamRef.current;
      const curPosture: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
      if (!fpp.activeId || (curPosture !== 'sitting' && curPosture !== 'standing')) return;
      if (fpp.handshakeTimer > 0) return;
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode === 'held') return;
      }
      if (latestRef.current.fppActiveDevice) return;
      fpp.handshakeTimer = 0.001;
      if (lastFppHandshakeReady) {
        lastFppHandshakeReady = false;
        latestRef.current.onFppHandshakeReadyChange?.(false);
      }
    };

    const fppHands = createFppClinicianHands3D(textures, latestRef.current.playerProfile);
    camera.add(fppHands.group);
    fppBackdrop.group.visible = false;
    fppHands.group.visible = false;

    // Pre-allocated PointLight Pool (wall-wash & lamp halos illuminate secondary fixtures at 0 shader cost)
    const SMART_LIGHT_POOL_SIZE = isSoftwareGl ? 2 : isMobileGpu ? 2 : 4;
    // Grab3D characters use lightweight contact shadows, so static building/furniture shadow maps don't need 16Hz updates
    const baseShadowIntervalMs = isLowMemMobile ? 320 : isMobileGpu ? 240 : 120;
    let shadowIntervalMs = baseShadowIntervalMs;
    const smartLightPool: THREE.PointLight[] = [];
    for (let i = 0; i < SMART_LIGHT_POOL_SIZE; i++) {
      const pl = new THREE.PointLight(0xffdfb0, 0, 14, 1.0);
      pl.castShadow = false;
      pl.visible = false;
      pl.position.set(14, 2.2, 14);
      lightsLayer.add(pl);
      smartLightPool.push(pl);
    }

    let worldHandle: ClinicWorldHandle | null = null;
    const itemMeshes = new Map<string, { sig: string; mesh: THREE.Group }>();
    const coolerReturnUntil = new Map<string, number>();
    const patientRigs = new Map<
      string,
      {
        rig: HumanoidRig;
        visX: number;
        visZ: number;
        leadX: number;
        leadZ: number;
        lastLogicalX: number;
        lastLogicalZ: number;
        groundY: number;
        stairClimb: number;
        vx: number;
        vz: number;
        walkPhase: number;
        walkBlend: number;
        sitBlend: number;
        lieBlend: number;
        bodyRoll: number;
        proneBlend: number;
        rightSideBlend: number;
        leftSideBlend: number;
        doorPush: number;
        facingRad: number;
        turnLean: number;
        actorSeed: number;
        bedStationId?: string;
        bedPhase?: 'to_edge' | 'sit_edge' | 'reclining' | 'lying' | 'stand_beside';
        bedTimer?: number;
        bedArriveTimer?: number;
        bedEdgeSign?: 1 | -1;
        bedRollSign?: 1 | -1;
        bedStartX?: number;
        bedStartZ?: number;
        lastSeatItemId?: string;
        lastSeatX?: number;
        lastSeatZ?: number;
        lastSeatHeight?: number;
        lastBedStationId?: string;
        lastBedHeight?: number;
        lastBedLyingHeight?: number;
        lastBedZOffset?: number;
        lastBedHeadLimitX?: number;
        lastBedFootLimitX?: number;
        lastBedPillowX?: number;
        lastBedTiltPitch?: number;
        lastBedEdgeX?: number;
        lastBedEdgeZ?: number;
        lastBedEdgeFacing?: number;
      }
    >();
    const staffRigs = new Map<
      string,
      {
        rig: HumanoidRig;
        appearanceKey?: string;
        gx: number;
        gy: number;
        visX: number;
        visZ: number;
        groundY: number;
        stairClimb: number;
        vx: number;
        vz: number;
        path: Array<{ x: number; y: number }>;
        pauseTimer: number;
        stuckTimer: number;
        walkPhase: number;
        walkBlend: number;
        sitBlend: number;
        doorPush: number;
        facingRad: number;
        turnLean: number;
        ignoreItemId?: string;
        actorSeed: number;
        losTimer?: number;
        recMode?:
          | 'desk'
          | 'leaving_seat'
          | 'to_cabinet'
          | 'at_cabinet'
          | 'to_cooler'
          | 'drinking'
          | 'to_desk'
          | 'placing_file';
        recPurpose?: 'cooler' | 'cabinet';
        recStateTimer?: number;
        recDrinkTimer?: number;
        recCabinetTimer?: number;
        recPlaceTimer?: number;
        recGreetTimer?: number;
        recGreetPatientId?: string;
        recCoolerId?: string;
        recCoolerFacing?: number;
        recCabinetId?: string;
        recCabinetFacing?: number;
        recTargetPatientId?: string;
        recHoldingFile?: boolean;
        recDeskFileTimer?: number;
        recHandledPatients?: Set<string>;
        recDeskApproachX?: number;
        recDeskApproachY?: number;
        recActivityTimer?: number;
        recSeatedActivity?: 'typing' | 'writing' | 'glance' | 'rest';
      }
    >();

    const walkerFootprints = new Map<string, { w: number; d: number }>();
    CATALOG_ITEMS.forEach((c) => walkerFootprints.set(c.id, { w: c.width, d: c.depth }));

    let cachedObstacleSig = '';
    let walkerObstacles: ObstacleBox[] = [];
    const getWalkerObstacles = (
      curRooms: ClinicRoom[],
      curItems: PlacedItem[],
      curRemovedTrees: string[] = []
    ): { obstacles: ObstacleBox[]; changed: boolean } => {
      const sig =
        curRooms.map((r) => `${r.id}:${r.unlocked ? 1 : 0}`).join('|') +
        '#' +
        curItems.map((it) => `${it.instanceId}:${it.gridX},${it.gridY},${it.rotation}`).join('|') +
        '#' +
        curRemovedTrees.join(',');
      if (sig !== cachedObstacleSig) {
        cachedObstacleSig = sig;
        walkerObstacles = buildObstacleBoxes(curRooms, curItems, walkerFootprints, curRemovedTrees);
        return { obstacles: walkerObstacles, changed: true };
      }
      return { obstacles: walkerObstacles, changed: false };
    };

    let draftMeshSig = '';
    let draftGhost: THREE.Group | null = null;
    const draftPadMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const draftPadMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.025, 1), draftPadMat);
    draftPadMesh.visible = false;
    draftLayer.add(draftPadMesh);

    let nightBlend = latestRef.current.lightingMode === 'night' ? 1 : 0;
    let lastNightBlend = -1;
    let atmoDirty = true;
    let wasNightActive = nightBlend > 0.005;
    let lastNightScanMs = -1000;
    let cachedNightCamX = -999;
    let cachedNightCamZ = -999;
    let cachedNightCounts = -1;
    const _dayTop = new THREE.Color(0x4e8ed4);
    const _nightTop = new THREE.Color(0x0c1b3a);
    const _dayHor = new THREE.Color(0xe9d3b4);
    const _nightHor = new THREE.Color(0x16294a);
    const _duskHor = new THREE.Color(0xe8a16f);
    const _daySun = new THREE.Color(0xfff5e4);
    const _moonSun = new THREE.Color(0xb8d4ff);
    const _duskSun = new THREE.Color(0xffbc84);
    const _dayHemiSky = new THREE.Color(0xdbeeff);
    const _nightHemiSky = new THREE.Color(0x4a76bf);
    const _dayHemiGround = new THREE.Color(0xc9ae86);
    const _nightHemiGround = new THREE.Color(0x27394f);
    const _dayFill = new THREE.Color(0xc8e1fb);
    const _nightFill = new THREE.Color(0x4a70b0);
    const _dayFog = new THREE.Color(0xeadac2);
    const _nightFog = new THREE.Color(0x1c3258);
    const _lightWorldPos = new THREE.Vector3();
    const _tmpLightColor = new THREE.Color();

    interface LightTarget {
      x: number;
      y: number;
      z: number;
      color: number;
      intensity: number;
      distance: number;
      decay: number;
    }

    const _roomTargetPool: LightTarget[] = Array.from({ length: 16 }, () => ({
      x: 0, y: 0, z: 0, color: 0, intensity: 0, distance: 0, decay: 1,
    }));
    const _lampTargetPool: Array<{ score: number; target: LightTarget }> = Array.from(
      { length: 48 },
      () => ({
        score: 0,
        target: { x: 0, y: 0, z: 0, color: 0, intensity: 0, distance: 0, decay: 1 },
      })
    );
    const _roomTargetsScratch: LightTarget[] = [];
    const _lampTargetsScratch: Array<{ score: number; target: LightTarget }> = [];
    const _selectedTargetsScratch: LightTarget[] = [];

    const pushRoomTarget = (
      x: number,
      y: number,
      z: number,
      color: number,
      intensity: number,
      distance: number,
      decay: number
    ) => {
      const idx = _roomTargetsScratch.length;
      if (idx >= _roomTargetPool.length) {
        _roomTargetPool.push({ x, y, z, color, intensity, distance, decay });
      } else {
        const slot = _roomTargetPool[idx];
        slot.x = x;
        slot.y = y;
        slot.z = z;
        slot.color = color;
        slot.intensity = intensity;
        slot.distance = distance;
        slot.decay = decay;
      }
      _roomTargetsScratch.push(_roomTargetPool[idx]);
    };

    const pushLampTarget = (
      score: number,
      x: number,
      y: number,
      z: number,
      color: number,
      intensity: number,
      distance: number,
      decay: number
    ) => {
      const idx = _lampTargetsScratch.length;
      if (idx >= _lampTargetPool.length) {
        _lampTargetPool.push({
          score,
          target: { x, y, z, color, intensity, distance, decay },
        });
      } else {
        const slot = _lampTargetPool[idx];
        slot.score = score;
        slot.target.x = x;
        slot.target.y = y;
        slot.target.z = z;
        slot.target.color = color;
        slot.target.intensity = intensity;
        slot.target.distance = distance;
        slot.target.decay = decay;
      }
      _lampTargetsScratch.push(_lampTargetPool[idx]);
    };

    const updateAtmosphereAndLights = (timeSec: number, dt: number) => {
      const targetNight = latestRef.current.lightingMode === 'night' ? 1 : 0;
      nightBlend = THREE.MathUtils.damp(nightBlend, targetNight, 4.2, dt);

      if (worldHandle) {
        worldHandle.skyUniforms.uTime.value = timeSec;
      }

      const blendChanged = Math.abs(nightBlend - lastNightBlend) > 1e-4;
      if (atmoDirty || blendChanged) {
        lastNightBlend = nightBlend;
        shadowsDirty = true;
        const duskFactor = Math.sin(nightBlend * Math.PI);

        sunLight.color.copy(_daySun).lerp(_moonSun, nightBlend).lerp(_duskSun, duskFactor * 0.42);
        sunLight.intensity = THREE.MathUtils.lerp(1.95, 0.85, nightBlend);
        sunLight.position.set(
          THREE.MathUtils.lerp(28, -22, nightBlend),
          THREE.MathUtils.lerp(29, 26, nightBlend),
          THREE.MathUtils.lerp(17, -18, nightBlend)
        );

        hemi.color.copy(_dayHemiSky).lerp(_nightHemiSky, nightBlend);
        hemi.groundColor.copy(_dayHemiGround).lerp(_nightHemiGround, nightBlend);
        hemi.intensity = THREE.MathUtils.lerp(0.68, 0.56, nightBlend);

        fillLight.color.copy(_dayFill).lerp(_nightFill, nightBlend);
        fillLight.intensity = THREE.MathUtils.lerp(0.52, 0.38, nightBlend);

        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(_dayFog).lerp(_nightFog, nightBlend).lerp(_duskHor, duskFactor * 0.35);
          scene.fog.density = THREE.MathUtils.lerp(0.00032, 0.0014, nightBlend);
        }

        scene.environmentIntensity = THREE.MathUtils.lerp(0.62, 0.42, nightBlend);
        renderer.toneMappingExposure = THREE.MathUtils.lerp(1.08, 1.14, nightBlend);

        if (worldHandle) {
          worldHandle.skyUniforms.uTopColor.value.copy(_dayTop).lerp(_nightTop, nightBlend);
          worldHandle.skyUniforms.uHorizonColor.value
            .copy(_dayHor)
            .lerp(_nightHor, nightBlend)
            .lerp(_duskHor, duskFactor * 0.42);
          worldHandle.skyUniforms.uNightFactor.value = nightBlend;

          worldHandle.villaWinMat.emissiveIntensity = 0.08 + nightBlend * 1.65;
          worldHandle.interiorCoveMat.emissiveIntensity = 0.22 + nightBlend * 1.15;
          worldHandle.entranceSconceMat.emissiveIntensity = 0.1 + nightBlend * 1.55;
          worldHandle.facadeSignMat.emissiveIntensity = 0.56 + nightBlend * 1.15;
          worldHandle.pillarLanternMat.emissiveIntensity = 0.1 + nightBlend * 0.85;
        }
      }

      if (nightBlend <= 0.005) {
        if (wasNightActive || atmoDirty) {
          if (worldHandle) {
            for (const roomMat of worldHandle.roomLightMats.values()) {
              roomMat.emissiveIntensity = 0.04;
            }
            for (const washMat of worldHandle.roomWashMats.values()) {
              washMat.opacity = 0;
            }
            for (const poolMat of worldHandle.roomPoolMats.values()) {
              poolMat.opacity = 0;
            }
          }
          for (const entry of itemMeshes.values()) {
            const meta = entry.mesh.userData.smartLight as SmartLightMeta | undefined;
            if (!meta) continue;
            const dayGlow =
              meta.kind === 'street_lamp' || meta.kind === 'garden_lamp'
                ? 0.08
                : meta.kind === 'indoor_lamp' || meta.kind === 'wall_lamp'
                  ? 0.06
                  : 0.1;
            for (const mat of meta.emissiveMats) {
              mat.emissiveIntensity = dayGlow;
            }
            if (meta.softEmissiveMats) {
              for (const mat of meta.softEmissiveMats) {
                mat.emissiveIntensity = 0.22;
              }
            }
            if (meta.haloMats) {
              for (let hi = 0; hi < meta.haloMats.length; hi++) {
                meta.haloMats[hi].opacity = 0;
              }
            }
          }
          let anyLightLit = false;
          for (let i = 0; i < smartLightPool.length; i++) {
            const pl = smartLightPool[i];
            if (pl.intensity > 0.002) {
              pl.intensity = THREE.MathUtils.damp(pl.intensity, 0, 8.5, dt);
              anyLightLit = true;
            } else {
              pl.intensity = 0;
            }
          }
          wasNightActive = anyLightLit;
          if (!latestRef.current.firstPersonPatientId) {
            lightsLayer.visible = anyLightLit;
          }
        }
        atmoDirty = false;
        return;
      }

      const curRooms = latestRef.current.rooms;
      const curPatients = latestRef.current.patients;
      const curStaff = latestRef.current.staff;
      const camCx = camStateRef.current.curX;
      const camCz = camStateRef.current.curZ;
      const nightCountsSig =
        curRooms.length * 10000 + curPatients.length * 100 + curStaff.length + itemMeshes.size * 1000000;
      const nowAtmoMs = timeSec * 1000;
      const needsNightRescan =
        atmoDirty ||
        blendChanged ||
        !wasNightActive ||
        nowAtmoMs - lastNightScanMs >= 220 ||
        Math.abs(camCx - cachedNightCamX) > 0.65 ||
        Math.abs(camCz - cachedNightCamZ) > 0.65 ||
        nightCountsSig !== cachedNightCounts;

      wasNightActive = true;
      lightsLayer.visible = true;
      atmoDirty = false;

      if (needsNightRescan) {
        lastNightScanMs = nowAtmoMs;
        cachedNightCamX = camCx;
        cachedNightCamZ = camCz;
        cachedNightCounts = nightCountsSig;
        _roomTargetsScratch.length = 0;
        _lampTargetsScratch.length = 0;

        // 1. Smart side-wall sconce illumination:
        //    - Occupied rooms illuminate warmly right from their side wall sconces (1 PointLight + additive wall/floor wash)
        //    - Empty unlocked rooms glow softly via 0-shader-cost wall-wash & floor-spill halos (saves mobile GPU!)
        //    - Locked rooms stay off
        for (const room of curRooms) {
          const roomMat = worldHandle?.roomLightMats.get(room.id);
          const washMat = worldHandle?.roomWashMats.get(room.id);
          const poolMat = worldHandle?.roomPoolMats.get(room.id);
          if (!room.unlocked) {
            if (roomMat) roomMat.emissiveIntensity = 0;
            if (washMat) washMat.opacity = 0;
            if (poolMat) poolMat.opacity = 0;
            continue;
          }

          const occupiedByPatient = curPatients.some(
            (pt) =>
              pt.state !== 'treated_leaving' &&
              pt.gridX + 0.5 >= room.minX - 0.3 &&
              pt.gridX + 0.5 <= room.maxX + 1.3 &&
              pt.gridY + 0.5 >= room.minY - 0.3 &&
              pt.gridY + 0.5 <= room.maxY + 1.3
          );
          const occupiedByStaff =
            curStaff.some((st) => {
              if (!st.hired) return false;
              const rigEntry = staffRigs.get(st.id);
              const sx = rigEntry ? rigEntry.gx + 0.5 : st.gridX + 0.5;
              const sz = rigEntry ? rigEntry.gy + 0.5 : st.gridY + 0.5;
              return (
                sx >= room.minX - 0.3 &&
                sx <= room.maxX + 1.3 &&
                sz >= room.minY - 0.3 &&
                sz <= room.maxY + 1.3
              );
            }) ||
            (() => {
              const pRig = staffRigs.get('player_main');
              if (!pRig) return false;
              const sx = pRig.gx + 0.5;
              const sz = pRig.gy + 0.5;
              return (
                sx >= room.minX - 0.3 &&
                sx <= room.maxX + 1.3 &&
                sz >= room.minY - 0.3 &&
                sz <= room.maxY + 1.3
              );
            })();
          const isOccupied = occupiedByPatient || occupiedByStaff;

          if (roomMat) {
            roomMat.emissiveIntensity = (isOccupied ? 2.05 : 0.72) * nightBlend;
          }
          if (washMat) {
            washMat.color.setHex(isOccupied ? 0xffd79e : 0xbddcff);
            washMat.opacity = (isOccupied ? 0.48 : 0.3) * nightBlend;
          }
          if (poolMat) {
            poolMat.color.setHex(isOccupied ? 0xffd79e : 0xbddcff);
            poolMat.opacity = (isOccupied ? 0.34 : 0.22) * nightBlend;
          }

          if (isOccupied) {
            const anchor = worldHandle?.roomSconceAnchors.get(room.id);
            pushRoomTarget(
              anchor ? anchor.x : room.minX + 1.2,
              anchor ? anchor.y : 2.1,
              anchor ? anchor.z : (room.minY + room.maxY + 1) / 2,
              0xfff2d8,
              14.5 * nightBlend,
              16.5,
              0.95
            );
          }
        }

        // 2. Architectural entrance canopy sconce illuminating the courtyard steps & facade
        pushRoomTarget(
          22.45,
          2.85 + CLINIC_FLOOR_ELEV,
          15.0,
          0xffd796,
          4.8 * nightBlend,
          10.0,
          1.05
        );

        // 3. Player-purchased indoor & outdoor smart lamps (100% get emissive + baked additive floor/wall halos; closest get PBR PointLights)
        for (const entry of itemMeshes.values()) {
          if (!entry.mesh.visible) continue;
          const meta = entry.mesh.userData.smartLight as SmartLightMeta | undefined;
          if (!meta) continue;

          const matGlow =
            meta.kind === 'street_lamp'
              ? 0.08 + nightBlend * 2.2
              : meta.kind === 'garden_lamp'
                ? 0.08 + nightBlend * 1.95
                : meta.kind === 'indoor_lamp' || meta.kind === 'wall_lamp'
                  ? 0.06 + nightBlend * 1.85
                  : 0.1 + nightBlend * 1.65;
          for (const mat of meta.emissiveMats) {
            mat.emissiveIntensity = matGlow;
          }
          if (meta.softEmissiveMats) {
            const softGlow = 0.24 + nightBlend * 0.32;
            for (const mat of meta.softEmissiveMats) {
              mat.emissiveIntensity = softGlow;
            }
          }

          if (meta.haloMats && meta.haloMaxOpacities) {
            for (let hi = 0; hi < meta.haloMats.length; hi++) {
              meta.haloMats[hi].opacity = (meta.haloMaxOpacities[hi] ?? 0.35) * nightBlend;
            }
          }

          _lightWorldPos
            .set(meta.localPos[0], meta.localPos[1], meta.localPos[2])
            .applyQuaternion(entry.mesh.quaternion)
            .add(entry.mesh.position);

          const distSq =
            (_lightWorldPos.x - camCx) * (_lightWorldPos.x - camCx) +
            (_lightWorldPos.z - camCz) * (_lightWorldPos.z - camCz);

          if (meta.kind === 'street_lamp') {
            pushLampTarget(
              distSq * 0.8,
              _lightWorldPos.x,
              _lightWorldPos.y,
              _lightWorldPos.z,
              0xffd591,
              16.0 * nightBlend,
              19.0,
              1.0
            );
          } else if (meta.kind === 'garden_lamp') {
            pushLampTarget(
              distSq + 10,
              _lightWorldPos.x,
              _lightWorldPos.y,
              _lightWorldPos.z,
              0xffcc78,
              11.0 * nightBlend,
              13.5,
              1.02
            );
          } else if (meta.kind === 'indoor_lamp') {
            pushLampTarget(
              distSq + 16,
              _lightWorldPos.x,
              _lightWorldPos.y,
              _lightWorldPos.z,
              0xffe8bf,
              8.5 * nightBlend,
              11.5,
              1.02
            );
          } else if (meta.kind === 'wall_lamp') {
            pushLampTarget(
              distSq + 18,
              _lightWorldPos.x,
              _lightWorldPos.y,
              _lightWorldPos.z,
              0xffd79e,
              7.2 * nightBlend,
              10.5,
              1.04
            );
          } else if (meta.kind === 'ir_lamp') {
            pushLampTarget(
              distSq + 24,
              _lightWorldPos.x,
              _lightWorldPos.y,
              _lightWorldPos.z,
              0xff6b5a,
              5.2 * nightBlend,
              7.5,
              1.08
            );
          } else {
            pushLampTarget(
              distSq + 36,
              _lightWorldPos.x,
              _lightWorldPos.y,
              _lightWorldPos.z,
              0x38bdf8,
              5.5 * nightBlend,
              9.0,
              1.08
            );
          }
        }

        // Reserve slots fairly so store lamps NEVER get starved by room sconces
        const reservedLampSlots = Math.min(
          _lampTargetsScratch.length,
          Math.max(1, Math.floor(SMART_LIGHT_POOL_SIZE * 0.5))
        );
        const maxRoomSlotsNow = Math.max(0, SMART_LIGHT_POOL_SIZE - reservedLampSlots);
        _selectedTargetsScratch.length = 0;

        for (let i = 0; i < _roomTargetsScratch.length && _selectedTargetsScratch.length < maxRoomSlotsNow; i++) {
          _selectedTargetsScratch.push(_roomTargetsScratch[i]);
        }
        if (_lampTargetsScratch.length > 0) {
          _lampTargetsScratch.sort((a, b) => a.score - b.score);
          for (let i = 0; i < _lampTargetsScratch.length && _selectedTargetsScratch.length < SMART_LIGHT_POOL_SIZE; i++) {
            _selectedTargetsScratch.push(_lampTargetsScratch[i].target);
          }
        }
        for (let i = maxRoomSlotsNow; i < _roomTargetsScratch.length && _selectedTargetsScratch.length < SMART_LIGHT_POOL_SIZE; i++) {
          _selectedTargetsScratch.push(_roomTargetsScratch[i]);
        }
      }

      for (let i = 0; i < smartLightPool.length; i++) {
        const pl = smartLightPool[i];
        const t = _selectedTargetsScratch[i];
        if (t) {
          pl.position.set(t.x, t.y, t.z);
          _tmpLightColor.setHex(t.color);
          pl.color.copy(_tmpLightColor);
          pl.intensity = THREE.MathUtils.damp(pl.intensity, t.intensity, 7.5, dt);
          pl.distance = t.distance;
          pl.decay = t.decay;
          pl.visible = pl.intensity > 0.004;
        } else {
          pl.intensity = THREE.MathUtils.damp(pl.intensity, 0, 8.5, dt);
          if (pl.intensity <= 0.004) {
            pl.intensity = 0;
            pl.visible = false;
          }
        }
      }
    };

    const rebuildWorld = (nextRooms: ClinicRoom[], nextRemovedTreeIds: string[] = []) => {
      if (!glbRegistry.coreReady) return;
      if (worldHandle) worldHandle.dispose();
      while (worldLayer.children.length > 0) {
        worldLayer.remove(worldLayer.children[0]);
      }
      worldHandle = buildClinicWorld3D(nextRooms, textures, nextRemovedTreeIds);
      worldLayer.add(worldHandle.group);
      if (transportApiRef) {
        const wh = worldHandle;
        transportApiRef.current = {
          dispatch: (req) => wh.dispatchPatientTransport?.(req),
          getState: (id) => wh.getPatientTransportState?.(id) ?? null,
          notifyTransferred: (id) => wh.notifyPassengerTransferred?.(id),
        };
      }
      atmoDirty = true;
      shadowsDirty = true;
      updateAtmosphereAndLights(performance.now() * 0.001, 0.05);
    };

    const computeItemWorldPos = (
      cat: CatalogItem,
      gx: number,
      gy: number,
      rot: 0 | 1 | 2 | 3,
      baseY: number
    ): [number, number, number] => {
      const effW = rot % 2 === 0 ? cat.width : cat.depth;
      const effD = rot % 2 === 0 ? cat.depth : cat.width;
      let wx = gx + effW / 2;
      let wy = baseY;
      let wz = gy + effD / 2;
      if (cat.isWallDecor) {
        const onOuterWest = rot === 0 && Math.abs(gx - 2) < 0.05;
        const onOuterNorth = rot === 1 && Math.abs(gy - 2) < 0.05;
        if (onOuterWest) wx += 0.05;
        if (onOuterNorth) wz += 0.05;
        if (onOuterWest || onOuterNorth) {
          wy += cat.sprite === 'wall_sconce_lamp' ? 0.28 : 0.48;
        }
      }
      return [wx, wy, wz];
    };

    let hasPlacedDisplayKiosk = false;
    let hasDraftDisplayKiosk = false;
    const animatedFountains: FountainRigMeta[] = [];

    const isInsideClinicTile = (gx: number, gy: number) =>
      gx >= 1.98 && gx < 22 && gy >= 1.98 && gy < 22;

    const syncItems = (nextItems: PlacedItem[], movingId?: string) => {
      if (!glbRegistry.coreReady) return;
      const keepIds = new Set<string>();
      const catMap = latestRef.current.catalogMap;
      let foundKiosk = false;

      for (const item of nextItems) {
        if (movingId && item.instanceId === movingId) continue;
        const cat = catMap.get(item.catalogId);
        if (!cat) continue;
        if (cat.sprite === 'reception_display_stand') foundKiosk = true;
        keepIds.add(item.instanceId);

        const sig = `${item.catalogId}_${item.gridX}_${item.gridY}_${item.rotation}`;
        const existing = itemMeshes.get(item.instanceId);
        if (existing && existing.sig === sig && !existing.mesh.userData.needsGlbUpgrade) continue;

        if (existing) {
          itemsLayer.remove(existing.mesh);
          disposeObject3D(existing.mesh);
        }

        const mesh = createCatalogMesh3D(
          cat.sprite,
          textures,
          cat.width,
          cat.depth,
          item.rotation,
          false
        );
        mesh.userData.instanceId = item.instanceId;
        const baseY = isInsideClinicTile(item.gridX, item.gridY) ? 0.08 + CLINIC_FLOOR_ELEV : 0.08;
        const [wx, wy, wz] = computeItemWorldPos(cat, item.gridX, item.gridY, item.rotation, baseY);
        mesh.position.set(wx, wy, wz);
        itemsLayer.add(mesh);
        itemMeshes.set(item.instanceId, { sig, mesh });
      }

      for (const [id, entry] of itemMeshes.entries()) {
        if (!keepIds.has(id)) {
          itemsLayer.remove(entry.mesh);
          disposeObject3D(entry.mesh);
          itemMeshes.delete(id);
        }
      }
      animatedFountains.length = 0;
      for (const entry of itemMeshes.values()) {
        const f = entry.mesh.userData.fountain as FountainRigMeta | undefined;
        if (f) animatedFountains.push(f);
      }
      hasPlacedDisplayKiosk = foundKiosk;
      atmoDirty = true;
      shadowsDirty = true;
    };

    const syncDraft = (draft: PlacementDraft | null) => {
      if (!glbRegistry.coreReady) return;
      hasDraftDisplayKiosk = Boolean(draft && draft.catalogItem.sprite === 'reception_display_stand');
      if (!draft) {
        draftPadMesh.visible = false;
        if (draftGhost) {
          draftLayer.remove(draftGhost);
          disposeObject3D(draftGhost);
          draftGhost = null;
          draftMeshSig = '';
        }
        return;
      }

      const effW = draft.rotation % 2 === 0 ? draft.catalogItem.width : draft.catalogItem.depth;
      const effD = draft.rotation % 2 === 0 ? draft.catalogItem.depth : draft.catalogItem.width;
      const valid = latestRef.current.isPlacementValid(draft.hoverX, draft.hoverY, draft);
      const indoorElev = isInsideClinicTile(draft.hoverX, draft.hoverY) ? CLINIC_FLOOR_ELEV : 0;

      if (draft.catalogItem.isWallDecor) {
        draftPadMesh.visible = false;
      } else {
        draftPadMesh.visible = true;
        const padInsetX = effW < 0.4 ? 0.03 : 0.08;
        const padInsetZ = effD < 0.4 ? 0.03 : 0.08;
        draftPadMesh.scale.set(
          Math.max(0.08, effW - padInsetX),
          1,
          Math.max(0.08, effD - padInsetZ)
        );
        draftPadMesh.position.set(
          draft.hoverX + effW / 2,
          0.092 + indoorElev,
          draft.hoverY + effD / 2
        );
        draftPadMat.color.setHex(valid ? 0x10b981 : 0xef4444);
      }

      const sig = `${draft.catalogItem.id}_${draft.rotation}`;
      if (sig !== draftMeshSig) {
        if (draftGhost) {
          draftLayer.remove(draftGhost);
          disposeObject3D(draftGhost);
        }
        draftGhost = createCatalogMesh3D(
          draft.catalogItem.sprite,
          textures,
          draft.catalogItem.width,
          draft.catalogItem.depth,
          draft.rotation,
          true
        );
        draftLayer.add(draftGhost);
        draftMeshSig = sig;
      }
      if (draftGhost) {
        const [wx, wy, wz] = computeItemWorldPos(
          draft.catalogItem,
          draft.hoverX,
          draft.hoverY,
          draft.rotation,
          (draft.catalogItem.isWallDecor ? 0.08 : 0.11) + indoorElev
        );
        draftGhost.position.set(wx, wy, wz);
      }
      shadowsDirty = true;
    };

    let sceneAssetsInitialized = false;
    let initStepRafId = 0;
    const initSceneAssets = () => {
      if (disposed || sceneAssetsInitialized || !glbRegistry.coreReady) return;
      sceneAssetsInitialized = true;
      rebuildWorld(latestRef.current.rooms, latestRef.current.removedTreeIds);
      initStepRafId = requestAnimationFrame(() => {
        if (disposed) return;
        syncItems(latestRef.current.placedItems, latestRef.current.placementDraft?.movingInstanceId);
        syncDraft(latestRef.current.placementDraft);
        updateCameraTransform();
        shadowsDirty = true;
        initStepRafId = requestAnimationFrame(() => {
          if (disposed) return;
          if (!isSoftwareGl && !isMobileGpu && !isContextLost && !gl.isContextLost()) {
            const wasBackdropVis = fppBackdrop.group.visible;
            const wasHandsVis = fppHands.group.visible;
            fppBackdrop.group.visible = true;
            fppHands.group.visible = true;
            renderer.compile(scene, camera);
            fppBackdrop.group.visible = wasBackdropVis;
            fppHands.group.visible = wasHandsVis;
          }
          setGlbsReady(true);
        });
      });
    };

    startPreloadGlbs(effectiveAniso);
    const unsubGlb = glbRegistry.onCoreReady(() => {
      initSceneAssets();
    });
    const unsubAssetLoaded = glbRegistry.onAssetLoaded((key) => {
      if (disposed) return;
      if (!sceneAssetsInitialized) return;
      if (
        (key === 'bush_1' || key === 'bush_2' || key === 'grass_clump') &&
        worldHandle?.group.userData.usesFallbackGlb
      ) {
        rebuildWorld(latestRef.current.rooms, latestRef.current.removedTreeIds);
      }
      if (key.startsWith('furn_')) {
        let hasPendingUpgrade = false;
        for (const entry of itemMeshes.values()) {
          if (entry.mesh.userData.usesFallbackGlb) {
            entry.mesh.userData.needsGlbUpgrade = true;
            hasPendingUpgrade = true;
          }
        }
        if (hasPendingUpgrade) {
          syncItems(latestRef.current.placedItems, latestRef.current.placementDraft?.movingInstanceId);
        }
        if (draftGhost?.userData.usesFallbackGlb && latestRef.current.placementDraft) {
          draftMeshSig = '';
          syncDraft(latestRef.current.placementDraft);
        }
      }
    });
    if (glbRegistry.coreReady) {
      initSceneAssets();
    }

    // Pre-allocated scratch vectors & quaternions
    const _raycaster = new THREE.Raycaster();
    const _ndc = new THREE.Vector2();
    const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.07);
    const _indoorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(0.07 + CLINIC_FLOOR_ELEV));
    const _hitPoint = new THREE.Vector3();
    const _indoorHit = new THREE.Vector3();
    const _projVec = new THREE.Vector3();
    const _camFwd = new THREE.Vector3();
    const _camRight = new THREE.Vector3();
    const _upVec = new THREE.Vector3(0, 1, 0);
    const _fppIsoPos = new THREE.Vector3();
    const _fppIsoQuat = new THREE.Quaternion();
    const _fppCamPos = new THREE.Vector3();
    const _fppCamQuat = new THREE.Quaternion();
    const _fppEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const _fppLookMat = new THREE.Matrix4();
    const _fppTargetVec = new THREE.Vector3();
    const _fppFocusPos = new THREE.Vector3();
    const _fppFocusTarget = new THREE.Vector3();
    const _fppFocusQuat = new THREE.Quaternion();
    const _fppFocusLookMat = new THREE.Matrix4();

    const updateCameraTransform = () => {
      const w = containerW;
      const h = containerH;
      const aspect = w / h;
      let projDirty = false;
      if (Math.abs(camera.aspect - aspect) > 0.001) {
        camera.aspect = aspect;
        projDirty = true;
      }
      const cs = camStateRef.current;
      // Tight framing anchored to the clinic and its four corners across phones & widescreen
      const baseDist = getCamBaseDist(aspect);
      const dist = baseDist / cs.curZoom;
      const horiz = Math.cos(CAM_PITCH) * dist;
      const vert = Math.sin(CAM_PITCH) * dist;
      _fppIsoPos.set(
        cs.curX + Math.sin(cs.curYaw) * horiz,
        vert,
        cs.curZ + Math.cos(cs.curYaw) * horiz
      );

      const fpp = fppCamRef.current;
      const b = fpp.blend;
      if (b <= 0.001) {
        camera.position.copy(_fppIsoPos);
        camera.lookAt(cs.curX, 0.45, cs.curZ);
        // Dynamic near plane boosts 24-bit depth buffer precision 4-5x from top-down view (eliminates z-fighting!)
        const targetNear = dist > 42 ? 2.0 : dist > 26 ? 1.2 : 0.7;
        if (Math.abs(camera.fov - CAM_FOV_DEG) > 0.02 || Math.abs(camera.near - targetNear) > 0.01) {
          camera.fov = CAM_FOV_DEG;
          camera.near = targetNear;
          projDirty = true;
        }
      } else {
        // Silky single-phase quintic dive straight into real clinic bedside FPP + Patient Focus blend
        const s = b * b * b * (b * (b * 6 - 15) + 10);
        _fppTargetVec.set(cs.curX, 0.45, cs.curZ);
        _fppLookMat.lookAt(_fppIsoPos, _fppTargetVec, _upVec);
        _fppIsoQuat.setFromRotationMatrix(_fppLookMat);

        const entryEase =
          fpp.entryBlend >= 0.999
            ? 1
            : 1 - Math.pow(1 - Math.max(0, fpp.entryBlend), 3);
        const entryBack = (1 - entryEase) * 0.24;
        const entryPitchLift = (1 - entryEase) * 0.045;

        const fbRaw = fpp.focusBlend;
        const fb = fbRaw * fbRaw * fbRaw * (fbRaw * (fbRaw * 6 - 15) + 10);

        const walkWeight = THREE.MathUtils.clamp((1 - fb) * entryEase * fpp.moveSpeedNorm, 0, 1);
        const strideSway = Math.cos(fpp.walkBob * 0.5) * 0.011 * walkWeight;
        const strideRoll = Math.sin(fpp.walkBob * 0.5) * 0.0052 * walkWeight;

        _fppCamPos.set(
          fpp.posX + Math.sin(fpp.yaw) * entryBack + Math.cos(fpp.yaw) * strideSway,
          fpp.posY + (1 - entryEase) * 0.02,
          fpp.posZ + Math.cos(fpp.yaw) * entryBack - Math.sin(fpp.yaw) * strideSway
        );
        _fppEuler.set(fpp.pitch + entryPitchLift, fpp.yaw, strideRoll, 'YXZ');
        _fppCamQuat.setFromEuler(_fppEuler);

        if (fb > 0.001) {
          _fppFocusPos.set(fpp.focusPosX, fpp.focusPosY, fpp.focusPosZ);
          _fppFocusTarget.set(fpp.focusTargetX, fpp.focusTargetY, fpp.focusTargetZ);
          _fppFocusLookMat.lookAt(_fppFocusPos, _fppFocusTarget, _upVec);
          _fppFocusQuat.setFromRotationMatrix(_fppFocusLookMat);
          _fppCamPos.lerp(_fppFocusPos, fb);
          _fppCamQuat.slerp(_fppFocusQuat, fb);
        }

        camera.position.copy(_fppIsoPos).lerp(_fppCamPos, s);
        camera.position.y += Math.sin(Math.PI * s) * 0.42;
        camera.quaternion.copy(_fppIsoQuat).slerp(_fppCamQuat, s);

        const isoNear = dist > 42 ? 2.0 : dist > 26 ? 1.2 : 0.7;
        const targetFppFov = THREE.MathUtils.lerp(60, 56, fb);
        const nextFov = THREE.MathUtils.lerp(30, targetFppFov, s);
        const nextNear = THREE.MathUtils.lerp(isoNear, 0.08, s);
        if (Math.abs(camera.fov - nextFov) > 0.02 || Math.abs(camera.near - nextNear) > 0.002) {
          camera.fov = nextFov;
          camera.near = nextNear;
          projDirty = true;
        }
      }
      if (projDirty) {
        camera.updateProjectionMatrix();
      }
    };

    const screenToGrid = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const indoorHit = _raycaster.ray.intersectPlane(_indoorPlane, _indoorHit);
      if (
        indoorHit &&
        indoorHit.x >= 2 &&
        indoorHit.x < 22 &&
        indoorHit.z >= 2 &&
        indoorHit.z < 22
      ) {
        return {
          gx: Math.floor(indoorHit.x),
          gy: Math.floor(indoorHit.z),
          rawX: indoorHit.x,
          rawZ: indoorHit.z,
        };
      }
      const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
      if (!hit) return { gx: 0, gy: 0, rawX: 0, rawZ: 0 };
      return {
        gx: Math.floor(hit.x),
        gy: Math.floor(hit.z),
        rawX: hit.x,
        rawZ: hit.z,
      };
    };

    const _wallPlaneNOuter = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2.15);
    const _wallPlaneWOuter = new THREE.Plane(new THREE.Vector3(1, 0, 0), -2.15);
    const _wallPlaneMidEW = new THREE.Plane(new THREE.Vector3(0, 0, 1), -10.1);
    const _wallPlaneMidNS = new THREE.Plane(new THREE.Vector3(1, 0, 0), -12.1);
    const _wallHit = new THREE.Vector3();

    const screenToWallSlot = (
      clientX: number,
      clientY: number,
      preferredRot: 0 | 1 | 2 | 3
    ): { gx: number; gy: number; rotation: 0 | 1 | 2 | 3 } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const curRooms = latestRef.current.rooms;

      const checkPlane = (
        plane: THREE.Plane,
        rot: 0 | 1,
        maxH: number,
        isAlongZ: boolean
      ): { gx: number; gy: number; rotation: 0 | 1 | 2 | 3; score: number } | null => {
        const hit = _raycaster.ray.intersectPlane(plane, _wallHit);
        if (!hit) return null;
        if (hit.y < CLINIC_FLOOR_ELEV - 0.12 || hit.y > maxH + CLINIC_FLOOR_ELEV + 0.45) return null;
        if (hit.x < 1.7 || hit.x >= 22.3 || hit.z < 1.7 || hit.z >= 22.3) return null;
        let gx: number;
        let gy: number;
        if (isAlongZ) {
          gx = Math.abs(hit.x - 2.15) < 0.6 ? 2 : 12;
          const fineGy = snapFine(Math.max(2, Math.min(21, hit.z - 0.5)));
          const fallbackGy = Math.max(2, Math.min(21, Math.floor(hit.z)));
          if (isValidWallMount(gx, fineGy, rot, curRooms)) {
            gy = fineGy;
          } else if (getValidWallRotationsForTile(gx, fallbackGy, curRooms).includes(rot)) {
            gy = fallbackGy;
          } else {
            return null;
          }
        } else {
          gy = Math.abs(hit.z - 2.15) < 0.6 ? 2 : 10;
          const fineGx = snapFine(Math.max(2, Math.min(21, hit.x - 0.5)));
          const fallbackGx = Math.max(2, Math.min(21, Math.floor(hit.x)));
          if (isValidWallMount(fineGx, gy, rot, curRooms)) {
            gx = fineGx;
          } else if (getValidWallRotationsForTile(fallbackGx, gy, curRooms).includes(rot)) {
            gx = fallbackGx;
          } else {
            return null;
          }
        }
        const score = camera.position.distanceToSquared(hit) - (rot === preferredRot ? 0.05 : 0);
        return { gx, gy, rotation: rot, score };
      };

      const candidates = [
        checkPlane(_wallPlaneNOuter, 1, 3.85, false),
        checkPlane(_wallPlaneWOuter, 0, 3.85, true),
        checkPlane(_wallPlaneMidEW, 1, 2.5, false),
        checkPlane(_wallPlaneMidNS, 0, 2.5, true),
      ];
      let best: { gx: number; gy: number; rotation: 0 | 1 | 2 | 3; score: number } | null = null;
      for (const cand of candidates) {
        if (cand && (!best || cand.score < best.score)) {
          best = cand;
        }
      }
      return best ? { gx: best.gx, gy: best.gy, rotation: best.rotation } : null;
    };

    const hitTestPatient = (clientX: number, clientY: number): PatientEntity | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);

      const hitTargets: THREE.Object3D[] = [];
      const targetToId = new Map<THREE.Object3D, string>();
      for (const [id, entry] of patientRigs.entries()) {
        hitTargets.push(entry.rig.hitMesh);
        targetToId.set(entry.rig.hitMesh, id);
      }
      const hits = _raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const hitId = targetToId.get(hits[0].object);
        if (hitId) {
          return latestRef.current.patients.find((p) => p.id === hitId) || null;
        }
      }
      return null;
    };

    const hitTestDeployedPatient = (
      clientX: number,
      clientY: number
    ): { patient: PatientEntity; item: PlacedItem | null } | null => {
      if (!deployedClinicEquipLayer.visible || deployedClinicEquipLayer.children.length === 0) {
        return null;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(deployedClinicEquipLayer.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj && obj !== deployedClinicEquipLayer) {
          const pid = obj.userData?.deployedPatientId as string | undefined;
          const iid = obj.userData?.instanceId as string | undefined;
          if (pid) {
            const patient = latestRef.current.patients.find((pt) => pt.id === pid);
            if (patient) {
              const item = iid
                ? latestRef.current.placedItems.find((it) => it.instanceId === iid) || null
                : null;
              return { patient, item };
            }
            break;
          }
          obj = obj.parent;
        }
      }
      return null;
    };

    const hitTestPlacedItemDetail = (
      clientX: number,
      clientY: number
    ): { item: PlacedItem; distSq: number } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(itemsLayer.children, true);
      for (const hit of hits) {
        let visibleInChain = true;
        let vObj: THREE.Object3D | null = hit.object;
        while (vObj && vObj !== scene) {
          if (!vObj.visible) {
            visibleInChain = false;
            break;
          }
          vObj = vObj.parent;
        }
        if (!visibleInChain) continue;
        let obj: THREE.Object3D | null = hit.object;
        while (obj && obj !== itemsLayer) {
          const instId = obj.userData?.instanceId as string | undefined;
          if (instId) {
            const item = latestRef.current.placedItems.find((it) => it.instanceId === instId);
            if (item) return { item, distSq: hit.distance * hit.distance };
            break;
          }
          obj = obj.parent;
        }
      }
      return null;
    };

    const hitTestPlacedItem = (clientX: number, clientY: number): PlacedItem | null => {
      return hitTestPlacedItemDetail(clientX, clientY)?.item || null;
    };

    const hitTestDraftGhost = (clientX: number, clientY: number): boolean => {
      if (!draftGhost) return false;
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      return _raycaster.intersectObject(draftGhost, true).length > 0;
    };

    const _treeSphere = new THREE.Sphere();
    const _treeCenter = new THREE.Vector3();
    const _treeHitVec = new THREE.Vector3();
    const hitTestWorldTreeDetail = (
      clientX: number,
      clientY: number
    ): { tree: WorldTreeDef; distSq: number } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const removedSet = new Set(latestRef.current.removedTreeIds);

      if (worldHandle?.worldTreeHitMeshes) {
        const hits = _raycaster.intersectObjects(worldHandle.worldTreeHitMeshes.children, true);
        for (const hit of hits) {
          let obj: THREE.Object3D | null = hit.object;
          while (obj && obj !== worldHandle.worldTreeHitMeshes) {
            const treeId = obj.userData?.worldTreeId as string | undefined;
            if (treeId && !removedSet.has(treeId)) {
              const tree = WORLD_TREES.find((t) => t.id === treeId);
              if (tree) {
                return { tree, distSq: hit.distance * hit.distance };
              }
            }
            obj = obj.parent;
          }
        }
      }

      let closestTree: WorldTreeDef | null = null;
      let closestDistSq = Infinity;

      const checkSphere = (tree: WorldTreeDef, cy: number, radius: number) => {
        _treeCenter.set(tree.x, cy, tree.z);
        _treeSphere.set(_treeCenter, radius);
        if (_raycaster.ray.intersectSphere(_treeSphere, _treeHitVec)) {
          const dSq = camera.position.distanceToSquared(_treeHitVec);
          if (dSq < closestDistSq) {
            closestDistSq = dSq;
            closestTree = tree;
          }
        }
      };

      for (const tree of WORLD_TREES) {
        if (removedSet.has(tree.id)) continue;
        const s = tree.scale * 1.12;
        if (tree.species === 'cypress') {
          checkSphere(tree, 0.85 * s, 0.65 * s);
          checkSphere(tree, 1.85 * s, 1.05 * s);
          checkSphere(tree, 2.85 * s, 0.85 * s);
        } else if (tree.species === 'acacia') {
          checkSphere(tree, 0.8 * s, 0.68 * s);
          checkSphere(tree, 2.15 * s, 1.68 * s);
        } else {
          checkSphere(tree, 0.85 * s, 0.72 * s);
          checkSphere(tree, 2.05 * s, 1.54 * s);
          checkSphere(tree, 2.55 * s, 1.18 * s);
        }
      }
      return closestTree ? { tree: closestTree, distSq: closestDistSq } : null;
    };

    const hitTestLockedRoomDetail = (
      clientX: number,
      clientY: number
    ): { room: ClinicRoom; distSq: number } | null => {
      if (!worldHandle || worldHandle.lockedRoomCovers.length === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(worldHandle.lockedRoomCovers, false);
      for (const hit of hits) {
        const roomId = hit.object.userData?.roomId as string | undefined;
        if (!roomId) continue;
        const room = latestRef.current.rooms.find((r) => r.id === roomId && !r.unlocked);
        if (room) {
          return { room, distSq: hit.distance * hit.distance };
        }
      }
      return null;
    };

    const _groundPtVec = new THREE.Vector3();
    const getRayGroundDistSq = (rawX: number, rawZ: number): number => {
      _groundPtVec.set(rawX, 0.1, rawZ);
      return camera.position.distanceToSquared(_groundPtVec);
    };

    const getPanVectors = () => {
      camera.getWorldDirection(_camFwd);
      _camFwd.y = 0;
      _camFwd.normalize();
      _camRight.crossVectors(_camFwd, _upVec).normalize();
      const h = containerH;
      const dist = camera.position.distanceTo(
        _hitPoint.set(camStateRef.current.curX, 0.35, camStateRef.current.curZ)
      );
      const visibleH = 2 * Math.tan((camera.fov * Math.PI) / 360) * dist;
      return { right: _camRight.clone(), forward: _camFwd.clone(), scale: visibleH / h };
    };

    const hitTestFppDevice = (clientX: number, clientY: number): FppNearbyDeviceInfo | null => {
      if (fppEquipLayer.children.length === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(fppEquipLayer.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj && obj !== fppEquipLayer) {
          const iid = obj.userData?.fppInstanceId as string | undefined;
          const cid = obj.userData?.fppCatalogId as string | undefined;
          const entry = iid ? fppEquipBayMap.get(iid) : cid ? resolveBayEntry(cid) : undefined;
          if (entry) {
            const cap = getFppDeviceCapability(entry.sprite);
            const curActive = latestRef.current.fppActiveDevice;
            const isAct = Boolean(
              curActive &&
                (curActive.instanceId === entry.instanceId ||
                  (!curActive.instanceId && curActive.catalogId === entry.catalogId))
            );
            return {
              instanceId: entry.instanceId,
              catalogId: entry.catalogId,
              sprite: entry.sprite,
              nameEn: entry.nameEn,
              nameAr: entry.nameAr,
              canDeploy: cap.canDeploy,
              isActive: isAct,
              isAdjustable: cap.isAdjustable,
              supportsDistance: cap.supportsDistance,
              requiredPosture: cap.requiredPosture,
            };
          }
          obj = obj.parent;
        }
      }
      return null;
    };

    const raycastSessionPatientBody = (
      clientX: number,
      clientY: number
    ): {
      bayX: number;
      bayY: number;
      bayZ: number;
      nx: number;
      ny: number;
      nz: number;
      boneName?: string;
      blx?: number;
      bly?: number;
      blz?: number;
      bnx?: number;
      bny?: number;
      bnz?: number;
      zone: { ar: string; en: string };
    } | null => {
      const curFppId = fppCamRef.current.activeId;
      if (!curFppId) return null;
      const pEntry = patientRigs.get(curFppId);
      if (!pEntry || !pEntry.rig.root.visible) return null;

      pEntry.rig.root.updateMatrixWorld(true);
      fppBackdrop.group.updateMatrixWorld(true);
      ensureFppBoneCache(pEntry.rig, curFppId);

      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);

      const hits = _raycaster.intersectObject(pEntry.rig.root, true);
      for (const hit of hits) {
        if (
          hit.object === pEntry.rig.hitMesh ||
          hit.object === pEntry.rig.selectRing ||
          hit.object.userData?.isHitbox
        ) {
          continue;
        }
        let vis = true;
        let cur: THREE.Object3D | null = hit.object;
        while (cur && cur !== pEntry.rig.root) {
          if (!cur.visible) {
            vis = false;
            break;
          }
          cur = cur.parent;
        }
        if (!vis) continue;

        const skMesh = (hit.object as THREE.SkinnedMesh).isSkinnedMesh
          ? (hit.object as THREE.SkinnedMesh)
          : null;

        if (hit.face) {
          if (skMesh) {
            skMesh.getVertexPosition(hit.face.a, _skVA);
            skMesh.getVertexPosition(hit.face.b, _skVB);
            skMesh.getVertexPosition(hit.face.c, _skVC);
            _skEdge1.subVectors(_skVB, _skVA);
            _skEdge2.subVectors(_skVC, _skVA);
            _skFaceNrm.crossVectors(_skEdge1, _skEdge2);
            if (_skFaceNrm.lengthSq() > 1e-10) {
              _hitNormalWorld.copy(_skFaceNrm).transformDirection(skMesh.matrixWorld).normalize();
            } else {
              _hitNormalWorld.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
            }
          } else {
            _hitNormalWorld.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
          }
          _toCamVec.copy(camera.position).sub(hit.point);
          if (_hitNormalWorld.dot(_toCamVec) < 0) _hitNormalWorld.negate();
        } else {
          _hitNormalWorld.copy(camera.position).sub(hit.point).normalize();
        }

        // Resolve dominant skeletal bone for skin-tracking electrodes & probes
        let dominantBone: THREE.Object3D | undefined;
        let dominantBoneName: string | undefined;
        if (skMesh && hit.face && skMesh.skeleton?.bones?.length) {
          const skinIdxAttr = skMesh.geometry.attributes.skinIndex;
          const skinWgtAttr = skMesh.geometry.attributes.skinWeight;
          if (skinIdxAttr && skinWgtAttr) {
            const vi = hit.face.a;
            const w0 = skinWgtAttr.getX(vi);
            const w1 = skinWgtAttr.getY(vi);
            const w2 = skinWgtAttr.getZ(vi);
            const w3 = skinWgtAttr.getW(vi);
            let bestSlot = 0;
            let bestW = w0;
            if (w1 > bestW) { bestW = w1; bestSlot = 1; }
            if (w2 > bestW) { bestW = w2; bestSlot = 2; }
            if (w3 > bestW) { bestSlot = 3; }
            const boneIndex =
              bestSlot === 0
                ? skinIdxAttr.getX(vi)
                : bestSlot === 1
                  ? skinIdxAttr.getY(vi)
                  : bestSlot === 2
                    ? skinIdxAttr.getZ(vi)
                    : skinIdxAttr.getW(vi);
            const rawBone = skMesh.skeleton.bones[Math.round(boneIndex)];
            if (rawBone) {
              let walk: THREE.Object3D | null = rawBone;
              for (let depth = 0; depth < 5 && walk && walk !== pEntry.rig.root; depth++) {
                const mapped = fppObjToBoneKey.get(walk);
                if (mapped) {
                  dominantBone = walk;
                  dominantBoneName = mapped;
                  break;
                }
                walk = walk.parent;
              }
              if (!dominantBone && rawBone.name) {
                dominantBone = rawBone;
                dominantBoneName = rawBone.name;
              }
            }
          }
        }
        if (!dominantBone && pEntry.rig.bones) {
          let bestDistSq = Infinity;
          for (const key of BONE_CHECK_KEYS) {
            const bRef = pEntry.rig.bones[key];
            if (!bRef) continue;
            bRef.bone.getWorldPosition(_zoneBonePos);
            const dSq = _zoneBonePos.distanceToSquared(hit.point);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              dominantBone = bRef.bone;
              dominantBoneName = key;
            }
          }
        }

        _bayInvMat.copy(fppBackdrop.group.matrixWorld).invert();
        _bayInvNrmMat.getNormalMatrix(_bayInvMat);
        _bayPtTmp.copy(hit.point).addScaledVector(_hitNormalWorld, 0.008).applyMatrix4(_bayInvMat);
        _bayNrmTmp.copy(_hitNormalWorld).applyMatrix3(_bayInvNrmMat).normalize();
        const bayX = _bayPtTmp.x;
        const bayY = _bayPtTmp.y;
        const bayZ = _bayPtTmp.z;
        const nx = _bayNrmTmp.x;
        const ny = _bayNrmTmp.y;
        const nz = _bayNrmTmp.z;

        let blx: number | undefined;
        let bly: number | undefined;
        let blz: number | undefined;
        let bnx: number | undefined;
        let bny: number | undefined;
        let bnz: number | undefined;
        if (dominantBone && dominantBoneName) {
          _boneMatTmp.copy(dominantBone.matrixWorld).invert();
          _boneNrmMatTmp.getNormalMatrix(_boneMatTmp);
          _skVA.copy(hit.point).addScaledVector(_hitNormalWorld, 0.008).applyMatrix4(_boneMatTmp);
          _skVB.copy(_hitNormalWorld).applyMatrix3(_boneNrmMatTmp).normalize();
          blx = _skVA.x;
          bly = _skVA.y;
          blz = _skVA.z;
          bnx = _skVB.x;
          bny = _skVB.y;
          bnz = _skVB.z;
        }

        return {
          bayX,
          bayY,
          bayZ,
          nx,
          ny,
          nz,
          boneName: dominantBoneName,
          blx,
          bly,
          blz,
          bnx,
          bny,
          bnz,
          zone: detectPatientBodyZone(pEntry.rig.bones, hit.point, _bayNrmTmp),
        };
      }
      return null;
    };

    const setProbeReticlePose = (
      hit: {
        bayX: number;
        bayY: number;
        bayZ: number;
        nx: number;
        ny: number;
        nz: number;
        zone?: { ar: string; en: string };
      } | null
    ) => {
      if (!hit) {
        probeReticleHoverActive = false;
        fppProbeReticleGroup.visible = false;
        pushHoverBodyZone(null);
        return;
      }
      probeReticleHoverActive = true;
      fppProbeReticleGroup.visible = true;
      fppProbeReticleGroup.position.set(
        hit.bayX + hit.nx * 0.006,
        hit.bayY + hit.ny * 0.006,
        hit.bayZ + hit.nz * 0.006
      );
      _bayNrmTmp.set(hit.nx, hit.ny, hit.nz).normalize();
      fppProbeReticleGroup.quaternion.setFromUnitVectors(_reticleUpZ, _bayNrmTmp);
      pushHoverBodyZone(hit.zone ?? null);
    };

    const startFppProbeDrag = (clientX: number, clientY: number): boolean => {
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode === 'held') return false;
      }
      if (fppEquipLayer.children.length === 0) return false;
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(fppEquipLayer.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        let probeId: string | undefined;
        let instanceId: string | undefined;
        while (obj && obj !== fppEquipLayer) {
          if (!probeId && obj.userData?.isDraggableProbe && typeof obj.userData?.probeId === 'string') {
            probeId = obj.userData.probeId;
          }
          if (typeof obj.userData?.fppInstanceId === 'string') {
            instanceId = obj.userData.fppInstanceId;
            break;
          }
          obj = obj.parent;
        }
        if (probeId && instanceId) {
          const entry = fppEquipBayMap.get(instanceId);
          if (entry && entry.mode === 'placed_bed') {
            fppProbeDragRef.current = {
              active: true,
              instanceId,
              probeId,
              startX: clientX,
              startY: clientY,
              moved: false,
            };
            return true;
          }
        }
      }
      return false;
    };

    const moveFppProbeDrag = (clientX: number, clientY: number) => {
      const drag = fppProbeDragRef.current;
      if (!drag.active) return;
      if (!drag.moved && Math.hypot(clientX - drag.startX, clientY - drag.startY) > 5) {
        drag.moved = true;
      }
      const hit = raycastSessionPatientBody(clientX, clientY);
      setProbeReticlePose(hit);
      if (hit) {
        const entry = fppEquipBayMap.get(drag.instanceId);
        if (entry) {
          entry.mode = 'placed_bed';
          entry.selectedProbeId = drag.probeId;
          entry.probeAnchors = entry.probeAnchors.map((a) =>
            a.id === drag.probeId
              ? {
                  ...a,
                  bayX: hit.bayX,
                  bayY: hit.bayY,
                  bayZ: hit.bayZ,
                  nx: hit.nx,
                  ny: hit.ny,
                  nz: hit.nz,
                  boneName: hit.boneName,
                  blx: hit.blx,
                  bly: hit.bly,
                  blz: hit.blz,
                  bnx: hit.bnx,
                  bny: hit.bny,
                  bnz: hit.bnz,
                  placed: true,
                }
              : a
          );
        }
      }
    };

    const endFppProbeDrag = (clientX: number, clientY: number, wasMoved: boolean) => {
      const drag = fppProbeDragRef.current;
      drag.active = false;
      const entry = fppEquipBayMap.get(drag.instanceId);
      setProbeReticlePose(null);
      if (!entry) return;

      for (const other of fppEquipBayMap.values()) {
        if (other.instanceId !== entry.instanceId) {
          other.selectedProbeId = null;
        }
      }

      if (wasMoved) {
        const hit = raycastSessionPatientBody(clientX, clientY);
        if (hit) {
          entry.mode = 'placed_bed';
          entry.probeAnchors = entry.probeAnchors.map((a) =>
            a.id === drag.probeId
              ? {
                  ...a,
                  bayX: hit.bayX,
                  bayY: hit.bayY,
                  bayZ: hit.bayZ,
                  nx: hit.nx,
                  ny: hit.ny,
                  nz: hit.nz,
                  boneName: hit.boneName,
                  blx: hit.blx,
                  bly: hit.bly,
                  blz: hit.blz,
                  bnx: hit.bnx,
                  bny: hit.bny,
                  bnz: hit.bnz,
                  placed: true,
                }
              : a
          );
          soundFx.padStick();
        }
        const nextUnplaced = entry.probeAnchors.find((a) => !a.placed);
        entry.selectedProbeId = nextUnplaced ? nextUnplaced.id : null;
        if (entry.mode === 'placed_bed') {
          emitAttachedDevicesForActiveFpp();
        }
        const openConsole =
          !entry.selectedProbeId &&
          entry.sprite !== 'infrared_lamp' &&
          hasDeviceInteractiveScreen(entry.sprite);
        latestRef.current.onFppActiveBedDeviceChange?.(
          buildActiveDevicePayload(entry, openConsole)
        );
      } else {
        entry.selectedProbeId = entry.selectedProbeId === drag.probeId ? null : drag.probeId;
        latestRef.current.onFppActiveBedDeviceChange?.(buildActiveDevicePayload(entry, false));
      }
    };

    const hoverFppProbePlacement = (clientX: number, clientY: number) => {
      const curAct = latestRef.current.fppActiveDevice;
      if (!curAct) {
        for (const eq of fppEquipBayMap.values()) {
          if (eq.selectedProbeId) eq.selectedProbeId = null;
        }
        if (probeReticleHoverActive || lastFppBodyZoneKey !== '') setProbeReticlePose(null);
        return;
      }
      const allowIrOrSingle =
        curAct.placementMode === 'bed' &&
        (curAct.sprite === 'infrared_lamp' ||
          (!curAct.screenTapped && hasDeviceProbes(curAct.sprite) && (curAct.probeAnchors?.length ?? 0) === 1));
      if (!curAct.selectedProbeId && !allowIrOrSingle) {
        for (const eq of fppEquipBayMap.values()) {
          if (eq.selectedProbeId) eq.selectedProbeId = null;
        }
        if (probeReticleHoverActive || lastFppBodyZoneKey !== '') setProbeReticlePose(null);
        return;
      }
      const hit = raycastSessionPatientBody(clientX, clientY);
      setProbeReticlePose(hit);
    };

    const commitActiveProbeAction = () => {
      const act = fppProbeActionRef.current;
      if (!act.active || act.committed) return;
      act.committed = true;
      const entry = fppEquipBayMap.get(act.instanceId);
      if (!entry || entry.mode !== 'placed_bed') return;
      entry.mode = 'placed_bed';
      if (entry.sprite === 'infrared_lamp') {
        entry.irLateralOffset = 0;
        entry.irHeightOffset = 0;
      }
      entry.probeAnchors = entry.probeAnchors.map((a) =>
        a.id === act.probeId
          ? {
              ...a,
              bayX: act.bayX,
              bayY: act.bayY,
              bayZ: act.bayZ,
              nx: act.nx,
              ny: act.ny,
              nz: act.nz,
              boneName: act.boneName,
              blx: act.blx,
              bly: act.bly,
              blz: act.blz,
              bnx: act.bnx,
              bny: act.bny,
              bnz: act.bnz,
              placed: true,
            }
          : a
      );
      soundFx.padStick();
      const nextUnplaced = entry.probeAnchors.find((a) => !a.placed);
      entry.selectedProbeId = nextUnplaced ? nextUnplaced.id : null;
      if (!entry.selectedProbeId) {
        setProbeReticlePose(null);
      }
      emitAttachedDevicesForActiveFpp();
      const openConsole =
        !entry.selectedProbeId &&
        entry.sprite !== 'infrared_lamp' &&
        hasDeviceInteractiveScreen(entry.sprite);
      latestRef.current.onFppActiveBedDeviceChange?.(
        buildActiveDevicePayload(entry, openConsole)
      );
    };

    const tryPlaceSelectedProbeAtPointer = (clientX: number, clientY: number): boolean => {
      const curAct = latestRef.current.fppActiveDevice;
      if (!curAct) return false;
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode === 'held') return false;
      }

      const activeEntry = curAct.instanceId
        ? fppEquipBayMap.get(curAct.instanceId) ?? resolveBayEntry(curAct.catalogId)
        : resolveBayEntry(curAct.catalogId);
      if (!activeEntry || activeEntry.mode !== 'placed_bed') return false;

      // Flush any previous in-flight reach-and-attach so rapid placement taps never lag or drop
      if (fppProbeActionRef.current.active && !fppProbeActionRef.current.committed) {
        commitActiveProbeAction();
      }

      const hit = raycastSessionPatientBody(clientX, clientY);
      if (!hit) return false;

      let targetEntry: FppBayEquipEntry | undefined;
      let targetProbeId: string | null = null;
      if (curAct.selectedProbeId) {
        for (const eq of fppEquipBayMap.values()) {
          if (eq.selectedProbeId && eq.mode === 'placed_bed') {
            targetEntry = eq;
            targetProbeId = eq.selectedProbeId;
            break;
          }
        }
      } else if (
        activeEntry.sprite === 'infrared_lamp' ||
        (activeEntry.probeAnchors.length === 1 && hasDeviceProbes(activeEntry.sprite))
      ) {
        targetEntry = activeEntry;
        targetProbeId = activeEntry.probeAnchors[0]?.id ?? 'head';
      }
      if (!targetEntry || !targetProbeId) return false;

      setProbeReticlePose(hit);
      const act = fppProbeActionRef.current;
      act.active = true;
      act.instanceId = targetEntry.instanceId;
      act.probeId = targetProbeId;
      act.sprite = targetEntry.sprite;
      act.elapsed = 0;
      act.duration = 0.56;
      act.bayX = hit.bayX;
      act.bayY = hit.bayY;
      act.bayZ = hit.bayZ;
      act.nx = hit.nx;
      act.ny = hit.ny;
      act.nz = hit.nz;
      act.boneName = hit.boneName;
      act.blx = hit.blx;
      act.bly = hit.bly;
      act.blz = hit.blz;
      act.bnx = hit.bnx;
      act.bny = hit.bny;
      act.bnz = hit.bnz;
      act.committed = false;
      return true;
    };

    const handleFppTap = (clientX: number, clientY: number) => {
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode === 'held') return;
      }
      const fpp = fppCamRef.current;
      const pfX = Math.sin(fpp.patientFacing);
      const pfZ = Math.cos(fpp.patientFacing);
      const prX = Math.cos(fpp.patientFacing);
      const prZ = -Math.sin(fpp.patientFacing);
      const dCamX = fpp.posX - fpp.patientX;
      const dCamZ = fpp.posZ - fpp.patientZ;
      const camBayX = dCamX * prX + dCamZ * prZ;
      const camBayZ = dCamX * pfX + dCamZ * pfZ;

      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);

      if (fppEquipLayer.children.length > 0) {
        const hits = _raycaster.intersectObjects(fppEquipLayer.children, true);
        for (const hit of hits) {
          let obj: THREE.Object3D | null = hit.object;
          let tappedScreen = Boolean(hit.object.userData?.isDeviceScreen);
          while (obj && obj !== fppEquipLayer) {
            if (obj.userData?.isDeviceScreen) tappedScreen = true;
            const iid = obj.userData?.fppInstanceId as string | undefined;
            const cid = obj.userData?.fppCatalogId as string | undefined;
            const entry = iid ? fppEquipBayMap.get(iid) : cid ? resolveBayEntry(cid) : undefined;
            if (entry) {
              const surfGap = getBayDeviceSurfaceGap(entry, camBayX, camBayZ);
              if (entry.mode === 'placed_bed') {
                const withinBedReach =
                  fpp.focusBlend > 0.25 ||
                  surfGap <= 1.65 ||
                  Math.hypot(camBayX, camBayZ) <= 2.15;
                if (!withinBedReach) {
                  break;
                }
                for (const eq of fppEquipBayMap.values()) {
                  eq.selectedProbeId = null;
                }
                setProbeReticlePose(null);
                if (tappedScreen || entry.sprite !== 'infrared_lamp') {
                  fpp.consoleTapPulse = 1.0;
                }
                latestRef.current.onFppActiveBedDeviceChange?.(
                  buildActiveDevicePayload(entry, tappedScreen || entry.sprite !== 'infrared_lamp')
                );
                return;
              }
              if (entry.mode === 'placed_room') {
                if (surfGap > 0.30) {
                  break;
                }
                for (const eq of fppEquipBayMap.values()) {
                  eq.selectedProbeId = null;
                }
                setProbeReticlePose(null);
                latestRef.current.onFppActiveBedDeviceChange?.(
                  buildActiveDevicePayload(entry, false)
                );
                return;
              }
              break;
            }
            obj = obj.parent;
          }
        }
      }

      // Check stationary PEMF Magnetotherapy control pedestal when in magnet bed session
      if (fppStationMagState.stationId) {
        const stEntry = itemMeshes.get(fppStationMagState.stationId);
        const magRig = stEntry?.mesh.userData.magnetoRig as MagnetoRigMeta | undefined;
        if (stEntry && stEntry.mesh.visible && magRig?.consoleAnchor) {
          const magHits = _raycaster.intersectObject(stEntry.mesh, true);
          for (const hit of magHits) {
            let obj: THREE.Object3D | null = hit.object;
            let hitConsole = false;
            while (obj && obj !== stEntry.mesh) {
              if (obj.userData?.isMagnetoConsole) {
                hitConsole = true;
                break;
              }
              obj = obj.parent;
            }
            if (hitConsole) {
              magRig.consoleAnchor.getWorldPosition(_magConsoleWorld);
              const distToConsole = Math.hypot(
                _magConsoleWorld.x - fpp.posX,
                _magConsoleWorld.z - fpp.posZ
              );
              if (distToConsole <= 1.60 || fpp.focusBlend > 0.25) {
                for (const eq of fppEquipBayMap.values()) {
                  eq.selectedProbeId = null;
                }
                setProbeReticlePose(null);
                fpp.consoleTapPulse = 1.0;
                soundFx.tap();
                latestRef.current.onFppActiveBedDeviceChange?.(
                  buildMagnetoStationPayload(true)
                );
                return;
              }
              break;
            }
          }
        }
      }

      // Check stationary Electric Tilt Table control pedestal when in tilt table session
      if (fppStationTiltState.stationId) {
        const stEntry = itemMeshes.get(fppStationTiltState.stationId);
        const ttRig = stEntry?.mesh.userData.tiltTableRig as TiltTableRigMeta | undefined;
        if (stEntry && stEntry.mesh.visible && ttRig?.consoleAnchor) {
          const ttHits = _raycaster.intersectObject(stEntry.mesh, true);
          for (const hit of ttHits) {
            let obj: THREE.Object3D | null = hit.object;
            let hitConsole = false;
            while (obj && obj !== stEntry.mesh) {
              if (obj.userData?.isTiltConsole) {
                hitConsole = true;
                break;
              }
              obj = obj.parent;
            }
            if (hitConsole) {
              ttRig.consoleAnchor.getWorldPosition(_tiltConsoleWorld);
              const distToConsole = Math.hypot(
                _tiltConsoleWorld.x - fpp.posX,
                _tiltConsoleWorld.z - fpp.posZ
              );
              if (distToConsole <= 1.60 || fpp.focusBlend > 0.25) {
                for (const eq of fppEquipBayMap.values()) {
                  eq.selectedProbeId = null;
                }
                setProbeReticlePose(null);
                fpp.consoleTapPulse = 1.0;
                soundFx.tap();
                latestRef.current.onFppActiveBedDeviceChange?.(
                  buildTiltStationPayload(true)
                );
                return;
              }
              break;
            }
          }
        }
      }

      // Check stationary rehab/gym consoles (traction table, exercise bike, treadmill, parallel bars, wall bars, pulley, balance)
      if (fppStationGymState.stationId) {
        const stEntry = itemMeshes.get(fppStationGymState.stationId);
        const stUd = stEntry?.mesh.userData;
        const consoleAnchor =
          (stUd?.tractionRig as TractionTableRigMeta | undefined)?.consoleAnchor ??
          (stUd?.bikeRig as BikeStationRigMeta | undefined)?.consoleAnchor ??
          (stUd?.treadmillRig as TreadmillStationRigMeta | undefined)?.consoleAnchor ??
          (stUd?.parallelBarsRig as ParallelBarsRigMeta | undefined)?.consoleAnchor ??
          (stUd?.wallBarsRig as WallBarsRigMeta | undefined)?.consoleAnchor ??
          (stUd?.pulleyRig as PulleyRigMeta | undefined)?.consoleAnchor ??
          (stUd?.balanceStationRig as BalanceStationRigMeta | undefined)?.consoleAnchor;
        if (stEntry && stEntry.mesh.visible && consoleAnchor) {
          const gymHits = _raycaster.intersectObject(stEntry.mesh, true);
          for (const hit of gymHits) {
            let obj: THREE.Object3D | null = hit.object;
            let hitConsole = false;
            while (obj && obj !== stEntry.mesh) {
              const ud = obj.userData;
              if (
                ud?.isTractionConsole ||
                ud?.isBikeConsole ||
                ud?.isTreadmillConsole ||
                ud?.isParallelBarsConsole ||
                ud?.isWallBarsConsole ||
                ud?.isPulleyConsole ||
                ud?.isBalanceConsole
              ) {
                hitConsole = true;
                break;
              }
              obj = obj.parent;
            }
            if (hitConsole) {
              consoleAnchor.getWorldPosition(_gymConsoleWorld);
              const distToConsole = Math.hypot(
                _gymConsoleWorld.x - fpp.posX,
                _gymConsoleWorld.z - fpp.posZ
              );
              if (distToConsole <= 1.85 || fpp.focusBlend > 0.25) {
                for (const eq of fppEquipBayMap.values()) {
                  eq.selectedProbeId = null;
                }
                setProbeReticlePose(null);
                fpp.consoleTapPulse = 1.0;
                soundFx.tap();
                latestRef.current.onFppActiveBedDeviceChange?.(
                  buildGymStationPayload(true)
                );
                return;
              }
              break;
            }
          }
        }
      }

      for (const eq of fppEquipBayMap.values()) {
        eq.selectedProbeId = null;
      }
      setProbeReticlePose(null);
      if (latestRef.current.fppActiveDevice) {
        latestRef.current.onFppActiveBedDeviceChange?.(null);
      }
    };

    const interactFppPrimary = () => {
      if (!fppCamRef.current.activeId) return;
      if (latestRef.current.fppActiveDevice) return;
      for (const eq of fppEquipBayMap.values()) {
        if (eq.mode === 'held') {
          placeFppHeldDevice();
          return;
        }
      }
      if (lastFppHandshakeReady) {
        triggerFppHandshake();
        return;
      }
      if (lastFppNearKey) {
        if (lastFppNearKey.startsWith('mag_') && fppStationMagState.stationId) {
          openStationConsole(fppStationMagState.stationId);
          return;
        }
        if (lastFppNearKey.startsWith('tilt_') && fppStationTiltState.stationId) {
          openStationConsole(fppStationTiltState.stationId);
          return;
        }
        if (lastFppNearKey.startsWith('gym_') && fppStationGymState.stationId) {
          openStationConsole(fppStationGymState.stationId);
          return;
        }
        const nearId = lastFppNearKey.split('|')[0];
        if (nearId) {
          grabFppDevice(nearId);
        }
      }
    };

    sceneHooksRef.current = {
      rebuildWorld,
      syncItems,
      syncDraft,
      screenToGrid,
      screenToWallSlot,
      hitTestPatient,
      hitTestDeployedPatient,
      hitTestPlacedItem,
      hitTestPlacedItemDetail,
      hitTestWorldTreeDetail,
      hitTestLockedRoomDetail,
      hitTestFppDevice,
      handleFppTap,
      startFppProbeDrag,
      moveFppProbeDrag,
      endFppProbeDrag,
      hoverFppProbePlacement,
      tryPlaceSelectedProbeAtPointer,
      getRayGroundDistSq,
      hitTestDraftGhost,
      getPanVectors,
      updateFppHandsAppearance: fppHands.updateAppearance,
      grabFppDevice,
      placeFppHeldDevice,
      returnFppDevice,
      updateFppBedDevice,
      openStationConsole,
      triggerFppHandshake,
      interactFppPrimary,
    };
    if (fppCommandRef) {
      fppCommandRef.current = {
        grabDevice: grabFppDevice,
        placeHeldDevice: placeFppHeldDevice,
        returnDevice: returnFppDevice,
        updateActiveBedDevice: updateFppBedDevice,
        openStationConsole,
        triggerHandshake: triggerFppHandshake,
      };
    }

    const onResize = () => {
      if (!container || disposed) return;
      const rawW = container.clientWidth;
      const rawH = container.clientHeight;
      if (rawW <= 0 || rawH <= 0) return;
      containerW = rawW;
      containerH = rawH;
      const w = containerW;
      const h = containerH;
      if (!isContextLost && !gl.isContextLost()) {
        const curDpr = getTargetDpr(w, h);
        renderer.setPixelRatio(curDpr);
        renderer.setSize(w, h);
      }
      lastOverlaySig = '';
      updateCameraTransform();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const afterDraw = (next: () => void) => {
      if (!isSoftwareGl || !('fenceSync' in gl)) {
        setTimeout(next, 80);
        return;
      }
      const gl2 = gl as WebGL2RenderingContext;
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl2.deleteSync(sync);
          return;
        }
        if (!sync) {
          setTimeout(next, 80);
          return;
        }
        const status = gl2.clientWaitSync(sync, 0, 0);
        if (status === gl2.ALREADY_SIGNALED || status === gl2.CONDITION_SATISFIED) {
          gl2.deleteSync(sync);
          setTimeout(next, 80);
        } else {
          setTimeout(poll, 16);
        }
      };
      poll();
    };

    let disposed = false;
    let rafId = 0;
    let lastMs = performance.now();
    const doorActorsPool: DoorActorInput[] = [];
    const doorActorsScratch: DoorActorInput[] = [];
    const activePatientIds = new Set<string>();
    const activeStaffIds = new Set<string>();
    const stationOccupantMap = new Map<
      string,
      { patient: PatientEntity; bedPhase?: string; lieBlend: number }
    >();
    const playerStaffSpec: StaffMember = {
      id: 'player_main',
      role: 'therapist',
      nameAr: 'طالب ثيراسون',
      nameEn: 'Therason Student',
      hired: true,
      hireCost: 0,
      gridX: 7,
      gridY: 14,
      targetX: 7,
      targetY: 14,
      path: [],
      skinTone: PLAYER_DEFAULT_SKIN,
      hairColor: '#18100c',
      scrubColor: '#0284c7',
      facing: 1,
      walkPhase: 0,
      state: 'idle',
    };

    let cachedUnlockedRoomsSig = '';
    const cachedUnlockedRoomsSet = new Set<string>();
    const getUnlockedRoomsSet = (curRooms: ClinicRoom[]) => {
      let sig = '';
      for (let i = 0; i < curRooms.length; i++) {
        if (curRooms[i].unlocked) sig += curRooms[i].id + ',';
      }
      if (sig !== cachedUnlockedRoomsSig) {
        cachedUnlockedRoomsSig = sig;
        cachedUnlockedRoomsSet.clear();
        for (let i = 0; i < curRooms.length; i++) {
          if (curRooms[i].unlocked) cachedUnlockedRoomsSet.add(curRooms[i].id);
        }
      }
      return cachedUnlockedRoomsSet;
    };

    let cachedProfileInput: PlayerCharacterConfig | undefined;
    let cachedActiveProfile = normalizePlayerProfile(latestRef.current.playerProfile);
    let cachedActiveOutfitMeta = resolvePlayerOutfitMeta(cachedActiveProfile.outfitId);
    let cachedDeskSig = '';
    let cachedDeskPose: ReturnType<typeof getReceptionDeskPose> | null = null;

    const placedItemByIdScratch = new Map<string, PlacedItem>();
    let cachedDeskItem: PlacedItem | undefined;
    let cachedCoffeeTableItem: PlacedItem | undefined;
    let lastFppBackdropPoseKey = '';

    const syncAndAnimateActors = (timeSec: number, dt: number, pureFppId: string | null = null) => {
      if (!glbRegistry.coreReady) return;
      actorsOrEquipMoving = false;
      const {
        patients: curPatients,
        staff: curStaff,
        placedItems: curItems,
        catalogMap: cMap,
        firstPersonPatientId: curFppId,
        fppPosture: curFppPosture,
        speakingPatientId: curSpeakId,
        selectedBedPatientId: curSelBedId,
        selectedTreatmentWaitPatientId: curSelTreatWaitId,
      } = latestRef.current;
      placedItemByIdScratch.clear();
      cachedDeskItem = undefined;
      cachedCoffeeTableItem = undefined;
      for (let i = 0; i < curItems.length; i++) {
        const it = curItems[i];
        placedItemByIdScratch.set(it.instanceId, it);
        if (!cachedDeskItem && it.catalogId === 'reception_desk') cachedDeskItem = it;
        else if (!cachedCoffeeTableItem && it.catalogId === 'coffee_table') cachedCoffeeTableItem = it;
      }
      const fppBlendNow = fppCamRef.current.blend;
      const fppSmoothNow =
        fppBlendNow * fppBlendNow * fppBlendNow * (fppBlendNow * (fppBlendNow * 6 - 15) + 10);

      const curRooms = latestRef.current.rooms;
      let obstacles = walkerObstacles;
      const unlockedSet = getUnlockedRoomsSet(curRooms);
      const worldDoors = worldHandle ? worldHandle.doors : [];

      if (!pureFppId) {
        const obsRes = getWalkerObstacles(
          curRooms,
          curItems,
          latestRef.current.removedTreeIds || []
        );
        obstacles = obsRes.obstacles;
        const layoutChanged = obsRes.changed;

        if (layoutChanged) {
          // Immediately reroute walking staff around placed/moved/sold furniture
          for (const sr of staffRigs.values()) {
            if (sr.recMode === 'desk') continue;
            if (!isTileWalkable(sr.gx, sr.gy, 0.21, obstacles)) {
              const safe = findNearestWalkableTile(sr.gx, sr.gy, 0.22, obstacles);
              sr.gx = safe.x;
              sr.gy = safe.y;
            }
            if (sr.path.length > 0) {
              const dest = sr.path[sr.path.length - 1];
              sr.path = findGridPath(
                sr.gx,
                sr.gy,
                dest.x,
                dest.y,
                curRooms,
                curItems,
                walkerFootprints,
                obstacles
              );
              sr.stuckTimer = 0;
            }
          }
        }

        // Reset interactive water cooler parts & reception desk placed file each frame before active actors update them
        let showDeskPlacedFile = false;
        for (const sr of staffRigs.values()) {
          if (
            sr.recMode !== undefined &&
            ((sr.recDeskFileTimer ?? 0) > 0 || (sr.recMode === 'placing_file' && !sr.recHoldingFile))
          ) {
            showDeskPlacedFile = true;
            break;
          }
        }
        for (const [itemId, entryItem] of itemMeshes.entries()) {
          const rd = entryItem.mesh.userData.receptionDesk as ReceptionDeskRigMeta | undefined;
          if (rd) {
            rd.deskFile.visible = showDeskPlacedFile;
          }
          const wc = entryItem.mesh.userData.waterCooler as WaterCoolerRigMeta | undefined;
          if (!wc) continue;
          wc.alcoveCup.visible = false;
          wc.stream.visible = false;
          wc.bubble.visible = false;
          const keepReturn = coolerReturnUntil.get(itemId);
          wc.returnedCup.visible = keepReturn !== undefined && timeSec < keepReturn;
        }
      }

      // Animate articulated medical bed rigs (PEMF solenoid carriage + motorized tilt table) in both Clinic & FPP modes
      stationOccupantMap.clear();
      for (let i = 0; i < curPatients.length; i++) {
        const pt = curPatients[i];
        if (pt.state !== 'treated_leaving' && pt.assignedStationId) {
          const rigEntry = patientRigs.get(pt.id);
          stationOccupantMap.set(pt.assignedStationId, {
            patient: pt,
            bedPhase: rigEntry?.bedPhase,
            lieBlend: rigEntry?.lieBlend ?? (pt.state === 'in_treatment' ? 1 : 0),
          });
        }
      }
      for (const [itemId, entryItem] of itemMeshes.entries()) {
        if (pureFppId && !entryItem.mesh.visible) continue;
        const mag = entryItem.mesh.userData.magnetoRig as MagnetoRigMeta | undefined;
        if (mag) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) {
            stationMagMap.delete(itemId);
          }
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stationState = stationMagMap.get(itemId);
          const fppRunning = isFppStation
            ? fppStationMagState.isRunning
            : Boolean(stationState?.isRunning);
          const isPatientLying = Boolean(occ && occ.bedPhase === 'lying' && occ.lieBlend >= 0.88);
          const isTreatingLying = isFppStation
            ? Boolean(fppRunning && isPatientLying)
            : Boolean(occ && (occ.patient.state === 'in_treatment' || fppRunning) && isPatientLying);
          const isWaitingForLie = Boolean(isFppStation && fppRunning && !isPatientLying);

          const activeParams = isFppStation
            ? fppStationMagState.deviceParams
            : stationState?.deviceParams;
          const zone = activeParams?.magnetZone ?? 'SCAN';
          const mode = activeParams?.mode ?? 'PULSED';
          const mT = Number(activeParams?.intensity ?? 45);
          const freqHz = Number(activeParams?.freqHz ?? 25);
          const scanSpeedLevel = Math.max(1, Math.min(3, Number(activeParams?.speed ?? 2)));

          let targetX = 0.38;
          let maxSpeedX = 0.24;

          if (isTreatingLying) {
            if (zone === 'CERVICAL') {
              targetX = -0.42;
            } else if (zone === 'THORACIC') {
              targetX = -0.24;
            } else if (zone === 'LUMBAR') {
              targetX = -0.04;
            } else if (zone === 'KNEE') {
              targetX = 0.25;
            } else {
              const sweepRate = 0.14 + scanSpeedLevel * 0.06;
              mag.scanPhase = (mag.scanPhase + dt * sweepRate) % 2;
              const half = mag.scanPhase % 1;
              const dwell = 0.12;
              let u: number;
              if (half < dwell) u = 0;
              else if (half > 1 - dwell) u = 1;
              else {
                const s = (half - dwell) / (1 - 2 * dwell);
                u = s * s * (3 - 2 * s);
              }
              const posFrac = mag.scanPhase < 1 ? u : 1 - u;
              targetX = THREE.MathUtils.lerp(-0.42, 0.26, posFrac);
              maxSpeedX = 0.16 + scanSpeedLevel * 0.07;
            }
          } else {
            mag.scanPhase = 0;
          }

          const errX = targetX - mag.currentX;
          const desiredVel = THREE.MathUtils.clamp(errX * 4.5, -maxSpeedX, maxSpeedX);
          mag.currentVelX = THREE.MathUtils.damp(mag.currentVelX, desiredVel, 7.5, dt);
          mag.currentX = THREE.MathUtils.clamp(mag.currentX + mag.currentVelX * dt, -0.45, 0.40);
          if (Math.abs(errX) < 0.001 && Math.abs(mag.currentVelX) < 0.002) {
            mag.currentX = targetX;
            mag.currentVelX = 0;
          }
          mag.solenoidRing.position.x = mag.currentX;
          if (Math.abs(mag.currentVelX) > 0.005 || isTreatingLying) {
            actorsOrEquipMoving = true;
          }

          const mT01 = THREE.MathUtils.clamp((mT - 10) / 90, 0, 1);
          let fieldWave = 1;
          if (mode === 'PULSED') {
            const visRate = Math.min(8.5, Math.max(2.0, freqHz * 0.14));
            fieldWave =
              0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * Math.PI * 2 * visRate), 1.6);
          } else if (mode === 'BURST') {
            const burstCycle = (timeSec * 1.4) % 1;
            const gate = burstCycle < 0.45 ? 1 : 0.18;
            fieldWave = gate * (0.55 + 0.45 * Math.sin(timeSec * 28));
          } else {
            fieldWave = 0.85 + 0.15 * Math.sin(timeSec * 6.0);
          }

          const targetGlow = isTreatingLying
            ? 0.65 + (0.75 + mT01 * 0.85) * fieldWave
            : isWaitingForLie
              ? 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(timeSec * 5.0))
              : occ
                ? 0.36
                : 0.22;
          mag.coilMat.emissiveIntensity = THREE.MathUtils.damp(
            mag.coilMat.emissiveIntensity,
            targetGlow,
            8.5,
            dt
          );

          const targetFluxOpacity = isTreatingLying ? (0.14 + mT01 * 0.28) * fieldWave : 0;
          mag.fluxMat.opacity = THREE.MathUtils.damp(mag.fluxMat.opacity, targetFluxOpacity, 9.0, dt);

          const ledHex = isTreatingLying ? 0x10b981 : isWaitingForLie ? 0xf59e0b : 0x38bdf8;
          mag.ledMat.color.setHex(ledHex);
          mag.ledMat.emissive.setHex(ledHex);
          mag.ledMat.emissiveIntensity = isTreatingLying
            ? 0.95 + 0.35 * fieldWave
            : isWaitingForLie
              ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 6.0))
              : 0.48;
        }
        const tt = entryItem.mesh.userData.tiltTableRig as TiltTableRigMeta | undefined;
        if (tt) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) {
            stationTiltMap.delete(itemId);
          }
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stationState = stationTiltMap.get(itemId);
          const fppRunning = isFppStation
            ? fppStationTiltState.isRunning
            : Boolean(stationState?.isRunning);
          const isPatientLying = Boolean(occ && occ.bedPhase === 'lying' && occ.lieBlend >= 0.88);
          const isStandingFallback = Boolean(
            occ &&
              !fppRunning &&
              (occ.patient.sessionPosture === 'standing' ||
                (isFppStation && curFppPosture === 'standing')) &&
              isPatientLying
          );
          const activeParams = isFppStation
            ? fppStationTiltState.deviceParams
            : stationState?.deviceParams;
          const speedLvl = Math.max(1, Math.min(3, Number(activeParams?.speed ?? 2)));
          const reqTiltDeg = THREE.MathUtils.clamp(Number(activeParams?.tiltDeg ?? 45), 0, 85);
          const isWaitingForLie = Boolean(isFppStation && fppRunning && !isPatientLying);

          let targetDeg = 0;
          if (!occ) {
            targetDeg = 28;
          } else if (isFppStation) {
            if (fppRunning && isPatientLying) {
              targetDeg = reqTiltDeg;
            } else if (isStandingFallback) {
              targetDeg = 75;
            } else {
              targetDeg = 0;
            }
          } else if (
            (occ.patient.state === 'in_treatment' || fppRunning || occ.patient.sessionPosture === 'standing') &&
            isPatientLying
          ) {
            targetDeg = Number(activeParams?.tiltDeg ?? 65);
          }

          const degPerSec = !occ ? 24 : speedLvl === 1 ? 4.5 : speedLvl === 2 ? 7.5 : 11.0;
          const diffDeg = targetDeg - tt.currentDeg;
          const maxStep = degPerSec * dt;
          if (Math.abs(diffDeg) <= maxStep) {
            tt.currentDeg = targetDeg;
          } else {
            tt.currentDeg += Math.sign(diffDeg) * maxStep;
          }
          const isMovingNow = Math.abs(targetDeg - tt.currentDeg) > 0.25;
          if (isMovingNow) {
            actorsOrEquipMoving = true;
          }
          if (isFppStation) {
            fppStationTiltState.isMotorMoving = isMovingNow;
          }

          tt.currentTiltAlpha = THREE.MathUtils.clamp(tt.currentDeg / 55, 0, 1);
          const degRad = THREE.MathUtils.degToRad(tt.currentDeg);
          const cosPhi = Math.cos(degRad);
          const sinPhi = Math.sin(degRad);
          const tableCenterY = 0.45 + 0.62 * sinPhi;

          tt.tiltGroup.position.y = tableCenterY;
          tt.tiltGroup.rotation.z = -degRad;
          tt.strapsGroup.visible =
            tt.currentDeg > 4 || Boolean(occ && isFppStation && fppRunning && isPatientLying);

          // Exact telescopic hydraulic ram span from base mount (-0.04, 0.24) to deck underside (0.16, -0.02)
          const bx = -0.04;
          const by = 0.24;
          const tx = 0.16 * cosPhi - 0.02 * sinPhi;
          const ty = tableCenterY - 0.16 * sinPhi - 0.02 * cosPhi;
          const rdx = tx - bx;
          const rdy = ty - by;
          const ramLen = Math.max(0.18, Math.hypot(rdx, rdy));
          tt.ramMesh.position.set((bx + tx) * 0.5, (by + ty) * 0.5, 0);
          tt.ramMesh.rotation.z = Math.atan2(-rdx, rdy);
          tt.ramMesh.scale.y = ramLen / 0.44;

          const ledHex = isWaitingForLie
            ? 0xf59e0b
            : (isFppStation && fppRunning && isPatientLying) || tt.currentDeg > 5
              ? 0x10b981
              : 0x38bdf8;
          tt.ledMat.color.setHex(ledHex);
          tt.ledMat.emissive.setHex(ledHex);
          tt.ledMat.emissiveIntensity = isWaitingForLie
            ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 6.0))
            : isMovingNow
              ? 0.95 + 0.3 * Math.sin(timeSec * 8.0)
              : (isFppStation && fppRunning) || tt.currentDeg > 5
                ? 0.92
                : 0.48;
        }

        // Articulated Traction & Rehab Gym Rigs (clinic 2.5D + FPP)
        const tr = entryItem.mesh.userData.tractionRig as TractionTableRigMeta | undefined;
        if (tr) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) stationGymMap.delete(itemId);
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stState = stationGymMap.get(itemId);
          const running = isFppStation ? fppStationGymState.isRunning : Boolean(stState?.isRunning);
          const isLying = Boolean(occ && occ.bedPhase === 'lying' && occ.lieBlend >= 0.88);
          const isActive = isFppStation
            ? running && isLying
            : Boolean(occ && (occ.patient.state === 'in_treatment' || running) && isLying);
          const ap = isFppStation ? fppStationGymState.deviceParams : stState?.deviceParams;
          const tensionKg = Number(ap?.tensionKg ?? 22);
          const isInterm = (ap?.mode ?? 'INTERM') === 'INTERM';
          const pullWave = isInterm ? 0.5 + 0.5 * Math.sin(timeSec * 1.15) : 1;
          const targetSlide = isActive ? (tensionKg / 45) * 0.085 * pullWave : 0;
          tr.currentSlideX = THREE.MathUtils.damp(tr.currentSlideX, targetSlide, 7.0, dt);
          tr.lumbarSlideGroup.position.x = tr.currentSlideX;
          if (isActive) {
            tr.winchDrum.rotation.z += dt * (0.8 + pullWave * 1.4);
            actorsOrEquipMoving = true;
          }
          const ledHex = isActive ? 0x10b981 : isFppStation && running ? 0xf59e0b : 0x38bdf8;
          tr.ledMat.color.setHex(ledHex);
          tr.ledMat.emissive.setHex(ledHex);
          tr.ledMat.emissiveIntensity = isActive ? 1.05 : 0.45;
        }

        const bk = entryItem.mesh.userData.bikeRig as BikeStationRigMeta | undefined;
        if (bk) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) stationGymMap.delete(itemId);
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stState = stationGymMap.get(itemId);
          const running = isFppStation ? fppStationGymState.isRunning : Boolean(stState?.isRunning);
          const isActive = isFppStation
            ? running
            : Boolean(occ && (occ.patient.state === 'in_treatment' || occ.patient.state === 'in_exam' || running));
          const ap = isFppStation ? fppStationGymState.deviceParams : stState?.deviceParams;
          const rpm = Number(ap?.rpm ?? 62);
          if (isActive) {
            const omega = (rpm / 60) * Math.PI * 2;
            bk.crankGroup.rotation.z -= dt * omega;
            bk.wheelMesh.rotation.z -= dt * omega * 2.2;
            actorsOrEquipMoving = true;
          }
          bk.screenMat.emissiveIntensity = isActive ? 0.92 : 0.35;
        }

        const tm = entryItem.mesh.userData.treadmillRig as TreadmillStationRigMeta | undefined;
        if (tm) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) stationGymMap.delete(itemId);
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stState = stationGymMap.get(itemId);
          const running = isFppStation ? fppStationGymState.isRunning : Boolean(stState?.isRunning);
          const isActive = isFppStation
            ? running
            : Boolean(occ && (occ.patient.state === 'in_treatment' || occ.patient.state === 'in_exam' || running));
          const ap = isFppStation ? fppStationGymState.deviceParams : stState?.deviceParams;
          const spd = Number(ap?.speed ?? 2.8);
          const incPct = Number(ap?.inclinePct ?? 2);
          const targetTilt = incPct * 0.0085;
          tm.deckTiltGroup.rotation.z = THREE.MathUtils.damp(tm.deckTiltGroup.rotation.z, targetTilt, 6.0, dt);
          if (isActive) {
            tm.beltPhase = (tm.beltPhase + dt * spd * 0.32) % 1;
            const span = 1.12;
            for (let si = 0; si < tm.beltSlats.length; si++) {
              const frac = (tm.beltPhase + si / tm.beltSlats.length) % 1;
              tm.beltSlats[si].position.x = -0.10 - (frac - 0.5) * span;
            }
            actorsOrEquipMoving = true;
          }
          tm.screenMat.emissiveIntensity = isActive ? 0.95 : 0.35;
        }

        const pb = entryItem.mesh.userData.parallelBarsRig as ParallelBarsRigMeta | undefined;
        if (pb) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) stationGymMap.delete(itemId);
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stState = stationGymMap.get(itemId);
          const ap = isFppStation ? fppStationGymState.deviceParams : stState?.deviceParams;
          const barH = Number(ap?.barHeightCm ?? 85);
          const targetOffY = THREE.MathUtils.clamp((barH - 85) * 0.006, -0.10, 0.14);
          pb.currentOffsetY = THREE.MathUtils.damp(pb.currentOffsetY, targetOffY, 8.0, dt);
          pb.railsGroup.position.y = pb.currentOffsetY;
        }

        const wb = entryItem.mesh.userData.wallBarsRig as WallBarsRigMeta | undefined;
        if (wb) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) stationGymMap.delete(itemId);
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stState = stationGymMap.get(itemId);
          const running = isFppStation ? fppStationGymState.isRunning : Boolean(stState?.isRunning);
          const isActive = isFppStation
            ? running
            : Boolean(occ && (occ.patient.state === 'in_treatment' || running));
          const sy = isActive ? 1.0 + 0.12 * Math.sin(timeSec * 2.2) : 1.0;
          wb.bandsGroup.scale.y = THREE.MathUtils.damp(wb.bandsGroup.scale.y, sy, 8.0, dt);
        }

        const pl = entryItem.mesh.userData.pulleyRig as PulleyRigMeta | undefined;
        if (pl) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) stationGymMap.delete(itemId);
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stState = stationGymMap.get(itemId);
          const running = isFppStation ? fppStationGymState.isRunning : Boolean(stState?.isRunning);
          const isActive = isFppStation
            ? running
            : Boolean(occ && (occ.patient.state === 'in_treatment' || running));
          const ap = isFppStation ? fppStationGymState.deviceParams : stState?.deviceParams;
          const wKg = Number(ap?.weightKg ?? 7.5);
          const modeStr = String(ap?.mode ?? 'ROW PULL');
          const plateIdx = Math.max(0, Math.min(pl.stackPlates.length - 1, Math.round(wKg / 2.5) - 1));
          const liftAmt = isActive ? (0.5 - 0.5 * Math.cos(timeSec * 2.5)) * 0.14 : 0;
          for (let wi = 0; wi < pl.stackPlates.length; wi++) {
            const moves = wi >= plateIdx;
            pl.stackPlates[wi].position.y = 0.24 + wi * 0.048 + (moves ? liftAmt : 0);
          }
          pl.pinMesh.position.y = 0.24 + plateIdx * 0.048 + liftAmt;
          const targetCarriageY = modeStr === 'LAT PULL' ? 1.56 : modeStr === 'PRESS' ? 1.24 : 0.96;
          pl.carriageGroup.position.y = THREE.MathUtils.damp(pl.carriageGroup.position.y, targetCarriageY, 7.0, dt);
          const pullPull = isActive ? (0.5 - 0.5 * Math.cos(timeSec * 2.5)) * 0.10 : 0;
          pl.handleL.position.x = 0.21 + pullPull;
          pl.handleR.position.x = 0.21 + pullPull;
          if (isActive) actorsOrEquipMoving = true;
        }

        const bs = entryItem.mesh.userData.balanceStationRig as BalanceStationRigMeta | undefined;
        if (bs) {
          const occ = stationOccupantMap.get(itemId);
          if (!occ && !pureFppId) stationGymMap.delete(itemId);
          const isFppStation = Boolean(pureFppId && occ && occ.patient.id === pureFppId);
          const stState = stationGymMap.get(itemId);
          const running = isFppStation ? fppStationGymState.isRunning : Boolean(stState?.isRunning);
          const isActive = isFppStation
            ? running
            : Boolean(occ && (occ.patient.state === 'in_treatment' || running));
          const ap = isFppStation ? fppStationGymState.deviceParams : stState?.deviceParams;
          const lvl = Number(ap?.intensity ?? 2);
          if (isActive) {
            const amp = 0.015 + lvl * 0.012;
            bs.plateGroup.rotation.x = Math.sin(timeSec * 2.1) * amp;
            bs.plateGroup.rotation.z = Math.cos(timeSec * 1.7) * amp;
            actorsOrEquipMoving = true;
          } else {
            bs.plateGroup.rotation.x = THREE.MathUtils.damp(bs.plateGroup.rotation.x, 0, 8.0, dt);
            bs.plateGroup.rotation.z = THREE.MathUtils.damp(bs.plateGroup.rotation.z, 0, 8.0, dt);
          }
          bs.ledMat.emissiveIntensity = isActive ? 0.95 : 0.35;
          bs.screenMat.emissiveIntensity = isActive ? 0.92 : 0.30;
        }
      }

      activePatientIds.clear();
      for (const p of curPatients) {
        if (pureFppId && p.id !== pureFppId) continue;
        activePatientIds.add(p.id);
        let entry = patientRigs.get(p.id);
        const pAppearance = {
          modelKey: p.modelKey,
          skinTone: p.skinTone,
          hairColor: p.hairColor,
          shirtColor: p.shirtColor,
          pantsColor: p.pantsColor,
          hasHijab: p.hasHijab,
          hasNiqab: p.hasNiqab,
          hasTurban: p.hasTurban,
          outfitStyle: p.outfitStyle,
          shirtStyle: p.shirtStyle,
          heightScale: p.heightScale,
          buildScale: p.buildScale,
          eyewearStyle: p.eyewearStyle,
          eyewearColor: p.eyewearColor,
          facialHairStyle: p.facialHairStyle,
          headwearStyle: p.headwearStyle,
          orthosisType: p.orthosisType ?? p.clinicalCase.orthosisType ?? 'none',
          age: p.clinicalCase.age,
          hasBeard: p.hasBeard,
          isFemale: p.clinicalCase.gender === 'female',
          variantSeed: hashActorId(p.id),
          mobilityAid: p.clinicalCase.mobilityAid || 'none',
          isStaff: false,
          ...pbrCharMaps,
        };
        if (entry && !entry.rig.isSkinnedGlb && isGrab3dReadyForAppearance(pAppearance)) {
          const upgraded = createHumanoid3D(pAppearance);
          if (upgraded.isSkinnedGlb) {
            upgraded.root.position.copy(entry.rig.root.position);
            upgraded.root.rotation.copy(entry.rig.root.rotation);
            actorsLayer.remove(entry.rig.root);
            disposeHumanoid3D(entry.rig);
            actorsLayer.add(upgraded.root);
            entry.rig = upgraded;
            if (fppBoneCachePid === p.id) {
              fppBoneCachePid = null;
              fppBoneCacheMap.clear();
              fppObjToBoneKey.clear();
            }
          }
        }
        if (!entry) {
          const rig = createHumanoid3D(pAppearance);
          actorsLayer.add(rig.root);
          entry = {
            rig,
            visX: p.gridX + 0.5,
            visZ: p.gridY + 0.5,
            leadX: p.gridX,
            leadZ: p.gridY,
            lastLogicalX: p.gridX,
            lastLogicalZ: p.gridY,
            groundY: getSurfaceElevation(p.gridX + 0.5, p.gridY + 0.5).actorY,
            stairClimb: 0,
            vx: 0,
            vz: 0,
            walkPhase: 0,
            walkBlend: 0,
            sitBlend: 0,
            lieBlend: 0,
            bodyRoll: 0,
            proneBlend: 0,
            rightSideBlend: 0,
            leftSideBlend: 0,
            doorPush: 0,
            facingRad: -Math.PI / 2,
            turnLean: 0,
            actorSeed:
              p.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) & 0xffff,
          };
          patientRigs.set(p.id, entry);
        } else if (p.gridX !== entry.lastLogicalX || p.gridY !== entry.lastLogicalZ) {
          entry.leadX = p.gridX;
          entry.leadZ = p.gridY;
          entry.lastLogicalX = p.gridX;
          entry.lastLogicalZ = p.gridY;
        }

        if (p.state === 'arriving_by_vehicle') {
          entry.visX = p.gridX + 0.5;
          entry.visZ = p.gridY + 0.5;
          entry.groundY = getSurfaceElevation(entry.visX, entry.visZ).actorY;
          entry.rig.root.visible = false;
          entry.rig.root.scale.set(1, 1, 1);
          entry.walkBlend = 0;
          entry.sitBlend = 0;
          entry.lieBlend = 0;
          entry.vx = 0;
          entry.vz = 0;
          continue;
        }

        const isVehicleTransfer =
          p.state === 'exiting_vehicle' || p.state === 'boarding_vehicle';
        const isWaitingPickup = p.state === 'waiting_for_pickup';
        entry.rig.root.visible = true;
        // Full 1:1 natural scale at all times — duck gently through the raksha/car doorway instead of popping!
        entry.rig.root.scale.set(1, 1, 1);
        let vehicleDuck = 0;
        if (p.state === 'exiting_vehicle') {
          const et = THREE.MathUtils.clamp((p.transportTimer || 0) / 1350, 0, 1);
          // Smoothly crouch out of the doorway during the first 48%, then stand upright naturally
          vehicleDuck = et < 0.48 ? Math.sin(((0.48 - et) / 0.48) * (Math.PI * 0.5)) * 0.92 : 0;
        } else if (p.state === 'boarding_vehicle') {
          const bt = THREE.MathUtils.clamp((p.transportTimer || 0) / 1150, 0, 1);
          // Walk cleanly up to the door, then duck gently in during the final 45%
          vehicleDuck = bt > 0.55 ? Math.sin(((bt - 0.55) / 0.45) * (Math.PI * 0.5)) * 0.95 : 0;
        }

        const isFppTarget = curFppId === p.id;
        const isAtStation =
          (p.state === 'ready_for_exam' || p.state === 'in_exam' || p.state === 'in_treatment') &&
          p.path.length === 0;
        const station = p.assignedStationId
          ? placedItemByIdScratch.get(p.assignedStationId) ?? null
          : null;
        const stationCat = station ? cMap.get(station.catalogId) : null;
        const spr = stationCat?.sprite;

        const isLyingStation = Boolean(
          isAtStation &&
            station &&
            (spr === 'treatment_bed' ||
              spr === 'traction_table' ||
              spr === 'magnetotherapy' ||
              spr === 'exercise_mat' ||
              spr === 'tilt_table')
        );
        const hScale = p.heightScale || 1;
        const bScale = p.buildScale || 1;
        const stationMeshEntry = station ? itemMeshes.get(station.instanceId) : undefined;
        const tiltRig = stationMeshEntry?.mesh.userData.tiltTableRig as TiltTableRigMeta | undefined;
        const tiltAlpha =
          spr === 'tilt_table'
            ? tiltRig
              ? tiltRig.currentTiltAlpha
              : p.state === 'in_treatment' && entry?.bedPhase === 'lying'
                ? 1
                : 0
            : 0;

        // Natural 2-stage human bed posture rolling (never snaps like a robot!)
        // Always finish reclining to supine BEFORE rolling onto side/prone, and roll back to supine BEFORE sitting up.
        let targetBodyRoll = 0;
        let targetProne = 0;
        let targetRight = 0;
        let targetLeft = 0;
        const effClinicPosture: FppPatientPosture = isFppTarget
          ? curFppPosture ?? p.sessionPosture ?? 'sitting'
          : p.sessionPosture ?? (p.state === 'in_treatment' ? 'supine' : 'sitting');
        const rollReadyOnBed = !isLyingStation || entry.lieBlend >= 0.90;
        if (isLyingStation && (isFppTarget || p.sessionPosture) && rollReadyOnBed) {
          if (effClinicPosture === 'prone') {
            if (!entry.bedRollSign) {
              entry.bedRollSign = entry.actorSeed % 2 === 0 ? 1 : -1;
            }
            targetBodyRoll =
              entry.bodyRoll > 0.25
                ? Math.PI
                : entry.bodyRoll < -0.25
                  ? -Math.PI
                  : entry.bedRollSign * Math.PI;
            targetProne = 1;
          } else if (effClinicPosture === 'right_side') {
            targetBodyRoll = -Math.PI / 2;
            targetRight = 1;
          } else if (effClinicPosture === 'left_side') {
            targetBodyRoll = Math.PI / 2;
            targetLeft = 1;
          }
        }
        // Natural human S-curve roll pacing: gentle start, confident push through side, soft cushion settle at end
        const rollDelta = targetBodyRoll - entry.bodyRoll;
        const absRollDelta = Math.abs(rollDelta);
        const humanRollSpeed =
          absRollDelta < 0.35
            ? THREE.MathUtils.lerp(0.45, 0.90, absRollDelta / 0.35)
            : absRollDelta > 2.4
              ? 1.05
              : 1.32;
        const maxRollStep = Math.max(0.006, dt * humanRollSpeed);
        if (absRollDelta <= maxRollStep) {
          entry.bodyRoll = targetBodyRoll;
        } else {
          entry.bodyRoll += Math.sign(rollDelta) * maxRollStep;
        }
        const activeBedRollDelta =
          isLyingStation && entry.lieBlend >= 0.85 ? targetBodyRoll - entry.bodyRoll : 0;
        // Smooth blend flags derived from actual body angle so head turn & shoulder lift follow the real roll
        const absRoll = Math.abs(entry.bodyRoll);
        const derivedProne = THREE.MathUtils.clamp((absRoll - Math.PI * 0.55) / (Math.PI * 0.45), 0, 1);
        const derivedSide = Math.sin(Math.min(Math.PI, absRoll));
        entry.proneBlend = THREE.MathUtils.damp(entry.proneBlend, targetProne > 0.5 ? derivedProne : Math.min(derivedProne, 0.25), 3.4, dt);
        entry.rightSideBlend = THREE.MathUtils.damp(
          entry.rightSideBlend,
          entry.bodyRoll < -0.15 ? derivedSide * (targetRight > 0.5 ? 1 : 0.72) : 0,
          3.4,
          dt
        );
        entry.leftSideBlend = THREE.MathUtils.damp(
          entry.leftSideBlend,
          entry.bodyRoll > 0.15 ? derivedSide * (targetLeft > 0.5 ? 1 : 0.72) : 0,
          3.4,
          dt
        );

        // Gravity/contact solver in humanoid3d.ts is the single source of truth for bed height (zero double-counting!)
        const postureHeightLift = 0;
        const bedMattressTop = spr === 'exercise_mat' ? 0.066 : 0.52;
        const tiltDegRad =
          spr === 'tilt_table'
            ? tiltRig
              ? THREE.MathUtils.degToRad(tiltRig.currentDeg)
              : p.state === 'in_treatment' && entry?.bedPhase === 'lying'
                ? THREE.MathUtils.degToRad(65)
                : 0
            : 0;
        const tiltCosPhi = Math.cos(tiltDegRad);
        const tiltSinPhi = Math.sin(tiltDegRad);
        const tiltTableCenterY = 0.45 + 0.62 * tiltSinPhi;
        const tiltFootLocalX = 0.67 * hScale;
        const tiltNormLocalY = THREE.MathUtils.lerp(0.212, 0.180, tiltSinPhi);
        const lyingHeight =
          spr === 'tilt_table'
            ? tiltTableCenterY - tiltFootLocalX * tiltSinPhi + tiltNormLocalY * tiltCosPhi
            : bedMattressTop + 0.142 + postureHeightLift;
        const bedBodyZOffset =
          spr === 'tilt_table'
            ? tiltFootLocalX * tiltCosPhi + tiltNormLocalY * tiltSinPhi
            : undefined;
        // Exact inner bed bounds relative to bedCenterX so ZERO patient heads/feet clip past frames!
        const bedHeadLimitX =
          spr === 'traction_table'
            ? -0.67
            : spr === 'magnetotherapy'
              ? -0.75
              : spr === 'tilt_table'
                ? -0.77
                : spr === 'exercise_mat'
                  ? -0.77
                  : -0.838;
        const bedFootLimitX =
          spr === 'traction_table'
            ? 0.62
            : spr === 'magnetotherapy'
              ? 0.73
              : spr === 'tilt_table'
                ? 0.742
                : spr === 'exercise_mat'
                  ? 0.77
                  : 0.838;
        const bedPillowX =
          spr === 'traction_table'
            ? -0.54
            : spr === 'magnetotherapy'
              ? -0.60
              : spr === 'tilt_table'
                ? -0.61
                : spr === 'exercise_mat'
                  ? -0.62
                  : -0.66;
        const tiltPitch =
          spr === 'tilt_table' ? -Math.PI / 2 + tiltDegRad : -Math.PI / 2;
        const isBikeStation = Boolean(isAtStation && station && spr === 'exercise_bike');
        const isActiveGaitStation = Boolean(
          isAtStation && station && (spr === 'treadmill' || spr === 'parallel_bars')
        );

        const isSeatedWait =
          (p.state === 'waiting_checkin' || p.state === 'waiting_in_treatment') &&
          p.isSeatedWait !== false;
        const seatItemId = p.waitingSeatKey
          ? p.waitingSeatKey.slice(0, p.waitingSeatKey.lastIndexOf('_'))
          : undefined;
        const anchorSeatX =
          (isSeatedWait ||
            ((p.state === 'walking_to_wait' || p.state === 'walking_to_treatment_wait') &&
              p.isSeatedWait !== false)) &&
          p.targetX !== undefined
            ? p.targetX
            : p.gridX;
        const anchorSeatY =
          (isSeatedWait ||
            ((p.state === 'walking_to_wait' || p.state === 'walking_to_treatment_wait') &&
              p.isSeatedWait !== false)) &&
          p.targetY !== undefined
            ? p.targetY
            : p.gridY;
        const seatWorldX = anchorSeatX + 0.5 + (p.seatOffsetX || 0);
        const seatWorldZ = anchorSeatY + 0.5 + (p.seatOffsetZ || 0);
        let targetX = seatWorldX;
        let targetZ = seatWorldZ;
        let stationFacing: number | null = null;
        let bedDesiredFacing: number | null = null;
        let bedForcedFacing: number | null = null;
        let bedTargetLie = 0;
        let bedTargetSit = false;
        let bedSeatH = bedMattressTop;
        let bedAllowsWalk = true;
        let bedDirectPos = false;
        let bedDirectX = seatWorldX;
        let bedDirectZ = seatWorldZ;

        if (isSeatedWait && seatItemId) {
          entry.lastSeatItemId = seatItemId;
          entry.lastSeatX = seatWorldX;
          entry.lastSeatZ = seatWorldZ;
          entry.lastSeatHeight = p.seatHeight ?? 0.375;
        } else if (
          entry.lastSeatItemId &&
          entry.sitBlend < 0.06 &&
          (entry.lastSeatX === undefined ||
            Math.hypot(entry.lastSeatX - entry.visX, (entry.lastSeatZ ?? entry.visZ) - entry.visZ) > 0.95)
        ) {
          entry.lastSeatItemId = undefined;
        }

        // Strict 3-phase chair seating choreography:
        // Phase 1: Walk forward facing velocity all the way to the approach tile (chair stays solid).
        // Phase 2: Stop at approach tile and rotate cleanly in place to face outward (seatFacingRad).
        // Phase 3: Only once aligned, glide straight back onto cushion while sitBlend rises (walkBlend = 0).
        const headingToChair =
          (p.state === 'walking_to_wait' ||
            p.state === 'waiting_checkin' ||
            p.state === 'walking_to_treatment_wait' ||
            p.state === 'waiting_in_treatment') &&
          p.isSeatedWait !== false &&
          p.seatApproachX !== undefined &&
          p.seatApproachY !== undefined &&
          p.seatFacingRad !== undefined;
        const appWorldX = p.seatApproachX !== undefined ? p.seatApproachX + 0.5 : seatWorldX;
        const appWorldZ = p.seatApproachY !== undefined ? p.seatApproachY + 0.5 : seatWorldZ;
        const distToApp = Math.hypot(appWorldX - entry.visX, appWorldZ - entry.visZ);
        const seatFacingDiff =
          headingToChair && p.seatFacingRad !== undefined
            ? angleDiffAbs(entry.facingRad, p.seatFacingRad)
            : 0;
        const atApproachSpot =
          Boolean(headingToChair) && p.path.length <= 1 && distToApp <= 0.36;
        const inPreSitTurnZone =
          Boolean(headingToChair) &&
          !isSeatedWait &&
          entry.sitBlend < 0.14 &&
          atApproachSpot &&
          seatFacingDiff >= 0.26;
        const inSeatBackingGlide =
          Boolean(headingToChair) &&
          !isSeatedWait &&
          entry.sitBlend < 0.85 &&
          p.path.length <= 1 &&
          (entry.sitBlend >= 0.14 || (atApproachSpot && seatFacingDiff < 0.26));
        const waitSeatedNeedsTurn =
          Boolean(headingToChair) &&
          isSeatedWait &&
          entry.sitBlend < 0.28 &&
          seatFacingDiff >= 0.28;
        if (inPreSitTurnZone || waitSeatedNeedsTurn) {
          targetX = appWorldX;
          targetZ = appWorldZ;
        } else if (inSeatBackingGlide) {
          targetX = seatWorldX;
          targetZ = seatWorldZ;
        } else if (!isAtStation && !isSeatedWait && p.path.length > 0) {
          const wp = p.path[0];
          const ldx = wp.x - entry.leadX;
          const ldz = wp.y - entry.leadZ;
          const ld = Math.hypot(ldx, ldz);
          if (ld > 0.01) {
            const pHasAid =
              Boolean(p.clinicalCase.mobilityAid) && p.clinicalCase.mobilityAid !== 'none';
            const pSpeed = (pHasAid ? 0.96 : 1.20) * dt;
            const adv = Math.min(ld, pSpeed);
            entry.leadX += (ldx / ld) * adv;
            entry.leadZ += (ldz / ld) * adv;
          }
          targetX = entry.leadX + 0.5;
          targetZ = entry.leadZ + 0.5;
        }

        if (isAtStation && station && stationCat) {
          const effW = station.rotation % 2 === 0 ? stationCat.width : stationCat.depth;
          const effD = station.rotation % 2 === 0 ? stationCat.depth : stationCat.width;
          const cx = station.gridX + effW / 2;
          const cz = station.gridY + effD / 2;
          const ry = (-station.rotation * Math.PI) / 2;
          const rotLocal = (lx: number, lz: number) => ({
            x: cx + Math.cos(ry) * lx + Math.sin(ry) * lz,
            z: cz - Math.sin(ry) * lx + Math.cos(ry) * lz,
          });

          if (isLyingStation && spr) {
            const bedPose = getTreatmentBedPose(
              station,
              spr,
              stationCat.width,
              stationCat.depth,
              obstacles,
              entry.visX,
              entry.visZ
            );
            stationFacing = bedPose.stationFacing;
            const bedCenterPt = { x: bedPose.bedCenterX, z: bedPose.bedCenterZ };

            if (entry.bedStationId !== station.instanceId) {
              entry.bedStationId = station.instanceId;
              entry.bedPhase = 'to_edge';
              entry.bedTimer = 0;
              entry.bedArriveTimer = 0;
              entry.bedEdgeSign = bedPose.edgeSign;
            } else if (entry.bedPhase === 'to_edge') {
              entry.bedEdgeSign = bedPose.edgeSign;
            }

            const edgeSign = entry.bedEdgeSign ?? bedPose.edgeSign;
            const edgeOffsetZ = spr === 'exercise_mat' ? 0.29 : 0.31;
            const edgePt = rotLocal(0, edgeSign * edgeOffsetZ);
            const edgeFacing =
              edgeSign === 1
                ? (-station.rotation * Math.PI) / 2
                : Math.PI - (station.rotation * Math.PI) / 2;

            entry.lastBedStationId = station.instanceId;
            entry.lastBedHeight = bedSeatH;
            entry.lastBedLyingHeight = lyingHeight;
            entry.lastBedZOffset = bedBodyZOffset;
            entry.lastBedHeadLimitX = bedHeadLimitX;
            entry.lastBedFootLimitX = bedFootLimitX;
            entry.lastBedPillowX = bedPillowX;
            entry.lastBedTiltPitch = tiltPitch;
            entry.lastBedEdgeX = edgePt.x;
            entry.lastBedEdgeZ = edgePt.z;
            entry.lastBedEdgeFacing = edgeFacing;

            const standPt = rotLocal(0, edgeSign * (edgeOffsetZ + 0.2));
            const desiredFppPosture: FppPatientPosture = isFppTarget
              ? curFppPosture ?? p.sessionPosture ?? 'sitting'
              : p.sessionPosture
                ? p.sessionPosture
                : p.state === 'in_treatment'
                  ? 'supine'
                  : 'sitting';
            const wantsStandBeside =
              (isFppTarget || Boolean(p.sessionPosture)) &&
              desiredFppPosture === 'standing' &&
              spr !== 'tilt_table';
            const wantsLieOnBed =
              p.state === 'in_treatment' ||
              ((isFppTarget || Boolean(p.sessionPosture)) &&
                (desiredFppPosture === 'supine' ||
                  desiredFppPosture === 'prone' ||
                  desiredFppPosture === 'right_side' ||
                  desiredFppPosture === 'left_side' ||
                  (desiredFppPosture === 'standing' && spr === 'tilt_table')));
            const rollClearedToSit =
              Math.abs(entry.bodyRoll) < 0.45 && (spr !== 'tilt_table' || tiltAlpha < 0.14);

            entry.bedArriveTimer = (entry.bedArriveTimer ?? 0) + dt;
            if (entry.bedPhase === 'to_edge') {
              targetX = edgePt.x;
              targetZ = edgePt.z;
              const dEdge = Math.hypot(edgePt.x - entry.visX, edgePt.z - entry.visZ);
              if (dEdge < 0.95) {
                bedDesiredFacing = edgeFacing;
              }
              const edgeAngleReady = angleDiffAbs(entry.facingRad, edgeFacing) < 0.52;
              if ((dEdge <= 0.22 && edgeAngleReady) || entry.bedArriveTimer >= 1.15) {
                entry.bedPhase = 'sit_edge';
                entry.bedTimer = 0;
              }
            } else if (entry.bedPhase === 'stand_beside') {
              bedAllowsWalk = false;
              bedDesiredFacing = edgeFacing;
              bedTargetSit = false;
              bedTargetLie = 0;
              targetX = standPt.x;
              targetZ = standPt.z;
              if (!wantsStandBeside) {
                entry.bedPhase = 'sit_edge';
                entry.bedTimer = 0;
              }
            } else if (entry.bedPhase === 'sit_edge') {
              bedAllowsWalk = false;
              targetX = edgePt.x;
              targetZ = edgePt.z;
              bedDesiredFacing = edgeFacing;
              bedTargetSit = true;
              bedTargetLie = 0;
              if (wantsStandBeside) {
                if (entry.lieBlend <= 0.04) {
                  entry.bedPhase = 'stand_beside';
                  entry.bedTimer = 0;
                }
              } else if (wantsLieOnBed) {
                entry.bedTimer = (entry.bedTimer ?? 0) + dt;
                const waitNeeded = isFppTarget ? 0.15 : 0.35;
                if ((entry.bedTimer >= waitNeeded && entry.sitBlend >= 0.85) || entry.bedTimer >= 0.9) {
                  entry.bedPhase = 'reclining';
                  entry.bedTimer = 0;
                  entry.bedStartX = entry.visX;
                  entry.bedStartZ = entry.visZ;
                }
              } else {
                entry.bedTimer = 0;
              }
            } else if (entry.bedPhase === 'reclining') {
              bedAllowsWalk = false;
              if (wantsLieOnBed) {
                entry.bedTimer = (entry.bedTimer ?? 0) + dt;
              } else if (rollClearedToSit) {
                entry.bedTimer = Math.max(0, (entry.bedTimer ?? 1.5) - dt * 1.2);
              }
              const u = THREE.MathUtils.clamp((entry.bedTimer ?? 0) / 2.3, 0, 1);
              const s = u * u * (3 - 2 * u);
              const moveFrac = Math.min(1, u / 0.68);
              const moveS = moveFrac * moveFrac * (3 - 2 * moveFrac);
              bedDirectPos = true;
              bedDirectX = THREE.MathUtils.lerp(entry.bedStartX ?? edgePt.x, bedCenterPt.x, moveS);
              bedDirectZ = THREE.MathUtils.lerp(entry.bedStartZ ?? edgePt.z, bedCenterPt.z, moveS);
              targetX = bedDirectX;
              targetZ = bedDirectZ;
              bedForcedFacing =
                edgeFacing + shortestAngleDelta(edgeFacing, stationFacing) * moveS;
              bedTargetSit = true;
              bedTargetLie = s;
              if (wantsLieOnBed && u >= 1) {
                entry.bedPhase = 'lying';
              } else if (!wantsLieOnBed && u <= 0) {
                entry.bedPhase = 'sit_edge';
                entry.bedTimer = 0;
              }
            } else {
              bedAllowsWalk = false;
              bedDirectPos = true;
              bedDirectX = bedCenterPt.x;
              bedDirectZ = bedCenterPt.z;
              targetX = bedCenterPt.x;
              targetZ = bedCenterPt.z;
              bedForcedFacing = stationFacing;
              bedTargetSit = true;
              bedTargetLie = 1;
              if (!wantsLieOnBed && rollClearedToSit) {
                entry.bedPhase = 'reclining';
                entry.bedTimer = 2.3;
                entry.bedStartX = edgePt.x;
                entry.bedStartZ = edgePt.z;
              }
            }
          } else if (isBikeStation) {
            const pt = rotLocal(-0.18, 0);
            targetX = pt.x;
            targetZ = pt.z;
            stationFacing = Math.PI / 2 - (station.rotation * Math.PI) / 2;
          } else if (spr === 'treadmill') {
            const pt = rotLocal(-0.125, 0);
            targetX = pt.x;
            targetZ = pt.z;
            stationFacing = Math.PI / 2 - (station.rotation * Math.PI) / 2;
          } else if (spr === 'parallel_bars') {
            targetX = cx;
            targetZ = cz;
            stationFacing = Math.PI / 2 - (station.rotation * Math.PI) / 2;
          } else if (spr === 'balance_trainer') {
            const pt = rotLocal(-0.04, 0);
            targetX = pt.x;
            targetZ = pt.z;
            stationFacing = Math.PI / 2 - (station.rotation * Math.PI) / 2;
          } else {
            // Stand comfortably in front of equipment, picking first wall-free side if placed against a wall
            const frontZ = spr === 'wall_bars' ? 0.28 : 0.56;
            const localSpots: Array<[number, number, number]> = [
              [0, frontZ, Math.PI],
              [0.56, 0, -Math.PI / 2],
              [-0.56, 0, Math.PI / 2],
              [0, -frontZ, 0],
            ];
            let chosen = { x: cx, z: cz, ang: Math.PI };
            let foundClear = false;
            for (const [lx, lz, baseAng] of localSpots) {
              const pt = rotLocal(lx, lz);
              if (isWorldWalkable(pt.x, pt.z, 0.17, obstacles, station.instanceId)) {
                chosen = { x: pt.x, z: pt.z, ang: baseAng - (station.rotation * Math.PI) / 2 };
                foundClear = true;
                break;
              }
            }
            if (!foundClear) {
              const pt = rotLocal(0, frontZ);
              chosen = { x: pt.x, z: pt.z, ang: Math.PI - (station.rotation * Math.PI) / 2 };
            }
            targetX = chosen.x;
            targetZ = chosen.z;
            stationFacing = chosen.ang;
          }
        }

        if (!isLyingStation && entry.bedStationId) {
          entry.bedStationId = undefined;
          entry.bedPhase = undefined;
          entry.bedTimer = 0;
          entry.bedArriveTimer = 0;
        }
        if (!isLyingStation && entry.lastBedStationId && entry.lieBlend < 0.04 && entry.sitBlend < 0.06) {
          entry.lastBedStationId = undefined;
        }

        // Smooth rise from bed (sit up onto bed edge -> stand -> walk away) and clean chair stand-up
        const risingFromBed =
          !isLyingStation &&
          (entry.lieBlend > 0.04 || (Boolean(entry.lastBedStationId) && entry.sitBlend > 0.08));
        const risingFromChair = !isSeatedWait && !isLyingStation && !risingFromBed && entry.sitBlend > 0.08;
        const holdForBedRise = risingFromBed && (entry.lieBlend > 0.18 || entry.sitBlend > 0.36);
        const holdForChairStand = risingFromChair && entry.sitBlend > 0.36;

        if (risingFromBed && entry.lieBlend > 0.18 && entry.lastBedEdgeX !== undefined && entry.lastBedEdgeZ !== undefined) {
          targetX = entry.lastBedEdgeX;
          targetZ = entry.lastBedEdgeZ;
        } else if (holdForBedRise || holdForChairStand) {
          targetX = entry.visX;
          targetZ = entry.visZ;
        }

        const prevVisX = entry.visX;
        const prevVisZ = entry.visZ;
        const dampRate =
          holdForBedRise || holdForChairStand
            ? 8.5
            : isSeatedWait
              ? 12.5
              : isLyingStation && entry.bedPhase === 'to_edge'
                ? 11.5
                : p.path.length > 0
                  ? 11.5
                  : 9.0;
        let nextVisX = bedDirectPos ? bedDirectX : THREE.MathUtils.damp(entry.visX, targetX, dampRate, dt);
        let nextVisZ = bedDirectPos ? bedDirectZ : THREE.MathUtils.damp(entry.visZ, targetZ, dampRate, dt);
        // Prevent brisk rocket catch-up and sideways sliding on sharp turns
        if (!bedDirectPos && !isAtStation && !isSeatedWait && !risingFromBed && !risingFromChair && p.path.length > 0) {
          const rawStepDx = nextVisX - prevVisX;
          const rawStepDz = nextVisZ - prevVisZ;
          const rawStepD = Math.hypot(rawStepDx, rawStepDz);
          let turnScale = 1.0;
          if (rawStepD > 0.002) {
            const desiredMoveAng = Math.atan2(rawStepDx, rawStepDz);
            const tDiff = angleDiffAbs(entry.facingRad, desiredMoveAng);
            if (tDiff > 0.30) {
              turnScale = THREE.MathUtils.clamp(Math.cos(tDiff * 0.65), 0.25, 1.0);
            }
          }
          const maxStepD = Math.max(0.01, dt * 1.42 * turnScale);
          if (rawStepD > maxStepD && rawStepD < 2.5) {
            const scaleStep = maxStepD / rawStepD;
            nextVisX = prevVisX + rawStepDx * scaleStep;
            nextVisZ = prevVisZ + rawStepDz * scaleStep;
          }
        }

        // Enforce world-space wall & furniture non-clipping on the interpolated visual position while walking.
        // Only ignore the target chair's box during Phase 3 (already aligned straight back onto the cushion!).
        const nearChairFinal =
          inSeatBackingGlide &&
          Math.hypot(seatWorldX - prevVisX, seatWorldZ - prevVisZ) < 1.05;
        const visualIgnoreId =
          isAtStation
            ? p.assignedStationId || undefined
            : isSeatedWait || nearChairFinal
              ? seatItemId
              : risingFromBed
                ? entry.lastBedStationId || p.leavingItemId
                : risingFromChair
                  ? entry.lastSeatItemId || p.leavingItemId
                  : p.state === 'treated_leaving'
                    ? p.leavingItemId || entry.lastBedStationId
                    : p.state === 'walking_to_station' &&
                        p.path.length <= 1 &&
                        Math.hypot(targetX - prevVisX, targetZ - prevVisZ) < 1.55
                      ? p.assignedStationId || undefined
                      : p.leavingItemId;

        if (!isAtStation && !isSeatedWait && !risingFromBed && !risingFromChair && !isVehicleTransfer && !isWaitingPickup) {
          const clamped = resolveWorldStep(
            prevVisX,
            prevVisZ,
            nextVisX,
            nextVisZ,
            0.19,
            obstacles,
            visualIgnoreId
          );
          nextVisX = clamped.x;
          nextVisZ = clamped.z;

          // Recover cleanly if a lagged visual coordinate hits a corner while logical path turned cleanly around it
          if (clamped.blocked && Math.hypot(nextVisX - prevVisX, nextVisZ - prevVisZ) < dt * 0.28) {
            const rawDistRem = Math.hypot(targetX - prevVisX, targetZ - prevVisZ);
            if (p.path.length > 0) {
              const wpX = p.path[0].x + 0.5;
              const wpZ = p.path[0].y + 0.5;
              const viaWp = resolveWorldStep(
                prevVisX,
                prevVisZ,
                THREE.MathUtils.damp(prevVisX, wpX, 14, dt),
                THREE.MathUtils.damp(prevVisZ, wpZ, 14, dt),
                0.19,
                obstacles,
                visualIgnoreId
              );
              if (Math.hypot(viaWp.x - prevVisX, viaWp.z - prevVisZ) > Math.hypot(nextVisX - prevVisX, nextVisZ - prevVisZ)) {
                nextVisX = viaWp.x;
                nextVisZ = viaWp.z;
              }
            }
            if (
              Math.hypot(nextVisX - prevVisX, nextVisZ - prevVisZ) < dt * 0.25 &&
              rawDistRem > 0.45 &&
              isWorldWalkable(targetX, targetZ, 0.19, obstacles, visualIgnoreId)
            ) {
              const catchUp = Math.min(1, dt * 8.0);
              nextVisX = THREE.MathUtils.lerp(prevVisX, targetX, catchUp);
              nextVisZ = THREE.MathUtils.lerp(prevVisZ, targetZ, catchUp);
            }
          }
        }
        entry.visX = nextVisX;
        entry.visZ = nextVisZ;

        const mdx = entry.visX - prevVisX;
        const mdz = entry.visZ - prevVisZ;
        const invDt = dt > 0.0001 ? 1 / dt : 60;
        entry.vx = mdx * invDt;
        entry.vz = mdz * invDt;
        const stepDist = Math.hypot(mdx, mdz);
        const realSpeed = stepDist * invDt;
        const distRem = Math.hypot(targetX - entry.visX, targetZ - entry.visZ);

        const effSeatTargetFacing = isBikeStation
          ? stationFacing ?? entry.facingRad
          : p.seatFacingRad !== undefined
            ? p.seatFacingRad
            : entry.facingRad;

        const distToSeat = Math.hypot(seatWorldX - entry.visX, seatWorldZ - entry.visZ);
        const readySeatPos =
          ((isSeatedWait || inSeatBackingGlide) && distToSeat < 0.34) ||
          Boolean(isBikeStation && distRem < 0.24);
        const facingReady = angleDiffAbs(entry.facingRad, effSeatTargetFacing) < 0.32;
        const shouldSit = isLyingStation
          ? bedTargetSit
          : risingFromBed
            ? entry.lieBlend > 0.18
            : readySeatPos && (facingReady || entry.sitBlend > 0.28);

        const allowWalkMotion =
          (!isLyingStation || bedAllowsWalk) &&
          !holdForBedRise &&
          !holdForChairStand &&
          !inPreSitTurnZone &&
          !waitSeatedNeedsTurn &&
          !inSeatBackingGlide &&
          !(isSeatedWait && readySeatPos);
        const logicalMoving = allowWalkMotion && (p.path.length > 0 || distRem > 0.05);
        // Never animate walk stride while standing still, turning in front of a chair, sitting down, or reclining!
        const isMoving =
          allowWalkMotion &&
          (realSpeed > 0.12 || (logicalMoving && stepDist > 0.0018));

        const pose =
          (isLyingStation && (entry.bedPhase === 'reclining' || entry.bedPhase === 'lying')) ||
          (risingFromBed && entry.lieBlend > 0.12)
            ? 'lying'
            : shouldSit
              ? 'seated'
              : 'standing';
        const effectiveSeatHeight = isLyingStation
          ? bedSeatH
          : isBikeStation
            ? 0.51
            : risingFromBed && entry.lastBedHeight !== undefined
              ? entry.lastBedHeight
              : risingFromChair && entry.lastSeatHeight !== undefined
                ? entry.lastSeatHeight
                : (p.seatHeight ?? 0.375);

        const effectiveLyingHeight =
          risingFromBed && entry.lastBedLyingHeight !== undefined
            ? entry.lastBedLyingHeight
            : lyingHeight;
        const effectiveBedZOffset =
          risingFromBed && entry.lastBedZOffset !== undefined
            ? entry.lastBedZOffset
            : bedBodyZOffset;
        const effectiveBedHeadLimitX =
          risingFromBed && entry.lastBedHeadLimitX !== undefined
            ? entry.lastBedHeadLimitX
            : bedHeadLimitX;
        const effectiveBedFootLimitX =
          risingFromBed && entry.lastBedFootLimitX !== undefined
            ? entry.lastBedFootLimitX
            : bedFootLimitX;
        const effectiveBedPillowX =
          risingFromBed && entry.lastBedPillowX !== undefined
            ? entry.lastBedPillowX
            : bedPillowX;
        const effectiveTiltPitch =
          risingFromBed && entry.lastBedTiltPitch !== undefined
            ? entry.lastBedTiltPitch
            : tiltPitch;

        const targetWalkBlendPt = isMoving
          ? THREE.MathUtils.clamp(realSpeed / 1.15, 0.16, 1.08)
          : 0;
        entry.walkBlend = THREE.MathUtils.damp(
          entry.walkBlend,
          targetWalkBlendPt,
          isMoving ? 9.5 : 11.5,
          dt
        );
        entry.sitBlend = THREE.MathUtils.damp(
          entry.sitBlend,
          shouldSit ? 1 : 0,
          isLyingStation || risingFromBed ? 10.0 : 8.5,
          dt
        );
        if (isLyingStation) {
          entry.lieBlend = bedTargetLie;
        } else {
          entry.lieBlend = THREE.MathUtils.damp(entry.lieBlend, 0, 7.5, dt);
        }

        const pushTarget = computeDoorPushTarget(
          entry.visX,
          entry.visZ,
          entry.vx,
          entry.vz,
          isMoving && !isSeatedWait && !isLyingStation && !risingFromBed,
          worldDoors,
          unlockedSet
        );
        entry.doorPush = THREE.MathUtils.damp(
          entry.doorPush,
          pushTarget,
          pushTarget > entry.doorPush ? 14 : 8,
          dt
        );

        const surfPt = getSurfaceElevation(entry.visX, entry.visZ);
        const groundDampRate =
          surfPt.actorY > entry.groundY && surfPt.onStairs
            ? 30.0
            : surfPt.onStairs
              ? 24.0
              : 20.0;
        entry.groundY = THREE.MathUtils.damp(
          entry.groundY,
          surfPt.actorY,
          groundDampRate,
          dt
        );
        const inStairApproachPt =
          surfPt.onStairs ||
          (entry.visX >= 22.35 &&
            entry.visX <= 23.68 &&
            entry.visZ >= 13.75 &&
            entry.visZ <= 16.25);
        const rawStairClimbPt =
          inStairApproachPt && isMoving ? THREE.MathUtils.clamp(-entry.vx / 1.05, -1, 1) : 0;
        entry.stairClimb = THREE.MathUtils.damp(entry.stairClimb, rawStairClimbPt, 11.0, dt);

        const prevFacingPt = entry.facingRad;
        if (stepDist > 0.0005 && (isMoving || entry.walkBlend > 0.04)) {
          const hScalePt = Math.max(0.82, p.heightScale || 1);
          entry.walkPhase += (stepDist * (surfPt.onStairs ? 7.4 : 5.95)) / hScalePt;
          if (
            stepDist > 0.0008 &&
            isMoving &&
            !(isLyingStation && bedDesiredFacing !== null)
          ) {
            const targetAngle = Math.atan2(mdx, mdz);
            entry.facingRad = lerpAngle(entry.facingRad, targetAngle, Math.min(1, dt * 8.6));
          }
        }

        let drinkStage: 'none' | 'filling' | 'sipping' | 'returning' = 'none';
        if (bedForcedFacing !== null) {
          entry.facingRad = bedForcedFacing;
        } else if (bedDesiredFacing !== null) {
          entry.facingRad = lerpAngle(entry.facingRad, bedDesiredFacing, Math.min(1, dt * 12));
        } else if (risingFromBed && entry.lastBedEdgeFacing !== undefined) {
          entry.facingRad = lerpAngle(entry.facingRad, entry.lastBedEdgeFacing, Math.min(1, dt * 7.5));
        } else if (!isMoving || inPreSitTurnZone || waitSeatedNeedsTurn || inSeatBackingGlide) {
          if (p.state === 'checkin_at_desk') {
            const recStaff = curStaff.find((st) => st.role === 'receptionist' && st.hired);
            const recRig = recStaff ? staffRigs.get(recStaff.id) : undefined;
            const desk = cachedDeskItem;
            let targetLookX = desk ? desk.gridX + 1.0 : entry.visX;
            let targetLookZ = desk ? desk.gridY + 0.5 : entry.visZ - 1;
            if (desk) {
              const dp = getReceptionDeskPose(desk);
              targetLookX = dp.seatWorldX;
              targetLookZ = dp.seatWorldZ;
            }
            if (recRig && Math.hypot(recRig.visX - entry.visX, recRig.visZ - entry.visZ) < 4.5) {
              targetLookX = recRig.visX;
              targetLookZ = recRig.visZ;
            }
            const lookAngle = Math.atan2(targetLookX - entry.visX, targetLookZ - entry.visZ);
            entry.facingRad = lerpAngle(entry.facingRad, lookAngle, Math.min(1, dt * 8));
          } else if (p.state === 'drinking_water') {
            const cooler = p.waterCoolerId
              ? placedItemByIdScratch.get(p.waterCoolerId) ?? null
              : null;
            const coolerAngle = cooler
              ? Math.atan2(cooler.gridX + 0.5 - entry.visX, cooler.gridY + 0.5 - entry.visZ)
              : p.headingRad ?? Math.PI;
            entry.facingRad = lerpAngle(entry.facingRad, coolerAngle, Math.min(1, dt * 10));

            const wt = p.waitTimer;
            const coolerEntry = p.waterCoolerId ? itemMeshes.get(p.waterCoolerId) : undefined;
            const wc = coolerEntry?.mesh.userData.waterCooler as WaterCoolerRigMeta | undefined;

            if (wt < 1450) {
              drinkStage = 'filling';
              if (wc) {
                const fillFrac = THREE.MathUtils.clamp(wt / 1200, 0.06, 1);
                wc.alcoveCup.visible = wt < 1210;
                wc.alcoveWater.scale.y = fillFrac;
                wc.alcoveWater.position.y = 0.008 + fillFrac * 0.028;
                wc.stream.visible = wt < 1200;
                wc.stream.scale.x = 0.85 + 0.18 * Math.sin(timeSec * 30);
                wc.stream.scale.z = wc.stream.scale.x;
                wc.bubble.visible = wt < 1200;
                wc.bubble.position.y = 0.99 + ((timeSec * 0.36) % 0.25);
              }
            } else if (wt < 3450) {
              drinkStage = 'sipping';
            } else {
              drinkStage = wt < 3850 ? 'returning' : 'none';
              if (wt >= 3720 && p.waterCoolerId && wc) {
                coolerReturnUntil.set(p.waterCoolerId, timeSec + 8.5);
                wc.returnedCup.visible = true;
              }
            }
          } else if (
            headingToChair &&
            (isSeatedWait || inPreSitTurnZone || waitSeatedNeedsTurn || inSeatBackingGlide)
          ) {
            const table = cachedCoffeeTableItem;
            const fallbackAngle = table
              ? Math.atan2(table.gridX + 0.5 - entry.visX, table.gridY + 0.5 - entry.visZ)
              : 0;
            const seatAngle = p.seatFacingRad !== undefined ? p.seatFacingRad : fallbackAngle;
            entry.facingRad = lerpAngle(entry.facingRad, seatAngle, Math.min(1, dt * 13.5));
          } else if (
            (p.state === 'waiting_checkin' || p.state === 'waiting_in_treatment') &&
            p.isSeatedWait === false
          ) {
            const subtleSway = Math.sin(timeSec * 0.42 + entry.actorSeed) * 0.14;
            const lookAngle =
              p.headingRad !== undefined
                ? p.headingRad + subtleSway
                : Math.sin(timeSec * 0.65 + entry.actorSeed) * 0.45 + Math.PI;
            entry.facingRad = lerpAngle(entry.facingRad, lookAngle, Math.min(1, dt * 4.5));
          } else if (isAtStation && stationFacing !== null) {
            entry.facingRad = lerpAngle(entry.facingRad, stationFacing, Math.min(1, dt * 10));
          } else if (isWaitingPickup) {
            // Calmly face the East street curb waiting for the pickup car/raksha
            entry.facingRad = lerpAngle(entry.facingRad, Math.PI / 2, Math.min(1, dt * 6));
          }
        }

        const rawTurnPt = isMoving
          ? THREE.MathUtils.clamp(
              (shortestAngleDelta(prevFacingPt, entry.facingRad) / Math.max(0.008, dt)) * 0.022,
              -0.09,
              0.09
            )
          : 0;
        entry.turnLean = THREE.MathUtils.damp(entry.turnLean, rawTurnPt, 9.0, dt);

        entry.rig.root.position.set(entry.visX, entry.groundY, entry.visZ);
        if (
          isMoving ||
          entry.walkBlend > 0.05 ||
          (entry.sitBlend > 0.04 && entry.sitBlend < 0.96) ||
          (entry.lieBlend > 0.04 && entry.lieBlend < 0.96) ||
          entry.doorPush > 0.04
        ) {
          actorsOrEquipMoving = true;
        }

        let resolvedPainRegion: 'neck' | 'shoulder' | 'back' | 'knee' | 'ankle' | 'wrist' | 'general' = 'general';
        if (isFppTarget) {
          _fppCamLookWorld.x = camera.position.x;
          _fppCamLookWorld.y = camera.position.y;
          _fppCamLookWorld.z = camera.position.z;
          const ortho = p.orthosisType ?? p.clinicalCase.orthosisType;
          const compLower = p.clinicalCase.chiefComplaintEn.toLowerCase();
          if (ortho === 'cervical_collar' || fppStimState.region === 'neck' || compLower.includes('neck') || compLower.includes('cervical')) {
            resolvedPainRegion = 'neck';
          } else if (ortho === 'shoulder_kinesio' || compLower.includes('shoulder') || compLower.includes('rotator')) {
            resolvedPainRegion = 'shoulder';
          } else if (ortho === 'knee_brace' || fppStimState.region === 'shin_l' || fppStimState.region === 'shin_r' || compLower.includes('knee') || compLower.includes('acl')) {
            resolvedPainRegion = 'knee';
          } else if (ortho === 'ankle_brace' || compLower.includes('ankle') || compLower.includes('foot')) {
            resolvedPainRegion = 'ankle';
          } else if (ortho === 'wrist_splint' || compLower.includes('wrist') || compLower.includes('carpal')) {
            resolvedPainRegion = 'wrist';
          } else if (fppStimState.region === 'torso' || compLower.includes('back') || compLower.includes('lumbar') || compLower.includes('spine')) {
            resolvedPainRegion = 'back';
          }
        }

        const gymStState =
          isAtStation && station
            ? isFppTarget && fppStationGymState.stationId === station.instanceId
              ? fppStationGymState
              : stationGymMap.get(station.instanceId)
            : undefined;
        const isStationActiveInSession = Boolean(
          isAtStation &&
            station &&
            (isFppTarget
              ? gymStState?.isRunning
              : p.state === 'in_treatment' || gymStState?.isRunning)
        );
        const isBikeActiveNow = Boolean(isBikeStation && isStationActiveInSession);
        const isGaitActiveNow = Boolean(isActiveGaitStation && isStationActiveInSession);
        const bikeRpmNow = Number(gymStState?.deviceParams?.rpm ?? 62);
        const gaitSpeedNow = Number(gymStState?.deviceParams?.speed ?? 2.8);
        const isParallelActiveNow = Boolean(
          isAtStation && station && spr === 'parallel_bars' && isStationActiveInSession
        );
        const isWallBarsActiveNow = Boolean(
          isAtStation && station && spr === 'wall_bars' && isStationActiveInSession
        );
        const isPulleyActiveNow = Boolean(
          isAtStation && station && spr === 'multi_gym_pulley' && isStationActiveInSession
        );
        const isBalanceActiveNow = Boolean(
          isAtStation && station && spr === 'balance_trainer' && isStationActiveInSession
        );

        const compAllLower = `${p.clinicalCase.id} ${p.clinicalCase.chiefComplaintEn} ${p.clinicalCase.chiefComplaintAr}`.toLowerCase();
        const orthoNow = p.orthosisType ?? p.clinicalCase.orthosisType;
        const aidNow = p.clinicalCase.mobilityAid;
        let gaitProfile: 'normal' | 'elderly' | 'stroke' | 'parkinson' | 'limp' = 'normal';
        if (
          compAllLower.includes('stroke') ||
          compAllLower.includes('hemipar') ||
          compAllLower.includes('hemipleg') ||
          compAllLower.includes('جلطة') ||
          compAllLower.includes('خزل')
        ) {
          gaitProfile = 'stroke';
        } else if (compAllLower.includes('parkinson') || compAllLower.includes('باركنسون')) {
          gaitProfile = 'parkinson';
        } else if (
          p.clinicalCase.id.includes('acl') ||
          p.clinicalCase.id.includes('knee_oa') ||
          p.clinicalCase.id.includes('ankle_') ||
          p.clinicalCase.id.includes('plantar') ||
          p.clinicalCase.id.includes('dvt') ||
          p.clinicalCase.id.includes('patellofemoral') ||
          aidNow === 'crutches' ||
          ((orthoNow === 'knee_brace' || orthoNow === 'ankle_brace') && p.clinicalCase.vasPain >= 6)
        ) {
          gaitProfile = 'limp';
        } else if (p.clinicalCase.age >= 60) {
          gaitProfile = 'elderly';
        }

        animateHumanoid3D(entry.rig, {
          pose,
          walkPhase: entry.walkPhase,
          isMoving,
          walkBlend: entry.walkBlend,
          sitBlend: entry.sitBlend,
          lieBlend: entry.lieBlend,
          doorPush: entry.doorPush,
          vehicleDuck,
          seatHeight: effectiveSeatHeight,
          lyingHeight: effectiveLyingHeight,
          bedBodyZOffset: effectiveBedZOffset,
          bedHeadLimitX: effectiveBedHeadLimitX,
          bedFootLimitX: effectiveBedFootLimitX,
          bedPillowX: effectiveBedPillowX,
          bedRollDelta: activeBedRollDelta,
          tiltPitch: effectiveTiltPitch,
          bodyRoll: entry.bodyRoll,
          proneBlend: entry.proneBlend,
          rightSideBlend: entry.rightSideBlend,
          leftSideBlend: entry.leftSideBlend,
          facingRad: entry.facingRad,
          turnLean: entry.turnLean,
          timeSec,
          isSelected:
            fppSmoothNow < 0.35 &&
            (curSelBedId === p.id || curSelTreatWaitId === p.id),
          inTreatment: p.state === 'in_treatment',
          activeGait: isGaitActiveNow,
          gaitSpeed: isGaitActiveNow ? gaitSpeedNow : undefined,
          activeBike: isBikeActiveNow,
          bikeRpm: isBikeActiveNow ? bikeRpmNow : undefined,
          activeParallelBars: isParallelActiveNow,
          activeWallBars: isWallBarsActiveNow,
          activePulley: isPulleyActiveNow,
          activeBalance: isBalanceActiveNow,
          isDrinking: p.state === 'drinking_water',
          drinkStage,
          drinkElapsedMs: p.state === 'drinking_water' ? p.waitTimer : undefined,
          actorSeed: entry.actorSeed,
          stairClimb: entry.stairClimb,
          lookTargetWorld: isFppTarget ? _fppCamLookWorld : null,
          attentionTargetWorld: isFppTarget && fppProbeAttentionActive ? _fppProbeAttentionWorld : null,
          attentionActive: isFppTarget && fppProbeAttentionActive,
          clinicalPainRegion: resolvedPainRegion,
          isSpeaking: isFppTarget && curSpeakId === p.id,
          isFppSession: isFppTarget,
          vasPain: p.clinicalCase.vasPain,
          hasRelief: p.state === 'in_treatment' || p.state === 'treated_leaving',
          age: p.clinicalCase.age,
          hasMobilityAid: Boolean(p.clinicalCase.mobilityAid && p.clinicalCase.mobilityAid !== 'none'),
          gaitProfile,
          handshakeBlend: isFppTarget ? fppCamRef.current.handshakeBlend : 0,
          handshakeOsc: isFppTarget ? fppCamRef.current.handshakeOsc : 0,
          handshakeSmile: isFppTarget ? fppCamRef.current.handshakeSmile : 0,
          stimLevel: isFppTarget ? fppStimState.level : 0,
          stimPulse: isFppTarget ? fppStimState.pulse : 0,
          stimSpike: isFppTarget ? fppStimState.spike : 0,
          stimKind: isFppTarget ? fppStimState.kind : 'electrical',
          stimRegion: isFppTarget ? fppStimState.region : 'general',
        });
        if (isFppTarget) {
          entry.rig.root.updateMatrixWorld(true);
          ensureFppBoneCache(entry.rig, p.id);
        }
      }

      if (pureFppId) return;

      for (const [id, entry] of patientRigs.entries()) {
        if (!activePatientIds.has(id)) {
          actorsLayer.remove(entry.rig.root);
          disposeHumanoid3D(entry.rig);
          patientRigs.delete(id);
        }
      }

      // Sync Staff (60fps local therapist patrol & receptionist workflow — zero React re-render/IndexedDB overhead!)
      activeStaffIds.clear();
      const trimLongestLOS = (
        gx: number,
        gy: number,
        path: Array<{ x: number; y: number }>,
        radius: number
      ) => {
        if (path.length < 2) return;
        for (let probe = path.length - 1; probe >= 1; probe--) {
          if (hasContinuousLineOfSight(gx, gy, path[probe].x, path[probe].y, radius, obstacles)) {
            path.splice(0, probe);
            break;
          }
        }
      };

      const rawProfile = latestRef.current.playerProfile;
      if (rawProfile !== cachedProfileInput) {
        cachedProfileInput = rawProfile;
        cachedActiveProfile = normalizePlayerProfile(rawProfile);
        cachedActiveOutfitMeta = resolvePlayerOutfitMeta(cachedActiveProfile.outfitId);
      }
      const activeProfile = cachedActiveProfile;
      const includePlayer = latestRef.current.showPlayerCharacter !== false;
      const activeOutfitMeta = cachedActiveOutfitMeta;
      playerStaffSpec.scrubColor = activeOutfitMeta.shirtColor;

      const processStaffMember = (s: StaffMember) => {
        if (!s.hired) return;
        activeStaffIds.add(s.id);
        const isPlayerActor = s.id === 'player_main';
        const outfitMeta = isPlayerActor ? activeOutfitMeta : null;
        const isFemalePlayer = activeProfile.gender === 'female';
        const effectivePlayerTarha = isFemalePlayer
          ? outfitMeta?.forceTarha
            ? true
            : activeProfile.hasTarha
          : false;
        const playerHasNiqab = Boolean(isFemalePlayer && outfitMeta?.hasNiqab);
        const effectiveShowSteth =
          activeProfile.showStethoscope === false
            ? false
            : Boolean(outfitMeta?.hasStethoscope);
        const effPlayerSkin = activeProfile.skinTone || PLAYER_DEFAULT_SKIN;
        const effPlayerScrub = activeProfile.scrubColorOverride || '';
        const effPlayerEyewear = activeProfile.eyewearStyle || 'none';
        const effPlayerEyewearColor = activeProfile.eyewearColor || '#1e293b';
        const appearanceKey = isPlayerActor
          ? `${activeProfile.gender}|${activeProfile.outfitId}|${effectivePlayerTarha ? 1 : 0}|${effPlayerSkin}|${effPlayerScrub}|${effPlayerEyewear}|${effPlayerEyewearColor}|${effectiveShowSteth ? 1 : 0}`
          : `${s.id}|${s.skinTone}|${s.scrubColor}`;

        const staffAppearance =
          isPlayerActor && outfitMeta
            ? {
                skinTone: effPlayerSkin,
                hairColor: '#18100c',
                shirtColor: effPlayerScrub || outfitMeta.shirtColor,
                pantsColor: outfitMeta.pantsColor,
                hasHijab: effectivePlayerTarha,
                hasNiqab: playerHasNiqab,
                isFemale: isFemalePlayer,
                outfitStyle: outfitMeta.outfitStyle,
                medicalWear: outfitMeta.medicalWear,
                scrubColorOverride: effPlayerScrub || undefined,
                hasStethoscope: effectiveShowSteth,
                eyewearStyle: effPlayerEyewear,
                eyewearColor: effPlayerEyewearColor,
                shirtStyle: outfitMeta.medicalWear === 'none' && !isFemalePlayer ? ('shirt' as const) : undefined,
                isStaff: false,
                isPlayer: true,
                variantSeed: hashActorId(s.id),
                role: 'therapist' as const,
                ...pbrCharMaps,
              }
            : {
                skinTone: s.skinTone,
                hairColor: s.hairColor,
                shirtColor: s.scrubColor,
                pantsColor: '#1e3a5f',
                hasHijab: true,
                isFemale: true,
                variantSeed: hashActorId(s.id),
                outfitStyle: s.role === 'receptionist' ? ('abaya' as const) : ('casual' as const),
                isStaff: true,
                role: s.role,
                ...pbrCharMaps,
              };

        const buildActorRig = () => createHumanoid3D(staffAppearance);

        let entry = staffRigs.get(s.id);
        const needsRbUpgrade = Boolean(
          entry && !entry.rig.isSkinnedGlb && isGrab3dReadyForAppearance(staffAppearance)
        );
        if (entry && (entry.appearanceKey !== appearanceKey || needsRbUpgrade)) {
          actorsLayer.remove(entry.rig.root);
          disposeHumanoid3D(entry.rig);
          const nextRig = buildActorRig();
          nextRig.root.position.set(entry.visX, entry.groundY, entry.visZ);
          actorsLayer.add(nextRig.root);
          entry.rig = nextRig;
          entry.appearanceKey = appearanceKey;
        }
        if (!entry) {
          const initialDesk =
            s.role === 'receptionist'
              ? curItems.find((it) => it.catalogId === 'reception_desk')
              : undefined;
          const initPose = initialDesk ? getReceptionDeskPose(initialDesk) : null;
          const initGx = initPose ? initPose.seatTileX : s.gridX;
          const initGy = initPose ? initPose.seatTileY : s.gridY;
          const rig = buildActorRig();
          actorsLayer.add(rig.root);
          entry = {
            rig,
            appearanceKey,
            gx: initGx,
            gy: initGy,
            visX: initGx + 0.5,
            visZ: initGy + 0.5,
            groundY: getSurfaceElevation(initGx + 0.5, initGy + 0.5).actorY,
            stairClimb: 0,
            vx: 0,
            vz: 0,
            path: [],
            pauseTimer: 0.6 + Math.random() * 1.2,
            stuckTimer: 0,
            walkPhase: 0,
            walkBlend: 0,
            sitBlend: s.role === 'receptionist' ? 1 : 0,
            doorPush: 0,
            facingRad: initPose ? initPose.seatFacingRad : Math.PI / 2,
            turnLean: 0,
            actorSeed:
              (s.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 13) & 0xffff) + 101,
            recMode: s.role === 'receptionist' ? 'desk' : undefined,
            recStateTimer: s.role === 'receptionist' ? 12 + Math.random() * 10 : undefined,
            recDrinkTimer: 0,
            recCabinetTimer: 0,
            recHoldingFile: false,
            recDeskFileTimer: 0,
            recHandledPatients: new Set<string>(),
            recActivityTimer: s.role === 'receptionist' ? 3.5 + Math.random() * 3.5 : undefined,
            recSeatedActivity: s.role === 'receptionist' ? 'typing' : undefined,
          };
          staffRigs.set(s.id, entry);
        }

        let targetX = entry.gx + 0.5;
        let targetZ = entry.gy + 0.5;
        let recSeatFacing = 0;
        let recSeatHeight = 0.38;
        let recDrinkStage: 'none' | 'filling' | 'sipping' | 'returning' = 'none';
        let recDrinkElapsedMs: number | undefined;
        let recLookTargetWorld: { x: number; y: number; z: number } | null = null;
        let isMoving = false;

        if (s.role === 'receptionist') {
          const deskItem = curItems.find((it) => it.catalogId === 'reception_desk');
          let deskPose: ReturnType<typeof getReceptionDeskPose> | null = null;
          if (deskItem) {
            const dSig = `${deskItem.instanceId}:${deskItem.gridX},${deskItem.gridY},${deskItem.rotation}`;
            if (dSig !== cachedDeskSig) {
              cachedDeskSig = dSig;
              cachedDeskPose = getReceptionDeskPose(deskItem);
            }
            deskPose = cachedDeskPose;
          } else {
            cachedDeskSig = '';
            cachedDeskPose = null;
          }
          const seatX = deskPose ? deskPose.seatWorldX : s.gridX + 0.5;
          const seatZ = deskPose ? deskPose.seatWorldZ : s.gridY + 0.5;
          recSeatFacing = deskPose ? deskPose.seatFacingRad : 0;
          recSeatHeight = deskPose ? deskPose.seatHeight : 0.49;

          const findDeskApproach = (destX?: number, destY?: number) => {
            if (deskPose) {
              let bestCand: { x: number; y: number } | null = null;
              let bestDist = Infinity;
              for (const cand of deskPose.approachCandidates) {
                if (!isTileWalkable(cand.x, cand.y, 0.21, obstacles)) continue;
                if (destX === undefined || destY === undefined) return cand;
                const d = Math.hypot(cand.x - destX, cand.y - destY);
                if (d < bestDist) {
                  bestDist = d;
                  bestCand = cand;
                }
              }
              if (bestCand) return bestCand;
            }
            return findNearestWalkableTile(seatX - 0.5, seatZ - 0.5, 0.21, obstacles, deskItem?.instanceId);
          };

          const findPlaceApproach = () => {
            if (deskPose) {
              for (const cand of deskPose.placeCandidates) {
                if (isTileWalkable(cand.x, cand.y, 0.21, obstacles)) {
                  return cand;
                }
              }
            }
            return findDeskApproach(entry.gx, entry.gy);
          };

          if (!entry.recHandledPatients) {
            entry.recHandledPatients = new Set<string>();
          } else if (entry.recHandledPatients.size > 32) {
            const activeIds = new Set(curPatients.map((pt) => pt.id));
            for (const oldId of entry.recHandledPatients) {
              if (!activeIds.has(oldId)) entry.recHandledPatients.delete(oldId);
            }
          }

          const checkinPatient = curPatients.find((pt) => pt.state === 'checkin_at_desk');
          const approachingPatient = curPatients.find(
            (pt) =>
              pt.state === 'arriving' &&
              !entry!.recHandledPatients!.has(pt.id) &&
              Math.hypot(pt.gridX + 0.5 - seatX, pt.gridY + 0.5 - seatZ) < 4.0
          );

          const startCabinetRunForPatient = (targetPt: PatientEntity, fromDeskSeat: boolean) => {
            entry!.recHandledPatients!.add(targetPt.id);
            entry!.recTargetPatientId = targetPt.id;
            entry!.recGreetTimer = 0;
            entry!.recGreetPatientId = undefined;
            entry!.recCoolerId = undefined;

            const startPt = fromDeskSeat
              ? findDeskApproach(entry!.gx, entry!.gy)
              : { x: entry!.gx, y: entry!.gy };
            let bestCab: {
              id: string;
              approachX: number;
              approachY: number;
              facing: number;
              path: Array<{ x: number; y: number }>;
              len: number;
            } | null = null;

            for (const cab of curItems) {
              if (cab.catalogId !== 'file_cabinet') continue;
              const rm = curRooms.find(
                (r) =>
                  cab.gridX >= r.minX - 0.05 &&
                  cab.gridX < r.maxX + 1 &&
                  cab.gridY >= r.minY - 0.05 &&
                  cab.gridY < r.maxY + 1
              );
              if (rm && !rm.unlocked) continue;

              const approach = fromDeskSeat ? findDeskApproach(cab.gridX, cab.gridY) : startPt;
              const spots = getCabinetApproachPoints(cab);
              for (const sp of spots) {
                if (!isTileWalkable(sp.x, sp.y, 0.21, obstacles)) continue;
                const pTest = findGridPath(
                  approach.x,
                  approach.y,
                  sp.x,
                  sp.y,
                  curRooms,
                  curItems,
                  walkerFootprints,
                  obstacles
                );
                if (pTest.length > 0 || Math.hypot(sp.x - approach.x, sp.y - approach.y) < 0.45) {
                  const estLen =
                    Math.hypot(approach.x - entry!.gx, approach.y - entry!.gy) +
                    pTest.reduce(
                      (sum, n, idx) =>
                        sum +
                        Math.hypot(
                          n.x - (idx === 0 ? approach.x : pTest[idx - 1].x),
                          n.y - (idx === 0 ? approach.y : pTest[idx - 1].y)
                        ),
                      0
                    );
                  if (!bestCab || estLen < bestCab.len) {
                    bestCab = {
                      id: cab.instanceId,
                      approachX: approach.x,
                      approachY: approach.y,
                      facing: sp.facingRad,
                      path: pTest,
                      len: estLen,
                    };
                  }
                }
              }
            }

            if (bestCab) {
              entry!.recMode = fromDeskSeat ? 'leaving_seat' : 'to_cabinet';
              entry!.recPurpose = 'cabinet';
              entry!.recHoldingFile = false;
              entry!.recDeskFileTimer = 0;
              entry!.recDeskApproachX = bestCab.approachX;
              entry!.recDeskApproachY = bestCab.approachY;
              entry!.recCabinetId = bestCab.id;
              entry!.recCabinetFacing = bestCab.facing;
              entry!.path = bestCab.path;
              entry!.stuckTimer = 0;
            } else {
              entry!.recDeskFileTimer = 3.5;
              latestRef.current.onReceptionCheckinDone?.(targetPt.id);
              entry!.recTargetPatientId = undefined;
            }
          };

          const mode = entry.recMode || 'desk';

          if (mode === 'desk') {
            entry.gx = seatX - 0.5;
            entry.gy = seatZ - 0.5;
            targetX = seatX;
            targetZ = seatZ;

            // Priority 1: Wait for the patient to reach the reception desk, greet them briefly, then get up to fetch their file
            if (checkinPatient && !entry.recHandledPatients.has(checkinPatient.id) && deskItem) {
              entry.recSeatedActivity = 'glance';
              if (entry.recGreetPatientId !== checkinPatient.id) {
                entry.recGreetPatientId = checkinPatient.id;
                entry.recGreetTimer = 0;
              } else {
                entry.recGreetTimer = (entry.recGreetTimer ?? 0) + dt;
              }
              if ((entry.recGreetTimer ?? 0) >= 0.45) {
                startCabinetRunForPatient(checkinPatient, true);
              }
            } else if (approachingPatient) {
              // Patient is walking up to the desk: pause typing and watch them approach
              entry.recSeatedActivity = 'glance';
              entry.recGreetTimer = 0;
              entry.recGreetPatientId = undefined;
            } else if (entry.recDeskFileTimer && entry.recDeskFileTimer > 0) {
              entry.recDeskFileTimer = Math.max(0, entry.recDeskFileTimer - dt);
              entry.recSeatedActivity = 'writing';
            } else {
              entry.recGreetTimer = 0;
              entry.recGreetPatientId = undefined;
              entry.recActivityTimer = (entry.recActivityTimer ?? 4.5) - dt;
              if (entry.recActivityTimer <= 0) {
                const r = Math.random();
                const nextAct: 'typing' | 'writing' | 'glance' | 'rest' =
                  r < 0.58 ? 'typing' : r < 0.76 ? 'glance' : r < 0.88 ? 'writing' : 'rest';
                entry.recSeatedActivity = nextAct;
                entry.recActivityTimer =
                  nextAct === 'typing' ? 5.2 + Math.random() * 4.6 : 2.6 + Math.random() * 2.4;
              }
            }

            if (entry.recMode === 'desk') {
              // Priority 2: Occasional natural hydration break at the water cooler when lobby is calm
              entry.recStateTimer = (entry.recStateTimer ?? 18.0) - dt;
              if (
                entry.recStateTimer <= 0 &&
                !checkinPatient &&
                !approachingPatient &&
                !curPatients.some((pt) => pt.state === 'arriving') &&
                deskItem
              ) {
                const busyCoolers = new Set<string>();
                for (let pi = 0; pi < curPatients.length; pi++) {
                  const pt = curPatients[pi];
                  if (
                    (pt.state === 'walking_to_water' || pt.state === 'drinking_water') &&
                    pt.waterCoolerId
                  ) {
                    busyCoolers.add(pt.waterCoolerId);
                  }
                }

                let chosenCooler: {
                  id: string;
                  approachX: number;
                  approachY: number;
                  facing: number;
                  path: Array<{ x: number; y: number }>;
                  len: number;
                } | null = null;

                for (const item of curItems) {
                  if (item.catalogId !== 'water_cooler' || busyCoolers.has(item.instanceId)) continue;
                  const rm = curRooms.find(
                    (r) =>
                      item.gridX >= r.minX - 0.05 &&
                      item.gridX < r.maxX + 1 &&
                      item.gridY >= r.minY - 0.05 &&
                      item.gridY < r.maxY + 1
                  );
                  if (rm && !rm.unlocked) continue;

                  const approach = findDeskApproach(item.gridX, item.gridY);
                  const pref =
                    item.rotation === 0
                      ? { dx: 0, dy: 0.68 }
                      : item.rotation === 1
                        ? { dx: -0.68, dy: 0 }
                        : item.rotation === 2
                          ? { dx: 0, dy: -0.68 }
                          : { dx: 0.68, dy: 0 };

                  const cands = [
                    pref,
                    { dx: 0, dy: 0.68 },
                    { dx: 0.68, dy: 0 },
                    { dx: -0.68, dy: 0 },
                    { dx: 0, dy: -0.68 },
                  ];
                  for (const c of cands) {
                    const tx = item.gridX + c.dx;
                    const ty = item.gridY + c.dy;
                    if (!isTileWalkable(tx, ty, 0.21, obstacles)) continue;
                    const pTest = findGridPath(
                      approach.x,
                      approach.y,
                      tx,
                      ty,
                      curRooms,
                      curItems,
                      walkerFootprints,
                      obstacles
                    );
                    if (pTest.length > 0) {
                      const estLen =
                        Math.hypot(approach.x - entry.gx, approach.y - entry.gy) +
                        pTest.reduce(
                          (sum, n, idx) =>
                            sum +
                            Math.hypot(
                              n.x - (idx === 0 ? approach.x : pTest[idx - 1].x),
                              n.y - (idx === 0 ? approach.y : pTest[idx - 1].y)
                            ),
                          0
                        );
                      if (!chosenCooler || estLen < chosenCooler.len) {
                        chosenCooler = {
                          id: item.instanceId,
                          approachX: approach.x,
                          approachY: approach.y,
                          facing: Math.atan2(item.gridX - tx, item.gridY - ty),
                          path: pTest,
                          len: estLen,
                        };
                      }
                    }
                  }
                }

                if (chosenCooler) {
                  entry.recMode = 'leaving_seat';
                  entry.recPurpose = 'cooler';
                  entry.recHoldingFile = false;
                  entry.recDeskApproachX = chosenCooler.approachX;
                  entry.recDeskApproachY = chosenCooler.approachY;
                  entry.recCoolerId = chosenCooler.id;
                  entry.recCoolerFacing = chosenCooler.facing;
                  entry.path = chosenCooler.path;
                  entry.stuckTimer = 0;
                } else {
                  entry.recStateTimer = 9 + Math.random() * 6;
                }
              }
            }
          } else if (mode === 'leaving_seat') {
            if (entry.sitBlend < 0.24) {
              const goalNode = entry.path[entry.path.length - 1];
              const app =
                entry.recDeskApproachX !== undefined &&
                entry.recDeskApproachY !== undefined &&
                isTileWalkable(entry.recDeskApproachX, entry.recDeskApproachY, 0.21, obstacles)
                  ? { x: entry.recDeskApproachX, y: entry.recDeskApproachY }
                  : findDeskApproach(goalNode?.x, goalNode?.y);
              entry.recDeskApproachX = app.x;
              entry.recDeskApproachY = app.y;
              const dx = app.x - entry.gx;
              const dy = app.y - entry.gy;
              const dist = Math.hypot(dx, dy);
              const step = 1.38 * dt;
              const nextMode = entry.recPurpose === 'cabinet' ? 'to_cabinet' : 'to_cooler';
              // Always finish sliding cleanly to the side approach point BEFORE switching to path walking
              // so the receptionist never cuts diagonally through the chair backrest!
              if (dist <= Math.max(0.08, step)) {
                entry.gx = app.x;
                entry.gy = app.y;
                entry.recMode = nextMode;
              } else {
                const res = resolveTileStep(
                  entry.gx,
                  entry.gy,
                  entry.gx + (dx / dist) * step,
                  entry.gy + (dy / dist) * step,
                  0.19,
                  obstacles,
                  deskItem?.instanceId
                );
                entry.gx = res.x;
                entry.gy = res.y;
                if (res.blocked) {
                  entry.recMode = nextMode;
                }
              }
            }
            targetX = entry.gx + 0.5;
            targetZ = entry.gy + 0.5;
          } else if (mode === 'to_cabinet') {
            const cabStillExists =
              entry.recCabinetId && curItems.find((it) => it.instanceId === entry!.recCabinetId);
            if (!cabStillExists) {
              const app = findDeskApproach(entry.gx, entry.gy);
              entry.recDeskApproachX = app.x;
              entry.recDeskApproachY = app.y;
              entry.path = findGridPath(
                entry.gx,
                entry.gy,
                app.x,
                app.y,
                curRooms,
                curItems,
                walkerFootprints,
                obstacles
              );
              entry.recMode = 'to_desk';
              entry.recCabinetId = undefined;
            } else if (entry.path.length > 0) {
              entry.losTimer = (entry.losTimer ?? 0) - dt;
              if (entry.losTimer <= 0) {
                entry.losTimer = 0.22;
                trimLongestLOS(entry.gx, entry.gy, entry.path, 0.21);
              }
              const nextNode = entry.path[0];
              const dx = nextNode.x - entry.gx;
              const dy = nextNode.y - entry.gy;
              const dist = Math.hypot(dx, dy);
              const turnDiff = dist > 0.01 ? angleDiffAbs(entry.facingRad, Math.atan2(dx, dy)) : 0;
              const turnScale = turnDiff > 0.35 ? THREE.MathUtils.clamp(Math.cos(turnDiff * 0.75), 0.35, 1.0) : 1.0;
              const step = 1.26 * turnScale * dt;

              let avoidX = 0;
              let avoidY = 0;
              for (const pt of curPatients) {
                if (pt.state === 'in_treatment' || pt.state === 'ready_for_exam') continue;
                const ox = entry.gx - pt.gridX;
                const oy = entry.gy - pt.gridY;
                const od = Math.hypot(ox, oy);
                if (od > 0.01 && od < 0.62) {
                  const push = (0.62 - od) * 0.22;
                  avoidX += (ox / od) * push;
                  avoidY += (oy / od) * push;
                }
              }

              if (entry.path.length > 1 && dist <= 0.22) {
                entry.path.shift();
              } else if (dist <= Math.max(0.08, step)) {
                const res = resolveTileStep(entry.gx, entry.gy, nextNode.x, nextNode.y, 0.2, obstacles);
                entry.gx = res.x;
                entry.gy = res.y;
                entry.path.shift();
                entry.stuckTimer = 0;
              } else {
                const steerX = dx / dist + avoidX;
                const steerY = dy / dist + avoidY;
                const steerLen = Math.hypot(steerX, steerY) || 1;
                const res = resolveTileStep(
                  entry.gx,
                  entry.gy,
                  entry.gx + (steerX / steerLen) * step,
                  entry.gy + (steerY / steerLen) * step,
                  0.2,
                  obstacles
                );
                const movedDist = Math.hypot(res.x - entry.gx, res.y - entry.gy);
                entry.gx = res.x;
                entry.gy = res.y;
                if (res.blocked && movedDist < step * 0.24) {
                  entry.stuckTimer += dt;
                  if (entry.stuckTimer > 0.2) {
                    const dest = entry.path[entry.path.length - 1];
                    entry.path = dest
                      ? findGridPath(
                          entry.gx,
                          entry.gy,
                          dest.x,
                          dest.y,
                          curRooms,
                          curItems,
                          walkerFootprints,
                          obstacles
                        )
                      : [];
                    entry.stuckTimer = 0;
                    if (entry.path.length === 0) {
                      const app = findDeskApproach(entry.gx, entry.gy);
                      entry.recMode = 'to_desk';
                      entry.recCabinetId = undefined;
                      entry.path = findGridPath(
                        entry.gx,
                        entry.gy,
                        app.x,
                        app.y,
                        curRooms,
                        curItems,
                        walkerFootprints,
                        obstacles
                      );
                    }
                  }
                } else {
                  entry.stuckTimer = 0;
                }
              }
            } else {
              entry.recMode = 'at_cabinet';
              entry.recCabinetTimer = 0;
            }
            targetX = entry.gx + 0.5;
            targetZ = entry.gy + 0.5;
          } else if (mode === 'at_cabinet') {
            entry.recCabinetTimer = (entry.recCabinetTimer ?? 0) + dt;
            entry.recHoldingFile = entry.recCabinetTimer >= 0.55;
            if (entry.recCabinetTimer >= 1.45) {
              const placeApp = findPlaceApproach();
              entry.recDeskApproachX = placeApp.x;
              entry.recDeskApproachY = placeApp.y;
              entry.recHoldingFile = true;
              entry.path = findGridPath(
                entry.gx,
                entry.gy,
                placeApp.x,
                placeApp.y,
                curRooms,
                curItems,
                walkerFootprints,
                obstacles
              );
              entry.recMode = 'to_desk';
              entry.recCabinetId = undefined;
            }
            targetX = entry.gx + 0.5;
            targetZ = entry.gy + 0.5;
          } else if (mode === 'to_cooler') {
            if (checkinPatient && !entry.recHandledPatients.has(checkinPatient.id) && deskItem) {
              startCabinetRunForPatient(checkinPatient, false);
              targetX = entry.gx + 0.5;
              targetZ = entry.gy + 0.5;
            } else {
              const coolerStillFree =
                entry.recCoolerId &&
                curItems.some((it) => it.instanceId === entry.recCoolerId) &&
                !curPatients.some(
                  (pt) => pt.state === 'drinking_water' && pt.waterCoolerId === entry.recCoolerId
                );

              if (!coolerStillFree) {
              const app = findDeskApproach(entry.gx, entry.gy);
              entry.recDeskApproachX = app.x;
              entry.recDeskApproachY = app.y;
              entry.path = findGridPath(
                entry.gx,
                entry.gy,
                app.x,
                app.y,
                curRooms,
                curItems,
                walkerFootprints,
                obstacles
              );
              entry.recMode = 'to_desk';
              entry.recCoolerId = undefined;
            } else if (entry.path.length > 0) {
              entry.losTimer = (entry.losTimer ?? 0) - dt;
              if (entry.losTimer <= 0) {
                entry.losTimer = 0.22;
                trimLongestLOS(entry.gx, entry.gy, entry.path, 0.21);
              }
              const nextNode = entry.path[0];
              const dx = nextNode.x - entry.gx;
              const dy = nextNode.y - entry.gy;
              const dist = Math.hypot(dx, dy);
              const turnDiff = dist > 0.01 ? angleDiffAbs(entry.facingRad, Math.atan2(dx, dy)) : 0;
              const turnScale = turnDiff > 0.35 ? THREE.MathUtils.clamp(Math.cos(turnDiff * 0.75), 0.35, 1.0) : 1.0;
              const step = 1.24 * turnScale * dt;

              let avoidX = 0;
              let avoidY = 0;
              for (const pt of curPatients) {
                if (pt.state === 'in_treatment' || pt.state === 'ready_for_exam') continue;
                const ox = entry.gx - pt.gridX;
                const oy = entry.gy - pt.gridY;
                const od = Math.hypot(ox, oy);
                if (od > 0.01 && od < 0.62) {
                  const push = (0.62 - od) * 0.22;
                  avoidX += (ox / od) * push;
                  avoidY += (oy / od) * push;
                }
              }

              if (entry.path.length > 1 && dist <= 0.22) {
                entry.path.shift();
              } else if (dist <= Math.max(0.08, step)) {
                const res = resolveTileStep(entry.gx, entry.gy, nextNode.x, nextNode.y, 0.2, obstacles);
                entry.gx = res.x;
                entry.gy = res.y;
                entry.path.shift();
                entry.stuckTimer = 0;
              } else {
                const steerX = dx / dist + avoidX;
                const steerY = dy / dist + avoidY;
                const steerLen = Math.hypot(steerX, steerY) || 1;
                const res = resolveTileStep(
                  entry.gx,
                  entry.gy,
                  entry.gx + (steerX / steerLen) * step,
                  entry.gy + (steerY / steerLen) * step,
                  0.2,
                  obstacles
                );
                const movedDist = Math.hypot(res.x - entry.gx, res.y - entry.gy);
                entry.gx = res.x;
                entry.gy = res.y;
                if (res.blocked && movedDist < step * 0.24) {
                  entry.stuckTimer += dt;
                  if (entry.stuckTimer > 0.2) {
                    const dest = entry.path[entry.path.length - 1];
                    entry.path = dest
                      ? findGridPath(
                          entry.gx,
                          entry.gy,
                          dest.x,
                          dest.y,
                          curRooms,
                          curItems,
                          walkerFootprints,
                          obstacles
                        )
                      : [];
                    entry.stuckTimer = 0;
                    if (entry.path.length === 0) {
                      const app = findDeskApproach(entry.gx, entry.gy);
                      entry.recMode = 'to_desk';
                      entry.recCoolerId = undefined;
                      entry.path = findGridPath(
                        entry.gx,
                        entry.gy,
                        app.x,
                        app.y,
                        curRooms,
                        curItems,
                        walkerFootprints,
                        obstacles
                      );
                    }
                  }
                } else {
                  entry.stuckTimer = 0;
                }
              }
            } else {
              entry.recMode = 'drinking';
              entry.recDrinkTimer = 0;
            }
            }
            targetX = entry.gx + 0.5;
            targetZ = entry.gy + 0.5;
          } else if (mode === 'drinking') {
            entry.recDrinkTimer = (entry.recDrinkTimer ?? 0) + dt;
            const wtMs = entry.recDrinkTimer * 1000;
            recDrinkElapsedMs = wtMs;
            const coolerEntry = entry.recCoolerId ? itemMeshes.get(entry.recCoolerId) : undefined;
            const wc = coolerEntry?.mesh.userData.waterCooler as WaterCoolerRigMeta | undefined;

            if (wtMs < 1450) {
              recDrinkStage = 'filling';
              if (wc) {
                const fillFrac = THREE.MathUtils.clamp(wtMs / 1200, 0.06, 1);
                wc.alcoveCup.visible = wtMs < 1210;
                wc.alcoveWater.scale.y = fillFrac;
                wc.alcoveWater.position.y = 0.008 + fillFrac * 0.028;
                wc.stream.visible = wtMs < 1200;
                wc.stream.scale.x = 0.85 + 0.18 * Math.sin(timeSec * 30);
                wc.stream.scale.z = wc.stream.scale.x;
                wc.bubble.visible = wtMs < 1200;
                wc.bubble.position.y = 0.99 + ((timeSec * 0.36) % 0.25);
              }
            } else if (wtMs < 3450) {
              recDrinkStage = 'sipping';
            } else if (wtMs < 3850) {
              recDrinkStage = 'returning';
              if (wtMs >= 3720 && entry.recCoolerId && wc) {
                coolerReturnUntil.set(entry.recCoolerId, timeSec + 8.5);
                wc.returnedCup.visible = true;
              }
            } else {
              const app = findDeskApproach(entry.gx, entry.gy);
              entry.recDeskApproachX = app.x;
              entry.recDeskApproachY = app.y;
              entry.path = findGridPath(
                entry.gx,
                entry.gy,
                app.x,
                app.y,
                curRooms,
                curItems,
                walkerFootprints,
                obstacles
              );
              entry.recMode = 'to_desk';
              entry.recCoolerId = undefined;
            }
            targetX = entry.gx + 0.5;
            targetZ = entry.gy + 0.5;
          } else if (mode === 'placing_file') {
            if (!deskItem || !deskPose) {
              entry.recHoldingFile = false;
              entry.recMode = 'desk';
              if (entry.recTargetPatientId) {
                latestRef.current.onReceptionCheckinDone?.(entry.recTargetPatientId);
                entry.recTargetPatientId = undefined;
              }
            } else {
              entry.recPlaceTimer = (entry.recPlaceTimer ?? 0) + dt;
              if (entry.recPlaceTimer >= 0.52 && entry.recHoldingFile) {
                entry.recHoldingFile = false;
                entry.recDeskFileTimer = 8.0;
                if (entry.recTargetPatientId) {
                  latestRef.current.onReceptionCheckinDone?.(entry.recTargetPatientId);
                  entry.recTargetPatientId = undefined;
                }
              }
              if (entry.recPlaceTimer >= 0.9) {
                const app = findDeskApproach(entry.gx, entry.gy);
                entry.recDeskApproachX = app.x;
                entry.recDeskApproachY = app.y;
                entry.path = findGridPath(
                  entry.gx,
                  entry.gy,
                  app.x,
                  app.y,
                  curRooms,
                  curItems,
                  walkerFootprints,
                  obstacles
                );
                entry.recMode = 'to_desk';
              }
            }
            targetX = entry.gx + 0.5;
            targetZ = entry.gy + 0.5;
          } else {
            // recMode === 'to_desk': walk to file placement spot if carrying file, else return smoothly to chair (or pivot to cabinet if a patient just checked in)
            const carryingForPlace = Boolean(entry.recHoldingFile && deskItem && deskPose);
            if (!carryingForPlace && checkinPatient && !entry.recHandledPatients.has(checkinPatient.id) && deskItem) {
              startCabinetRunForPatient(checkinPatient, false);
              targetX = entry.gx + 0.5;
              targetZ = entry.gy + 0.5;
            } else {
            const latestApp = carryingForPlace
              ? findPlaceApproach()
              : findDeskApproach(entry.gx, entry.gy);
            if (
              entry.recDeskApproachX === undefined ||
              entry.recDeskApproachY === undefined ||
              Math.hypot(latestApp.x - entry.recDeskApproachX, latestApp.y - entry.recDeskApproachY) > 0.35
            ) {
              entry.recDeskApproachX = latestApp.x;
              entry.recDeskApproachY = latestApp.y;
              entry.path = findGridPath(
                entry.gx,
                entry.gy,
                latestApp.x,
                latestApp.y,
                curRooms,
                curItems,
                walkerFootprints,
                obstacles
              );
            }

            if (entry.path.length > 0) {
              entry.losTimer = (entry.losTimer ?? 0) - dt;
              if (entry.losTimer <= 0) {
                entry.losTimer = 0.22;
                trimLongestLOS(entry.gx, entry.gy, entry.path, 0.21);
              }
              const nextNode = entry.path[0];
              const dx = nextNode.x - entry.gx;
              const dy = nextNode.y - entry.gy;
              const dist = Math.hypot(dx, dy);
              const turnDiff = dist > 0.01 ? angleDiffAbs(entry.facingRad, Math.atan2(dx, dy)) : 0;
              const turnScale = turnDiff > 0.35 ? THREE.MathUtils.clamp(Math.cos(turnDiff * 0.75), 0.35, 1.0) : 1.0;
              const step = 1.26 * turnScale * dt;
              if (entry.path.length > 1 && dist <= 0.22) {
                entry.path.shift();
              } else if (dist <= Math.max(0.08, step)) {
                const res = resolveTileStep(entry.gx, entry.gy, nextNode.x, nextNode.y, 0.2, obstacles);
                entry.gx = res.x;
                entry.gy = res.y;
                entry.path.shift();
                entry.stuckTimer = 0;
              } else {
                const res = resolveTileStep(
                  entry.gx,
                  entry.gy,
                  entry.gx + (dx / dist) * step,
                  entry.gy + (dy / dist) * step,
                  0.2,
                  obstacles
                );
                const movedDist = Math.hypot(res.x - entry.gx, res.y - entry.gy);
                entry.gx = res.x;
                entry.gy = res.y;
                if (res.blocked && movedDist < step * 0.24) {
                  entry.stuckTimer += dt;
                  if (entry.stuckTimer > 0.2) {
                    const dest = entry.path[entry.path.length - 1];
                    entry.path = dest
                      ? findGridPath(
                          entry.gx,
                          entry.gy,
                          dest.x,
                          dest.y,
                          curRooms,
                          curItems,
                          walkerFootprints,
                          obstacles
                        )
                      : [];
                    entry.stuckTimer = 0;
                  }
                } else {
                  entry.stuckTimer = 0;
                }
              }
              targetX = entry.gx + 0.5;
              targetZ = entry.gy + 0.5;
            } else if (carryingForPlace) {
              // Arrived right beside the reception desk carrying the chart -> place it cleanly on the table
              entry.recMode = 'placing_file';
              entry.recPlaceTimer = 0;
              targetX = entry.gx + 0.5;
              targetZ = entry.gy + 0.5;
            } else {
              const goalGx = seatX - 0.5;
              const goalGy = seatZ - 0.5;
              const dx = goalGx - entry.gx;
              const dy = goalGy - entry.gy;
              const dist = Math.hypot(dx, dy);
              const step = 1.18 * dt;
              const hasDeskFile = (entry.recDeskFileTimer ?? 0) > 0;
              if (dist <= Math.max(0.1, step)) {
                entry.gx = goalGx;
                entry.gy = goalGy;
                entry.recMode = 'desk';
                entry.recHoldingFile = false;
                entry.recStateTimer = 18 + Math.random() * 14;
                entry.recSeatedActivity = hasDeskFile ? 'writing' : 'typing';
                entry.recActivityTimer = 4 + Math.random() * 4;
              } else {
                const res = resolveTileStep(
                  entry.gx,
                  entry.gy,
                  entry.gx + (dx / dist) * step,
                  entry.gy + (dy / dist) * step,
                  0.18,
                  obstacles,
                  deskItem?.instanceId
                );
                const moved = Math.hypot(res.x - entry.gx, res.y - entry.gy);
                entry.gx = res.x;
                entry.gy = res.y;
                if (res.blocked && moved < step * 0.15) {
                  entry.gx = goalGx;
                  entry.gy = goalGy;
                  entry.recMode = 'desk';
                  entry.recHoldingFile = false;
                  entry.recStateTimer = 18 + Math.random() * 14;
                }
              }
              targetX = entry.gx + 0.5;
              targetZ = entry.gy + 0.5;
            }
            }
          }
        } else {
          // Therapist autonomous smooth patrol across unlocked rooms & near active patients
          if (entry.path.length > 0) {
            entry.losTimer = (entry.losTimer ?? 0) - dt;
            if (entry.losTimer <= 0) {
              entry.losTimer = 0.22;
              trimLongestLOS(entry.gx, entry.gy, entry.path, 0.24);
            }

            const nextNode = entry.path[0];
            const dx = nextNode.x - entry.gx;
            const dy = nextNode.y - entry.gy;
            const dist = Math.hypot(dx, dy);
            const turnDiff = dist > 0.01 ? angleDiffAbs(entry.facingRad, Math.atan2(dx, dy)) : 0;
            const turnScale = turnDiff > 0.35 ? THREE.MathUtils.clamp(Math.cos(turnDiff * 0.75), 0.35, 1.0) : 1.0;
            const step = 1.20 * turnScale * dt;

            const isNearStaffDoor =
              Math.hypot(entry.gx - 11.5, entry.gy - 14) < 0.8 ||
              Math.hypot(entry.gx - 6, entry.gy - 9.5) < 0.8 ||
              Math.hypot(entry.gx - 16, entry.gy - 9.5) < 0.8 ||
              Math.hypot(entry.gx - 11.5, entry.gy - 5) < 0.8;

            let avoidX = 0;
            let avoidY = 0;
            if (!isNearStaffDoor) {
              for (const pt of curPatients) {
                if (pt.state === 'in_treatment' || pt.state === 'ready_for_exam') continue;
                const ox = entry.gx - pt.gridX;
                const oy = entry.gy - pt.gridY;
                const od = Math.hypot(ox, oy);
                if (od > 0.01 && od < 0.68) {
                  const push = (0.68 - od) * 0.24;
                  avoidX += (ox / od) * push;
                  avoidY += (oy / od) * push;
                }
              }
            }

            if (entry.path.length > 1 && dist <= 0.22) {
              entry.path.shift();
            } else if (dist <= Math.max(0.08, step)) {
              const res = resolveTileStep(entry.gx, entry.gy, nextNode.x, nextNode.y, 0.22, obstacles);
              entry.gx = res.x;
              entry.gy = res.y;
              entry.path.shift();
              entry.stuckTimer = 0;
            } else {
              const steerX = dx / dist + avoidX;
              const steerY = dy / dist + avoidY;
              const steerLen = Math.hypot(steerX, steerY) || 1;
              const candX = entry.gx + (steerX / steerLen) * step;
              const candY = entry.gy + (steerY / steerLen) * step;
              const res = resolveTileStep(entry.gx, entry.gy, candX, candY, 0.22, obstacles);
              const movedDist = Math.hypot(res.x - entry.gx, res.y - entry.gy);
              entry.gx = res.x;
              entry.gy = res.y;
              if (res.blocked && movedDist < step * 0.24) {
                entry.stuckTimer += dt;
                if (entry.stuckTimer > 0.2) {
                  const dest = entry.path[entry.path.length - 1];
                  const wasLastNode = entry.path.length <= 1;
                  const rerouted =
                    dest && !wasLastNode
                      ? findGridPath(
                          entry.gx,
                          entry.gy,
                          dest.x,
                          dest.y,
                          curRooms,
                          curItems,
                          walkerFootprints,
                          obstacles
                        )
                      : [];
                  if (rerouted.length === 0 || (wasLastNode && rerouted.length <= 1)) {
                    entry.path = [];
                    entry.pauseTimer = 0.15;
                    if (!isTileWalkable(entry.gx, entry.gy, 0.22, obstacles)) {
                      const safe = findNearestWalkableTile(entry.gx, entry.gy, 0.24, obstacles);
                      entry.gx = safe.x;
                      entry.gy = safe.y;
                    }
                  } else {
                    entry.path = rerouted;
                  }
                  entry.stuckTimer = 0;
                }
              } else {
                entry.stuckTimer = 0;
              }
            }
          } else {
            entry.pauseTimer -= dt;
            if (entry.pauseTimer <= 0) {
              const activePt =
                curPatients.find((pt) => pt.state === 'in_treatment') ||
                curPatients.find((pt) => pt.state === 'ready_for_exam');

              let pickedPath: Array<{ x: number; y: number }> = [];
              if (activePt && Math.random() < 0.65) {
                const adjOffsets = [
                  [1, 0],
                  [-1, 0],
                  [0, 1],
                  [0, -1],
                  [1, 1],
                  [-1, 1],
                ];
                for (const [ox, oy] of adjOffsets) {
                  const cx = Math.round(activePt.gridX) + ox;
                  const cy = Math.round(activePt.gridY) + oy;
                  if (isTileWalkable(cx, cy, 0.24, obstacles) && Math.hypot(cx - entry.gx, cy - entry.gy) > 1.0) {
                    const pTest = findGridPath(
                      entry.gx,
                      entry.gy,
                      cx,
                      cy,
                      curRooms,
                      curItems,
                      walkerFootprints,
                      obstacles
                    );
                    if (pTest.length > 0) {
                      pickedPath = pTest;
                      break;
                    }
                  }
                }
              }

              if (pickedPath.length === 0) {
                const unlockedRooms = curRooms.filter((r) => r.unlocked);
                for (let tries = 0; tries < 10; tries++) {
                  const rm = unlockedRooms[Math.floor(Math.random() * unlockedRooms.length)];
                  if (!rm) break;
                  const rx = Math.floor(rm.minX + 1 + Math.random() * Math.max(1, rm.maxX - rm.minX - 1));
                  const ry = Math.floor(rm.minY + 1 + Math.random() * Math.max(1, rm.maxY - rm.minY - 1));
                  if (isTileWalkable(rx, ry, 0.24, obstacles) && Math.hypot(rx - entry.gx, ry - entry.gy) > 1.0) {
                    const pTest = findGridPath(
                      entry.gx,
                      entry.gy,
                      rx,
                      ry,
                      curRooms,
                      curItems,
                      walkerFootprints,
                      obstacles
                    );
                    if (pTest.length > 0) {
                      pickedPath = pTest;
                      break;
                    }
                  }
                }
              }

              if (pickedPath.length > 0) {
                entry.path = pickedPath;
                entry.pauseTimer = 1.6 + Math.random() * 2.0;
              } else {
                entry.pauseTimer = 0.45;
              }
            }
          }

          targetX = entry.gx + 0.5;
          targetZ = entry.gy + 0.5;
        }

        const prevVisX = entry.visX;
        const prevVisZ = entry.visZ;
        const recActiveMode = entry.recMode || 'desk';
        if (s.role === 'receptionist') {
          const isSeatTransition =
            recActiveMode === 'desk' ||
            recActiveMode === 'leaving_seat' ||
            (recActiveMode === 'to_desk' && entry.path.length === 0);
          if (isSeatTransition) {
            entry.visX = THREE.MathUtils.damp(entry.visX, targetX, 15.0, dt);
            entry.visZ = THREE.MathUtils.damp(entry.visZ, targetZ, 15.0, dt);
          } else {
            // Walking path already moves cleanly via resolveTileStep (zero corner lag snag!)
            entry.visX = targetX;
            entry.visZ = targetZ;
          }
        } else {
          entry.visX = targetX;
          entry.visZ = targetZ;
        }

        const mdx = entry.visX - prevVisX;
        const mdz = entry.visZ - prevVisZ;
        const invDt = dt > 0.0001 ? 1 / dt : 60;
        entry.vx = mdx * invDt;
        entry.vz = mdz * invDt;
        const stepDist = Math.hypot(mdx, mdz);
        const realSpeed = stepDist * invDt;
        const distRem = Math.hypot(targetX - entry.visX, targetZ - entry.visZ);
        const recWalking =
          s.role === 'receptionist' &&
          recActiveMode !== 'desk' &&
          recActiveMode !== 'drinking' &&
          recActiveMode !== 'at_cabinet' &&
          recActiveMode !== 'placing_file' &&
          !(recActiveMode === 'leaving_seat' && entry.sitBlend >= 0.22);
        const logicalMoving =
          s.role === 'receptionist'
            ? recWalking && (entry.path.length > 0 || distRem > 0.04)
            : entry.path.length > 0 || distRem > 0.05;
        isMoving =
          s.role === 'receptionist'
            ? recWalking && (realSpeed > 0.1 || (logicalMoving && stepDist > 0.0016))
            : realSpeed > 0.12 || (logicalMoving && stepDist > 0.0018);

        const targetWalkBlendSt = isMoving
          ? THREE.MathUtils.clamp(realSpeed / 1.15, 0.16, 1.08)
          : 0;
        entry.walkBlend = THREE.MathUtils.damp(
          entry.walkBlend,
          targetWalkBlendSt,
          isMoving ? 9.5 : 11.5,
          dt
        );
        const shouldStaffSit =
          s.role === 'receptionist' && recActiveMode === 'desk' && distRem < 0.25;
        entry.sitBlend = THREE.MathUtils.damp(entry.sitBlend, shouldStaffSit ? 1 : 0, 7.8, dt);

        const staffPushTarget = computeDoorPushTarget(
          entry.visX,
          entry.visZ,
          entry.vx,
          entry.vz,
          isMoving && !shouldStaffSit,
          worldDoors,
          unlockedSet
        );
        entry.doorPush = THREE.MathUtils.damp(
          entry.doorPush,
          staffPushTarget,
          staffPushTarget > entry.doorPush ? 14 : 8,
          dt
        );

        const surfSt = getSurfaceElevation(entry.visX, entry.visZ);
        entry.groundY = THREE.MathUtils.damp(
          entry.groundY,
          surfSt.actorY,
          surfSt.onStairs ? 22.0 : 18.0,
          dt
        );
        const rawStairClimbSt =
          surfSt.onStairs && isMoving ? THREE.MathUtils.clamp(-entry.vx / 1.05, -1, 1) : 0;
        entry.stairClimb = THREE.MathUtils.damp(entry.stairClimb, rawStairClimbSt, 11.0, dt);

        const prevFacingSt = entry.facingRad;
        if (stepDist > 0.0005 && (isMoving || entry.walkBlend > 0.04)) {
          entry.walkPhase += stepDist * (surfSt.onStairs ? 7.4 : 5.95);
          if (stepDist > 0.0008 && isMoving) {
            const targetAngle = Math.atan2(mdx, mdz);
            entry.facingRad = lerpAngle(entry.facingRad, targetAngle, Math.min(1, dt * 7.6));
          }
        }

        if (!isMoving) {
          if (s.role === 'receptionist') {
            if (recActiveMode === 'drinking' && entry.recCoolerFacing !== undefined) {
              entry.facingRad = lerpAngle(entry.facingRad, entry.recCoolerFacing, Math.min(1, dt * 10));
            } else if (recActiveMode === 'at_cabinet' && entry.recCabinetFacing !== undefined) {
              entry.facingRad = lerpAngle(entry.facingRad, entry.recCabinetFacing, Math.min(1, dt * 10));
            } else if (recActiveMode === 'placing_file') {
              const deskObj = curItems.find((it) => it.catalogId === 'reception_desk');
              if (deskObj) {
                const dp = getReceptionDeskPose(deskObj);
                const placeLook = Math.atan2(
                  dp.deskFileWorldX - entry.visX,
                  dp.deskFileWorldZ - entry.visZ
                );
                entry.facingRad = lerpAngle(entry.facingRad, placeLook, Math.min(1, dt * 14));
              }
            } else if (recActiveMode === 'desk') {
              const deskObj = curItems.find((it) => it.catalogId === 'reception_desk');
              const dpNow = deskObj ? getReceptionDeskPose(deskObj) : null;
              const checkinPt = curPatients.find((pt) => pt.state === 'checkin_at_desk');
              let glanceTarget = checkinPt;
              if (!glanceTarget) {
                glanceTarget = curPatients.find(
                  (pt) =>
                    pt.state === 'arriving' &&
                    Math.hypot(pt.gridX + 0.5 - entry!.visX, pt.gridY + 0.5 - entry!.visZ) < 4.0
                );
              }
              if (!glanceTarget && entry.recSeatedActivity === 'glance') {
                let bestD = 4.6;
                for (const pt of curPatients) {
                  if (pt.state !== 'waiting_checkin' && pt.state !== 'walking_to_wait') continue;
                  const ptRig = patientRigs.get(pt.id);
                  const px = ptRig ? ptRig.visX : pt.gridX + 0.5;
                  const pz = ptRig ? ptRig.visZ : pt.gridY + 0.5;
                  const d = Math.hypot(px - entry.visX, pz - entry.visZ);
                  if (d < bestD) {
                    bestD = d;
                    glanceTarget = pt;
                  }
                }
              }
              let desiredFacing = recSeatFacing;
              if (glanceTarget) {
                const ptRig = patientRigs.get(glanceTarget.id);
                const px = ptRig ? ptRig.visX : glanceTarget.gridX + 0.5;
                const pz = ptRig ? ptRig.visZ : glanceTarget.gridY + 0.5;
                const py = (ptRig ? ptRig.groundY : entry.groundY) + 1.38;
                recLookTargetWorld = { x: px, y: py, z: pz };
                const rawAng = Math.atan2(px - entry.visX, pz - entry.visZ);
                let delta = rawAng - recSeatFacing;
                while (delta > Math.PI) delta -= Math.PI * 2;
                while (delta < -Math.PI) delta += Math.PI * 2;
                desiredFacing = recSeatFacing + THREE.MathUtils.clamp(delta, -0.45, 0.45);
              } else if (dpNow && entry.recSeatedActivity === 'writing') {
                recLookTargetWorld = {
                  x: dpNow.deskFileWorldX,
                  y: entry.groundY + 0.78,
                  z: dpNow.deskFileWorldZ,
                };
              } else if (dpNow && entry.recSeatedActivity === 'typing') {
                recLookTargetWorld = {
                  x: dpNow.monitorWorldX,
                  y: entry.groundY + 0.94,
                  z: dpNow.monitorWorldZ,
                };
              }
              entry.facingRad = lerpAngle(entry.facingRad, desiredFacing, Math.min(1, dt * 8));
            }
          } else {
            const watchPatient =
              curPatients.find((pt) => pt.state === 'in_treatment') ||
              curPatients.find((pt) => pt.state === 'ready_for_exam') ||
              curPatients.find((pt) => pt.state === 'waiting_checkin');
            if (watchPatient) {
              const wRig = patientRigs.get(watchPatient.id);
              const px = wRig ? wRig.visX : watchPatient.gridX + 0.5;
              const pz = wRig ? wRig.visZ : watchPatient.gridY + 0.5;
              const lookAng = Math.atan2(px - entry.visX, pz - entry.visZ);
              entry.facingRad = lerpAngle(entry.facingRad, lookAng, Math.min(1, dt * 6));
            }
          }
        }

        const rawTurnSt = isMoving
          ? THREE.MathUtils.clamp(
              (shortestAngleDelta(prevFacingSt, entry.facingRad) / Math.max(0.008, dt)) * 0.022,
              -0.09,
              0.09
            )
          : 0;
        entry.turnLean = THREE.MathUtils.damp(entry.turnLean, rawTurnSt, 9.0, dt);

        entry.rig.root.position.set(entry.visX, entry.groundY, entry.visZ);
        entry.rig.root.visible = !(isPlayerActor && fppSmoothNow > 0.45);
        if (
          entry.rig.root.visible &&
          (isMoving ||
            entry.walkBlend > 0.05 ||
            (entry.sitBlend > 0.04 && entry.sitBlend < 0.96) ||
            entry.doorPush > 0.04)
        ) {
          actorsOrEquipMoving = true;
        }
        animateHumanoid3D(entry.rig, {
          pose: shouldStaffSit ? 'seated' : 'standing',
          walkPhase: entry.walkPhase,
          isMoving,
          walkBlend: entry.walkBlend,
          sitBlend: entry.sitBlend,
          doorPush: entry.doorPush,
          seatHeight: recSeatHeight,
          facingRad: entry.facingRad,
          turnLean: entry.turnLean,
          timeSec,
          isSelected: false,
          isDrinking: recActiveMode === 'drinking',
          drinkStage: recActiveMode === 'drinking' ? recDrinkStage : 'none',
          drinkElapsedMs: recActiveMode === 'drinking' ? recDrinkElapsedMs : undefined,
          holdingFile: s.role === 'receptionist' && Boolean(entry.recHoldingFile),
          pickingFile: s.role === 'receptionist' && recActiveMode === 'at_cabinet',
          pickElapsedMs:
            s.role === 'receptionist' && recActiveMode === 'at_cabinet'
              ? (entry.recCabinetTimer ?? 0) * 1000
              : undefined,
          placingFile: s.role === 'receptionist' && recActiveMode === 'placing_file',
          placeElapsedMs:
            s.role === 'receptionist' && recActiveMode === 'placing_file'
              ? (entry.recPlaceTimer ?? 0) * 1000
              : undefined,
          actorSeed: entry.actorSeed,
          seatedActivity:
            s.role === 'receptionist' && shouldStaffSit
              ? entry.recSeatedActivity || 'typing'
              : 'idle',
          lookTargetWorld: s.role === 'receptionist' ? recLookTargetWorld : null,
          stairClimb: entry.stairClimb,
        });
      };

      if (includePlayer) {
        processStaffMember(playerStaffSpec);
      }
      for (let si = 0; si < curStaff.length; si++) {
        processStaffMember(curStaff[si]);
      }

      for (const [id, entry] of staffRigs.entries()) {
        if (!activeStaffIds.has(id)) {
          actorsLayer.remove(entry.rig.root);
          disposeHumanoid3D(entry.rig);
          staffRigs.delete(id);
        }
      }
    };

    let cachedOverlayCanvas: HTMLCanvasElement | null = null;
    let cachedOverlayCtx: CanvasRenderingContext2D | null = null;
    let overlayWasNonEmpty = true;
    let lastOverlaySig = '';
    const _sp0 = { x: 0, y: 0 };
    const _sp1 = { x: 0, y: 0 };
    const _sp2 = { x: 0, y: 0 };
    const _sp3 = { x: 0, y: 0 };

    const drawOverlayBadges = () => {
      const overlay = overlayCanvasRef.current;
      if (!overlay) return;

      const {
        rooms: curRooms,
        placedItems: curItems,
        patients: curPatients,
        placementDraft: curDraft,
        editMode: isEdit,
        floatingFeedbacks: fbs,
        language: lang,
        selectedTreeId: selTreeId,
        selectedTreatmentWaitPatientId: selTreatWaitId,
        pendingStationIdForPick: pendStationId,
        catalogMap: curCatMap,
        isPlacementValid: checkValid,
      } = latestRef.current;

      let hasLockedRooms = false;
      let lockedSig = '';
      for (let i = 0; i < curRooms.length; i++) {
        if (!curRooms[i].unlocked) {
          hasLockedRooms = true;
          lockedSig += curRooms[i].id + ',';
        }
      }
      let hasTreatWaitPts = false;
      let treatWaitSig = '';
      for (let i = 0; i < curPatients.length; i++) {
        const pt = curPatients[i];
        if (pt.state === 'waiting_in_treatment' || pt.state === 'walking_to_treatment_wait') {
          hasTreatWaitPts = true;
          treatWaitSig += `${pt.id}:${pt.state}:${pt.gridX.toFixed(1)},${pt.gridY.toFixed(1)},`;
        }
      }
      const isEmptyOverlay =
        !sceneAssetsInitialized ||
        (!curDraft &&
          !isEdit &&
          !selTreeId &&
          fbs.length === 0 &&
          !hasLockedRooms &&
          !hasTreatWaitPts &&
          !selTreatWaitId &&
          !pendStationId);

      if (isEmptyOverlay && !overlayWasNonEmpty) {
        return;
      }

      const w = Math.max(1, overlay.clientWidth || containerW);
      const h = Math.max(1, overlay.clientHeight || containerH);
      const csNow = camStateRef.current;
      const fppActiveNow = fppCamRef.current.blend > 0.08;
      const draftSig = curDraft
        ? `${curDraft.catalogItem.id}_${curDraft.hoverX}_${curDraft.hoverY}_${curDraft.rotation}_${draggingDraftActiveRef.current ? 1 : 0}`
        : '';
      const animBucket =
        fbs.length > 0 || selTreatWaitId || pendStationId || hasTreatWaitPts
          ? Math.floor(Date.now() / 80)
          : 0;
      const ovSig = `${w}x${h}|${fppActiveNow ? 1 : 0}|${csNow.curX.toFixed(3)},${csNow.curZ.toFixed(3)},${csNow.curZoom.toFixed(3)},${csNow.curYaw.toFixed(3)}|${isEdit ? (hoveredEditItemIdRef.current || '_') : ''}|${curItems.length}|${selTreeId || ''}|${selTreatWaitId || ''}|${pendStationId || ''}|${treatWaitSig}|${lang}|${lockedSig}|${draftSig}|${sceneAssetsInitialized ? 1 : 0}|${animBucket}`;
      if (ovSig === lastOverlaySig) {
        return;
      }
      lastOverlaySig = ovSig;

      const odpr = getTargetDpr(w, h);
      const targetOvW = Math.max(1, Math.round(w * odpr));
      const targetOvH = Math.max(1, Math.round(h * odpr));
      if (overlay.width !== targetOvW || overlay.height !== targetOvH) {
        overlay.width = targetOvW;
        overlay.height = targetOvH;
      }

      if (overlay !== cachedOverlayCanvas) {
        cachedOverlayCanvas = overlay;
        cachedOverlayCtx = overlay.getContext('2d');
      }
      const ctx = cachedOverlayCtx;
      if (!ctx) return;
      ctx.setTransform(targetOvW / w, 0, 0, targetOvH / h, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (fppActiveNow) {
        if (overlayWasNonEmpty) {
          const wClr = Math.max(1, overlay.clientWidth || containerW);
          const hClr = Math.max(1, overlay.clientHeight || containerH);
          if (overlay !== cachedOverlayCanvas) {
            cachedOverlayCanvas = overlay;
            cachedOverlayCtx = overlay.getContext('2d');
          }
          if (cachedOverlayCtx) {
            cachedOverlayCtx.setTransform(1, 0, 0, 1, 0, 0);
            cachedOverlayCtx.clearRect(0, 0, overlay.width || wClr, overlay.height || hClr);
          }
          overlayWasNonEmpty = false;
        }
        return;
      }

      if (isEmptyOverlay) {
        overlayWasNonEmpty = false;
        return;
      }
      overlayWasNonEmpty = true;

      const projectToScreen = (
        wx: number,
        wy: number,
        wz: number,
        out: { x: number; y: number } = _sp0
      ) => {
        _projVec.set(wx, wy, wz).project(camera);
        out.x = (_projVec.x * 0.5 + 0.5) * w;
        out.y = (-_projVec.y * 0.5 + 0.5) * h;
        return out;
      };

      const drawWallBracket = (
        gx: number,
        gy: number,
        rot: 0 | 1 | 2 | 3,
        strokeColor: string,
        fillColor: string | null,
        lineWidth = 2.0
      ) => {
        const onOuter = (rot === 0 && gx === 2) || (rot === 1 && gy === 2);
        const yLow = (onOuter ? 1.18 : 0.78) + CLINIC_FLOOR_ELEV;
        const yHigh = (onOuter ? 2.18 : 1.72) + CLINIC_FLOOR_ELEV;
        if (rot === 0) {
          const wx = gx === 2 ? 2.155 : 12.105;
          projectToScreen(wx, yLow, gy + 0.08, _sp0);
          projectToScreen(wx, yLow, gy + 0.92, _sp1);
          projectToScreen(wx, yHigh, gy + 0.92, _sp2);
          projectToScreen(wx, yHigh, gy + 0.08, _sp3);
        } else {
          const wz = gy === 2 ? 2.155 : 10.105;
          projectToScreen(gx + 0.08, yLow, wz, _sp0);
          projectToScreen(gx + 0.92, yLow, wz, _sp1);
          projectToScreen(gx + 0.92, yHigh, wz, _sp2);
          projectToScreen(gx + 0.08, yHigh, wz, _sp3);
        }
        if (fillColor) {
          ctx.fillStyle = fillColor;
          ctx.beginPath();
          ctx.moveTo(_sp0.x, _sp0.y);
          ctx.lineTo(_sp1.x, _sp1.y);
          ctx.lineTo(_sp2.x, _sp2.y);
          ctx.lineTo(_sp3.x, _sp3.y);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(_sp0.x, _sp0.y);
        ctx.lineTo(_sp1.x, _sp1.y);
        ctx.lineTo(_sp2.x, _sp2.y);
        ctx.lineTo(_sp3.x, _sp3.y);
        ctx.closePath();
        ctx.stroke();
      };

      const drawFloorCornerBrackets = (
        x0: number,
        z0: number,
        wTile: number,
        dTile: number,
        strokeColor: string,
        fillColor: string | null,
        lineWidth = 2.4
      ) => {
        const pad = 0.04;
        const ax = x0 + pad;
        const bx = x0 + wTile - pad;
        const az = z0 + pad;
        const bz = z0 + dTile - pad;
        const arm = Math.min(0.28, wTile * 0.28, dTile * 0.28);
        const floorSurfY = getSurfaceElevation(x0 + 0.5, z0 + 0.5).floorY;
        const fillY = floorSurfY + 0.015;
        const lineY = floorSurfY + 0.025;

        if (fillColor) {
          projectToScreen(ax, fillY, az, _sp0);
          projectToScreen(bx, fillY, az, _sp1);
          projectToScreen(bx, fillY, bz, _sp2);
          projectToScreen(ax, fillY, bz, _sp3);
          ctx.fillStyle = fillColor;
          ctx.beginPath();
          ctx.moveTo(_sp0.x, _sp0.y);
          ctx.lineTo(_sp1.x, _sp1.y);
          ctx.lineTo(_sp2.x, _sp2.y);
          ctx.lineTo(_sp3.x, _sp3.y);
          ctx.closePath();
          ctx.fill();
        }

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const drawCorner = (cx: number, cz: number, sx: number, sz: number) => {
          projectToScreen(cx + sx * arm, lineY, cz, _sp0);
          projectToScreen(cx, lineY, cz, _sp1);
          projectToScreen(cx, lineY, cz + sz * arm, _sp2);
          ctx.beginPath();
          ctx.moveTo(_sp0.x, _sp0.y);
          ctx.lineTo(_sp1.x, _sp1.y);
          ctx.lineTo(_sp2.x, _sp2.y);
          ctx.stroke();
        };
        drawCorner(ax, az, 1, 1);
        drawCorner(bx, az, -1, 1);
        drawCorner(bx, bz, -1, -1);
        drawCorner(ax, bz, 1, -1);
      };

      // 0. Clean Architectural Placement Outline (zero full-clinic wireframe clutter!)
      if (curDraft) {
        ctx.save();
        const effW = curDraft.rotation % 2 === 0 ? curDraft.catalogItem.width : curDraft.catalogItem.depth;
        const effD = curDraft.rotation % 2 === 0 ? curDraft.catalogItem.depth : curDraft.catalogItem.width;
        const valid = checkValid(curDraft.hoverX, curDraft.hoverY, curDraft);
        const accent = valid ? '#10b981' : '#ef4444';
        const tint = valid ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.10)';

        if (curDraft.catalogItem.isWallDecor) {
          drawWallBracket(curDraft.hoverX, curDraft.hoverY, curDraft.rotation, accent, tint, 2.2);
        } else {
          // Subtle micro-dots ONLY at immediate +-1 surrounding corners while actively dragging for clean alignment
          if (draggingDraftActiveRef.current) {
            const dotY =
              getSurfaceElevation(curDraft.hoverX + 0.5, curDraft.hoverY + 0.5).floorY + 0.015;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
            for (
              let gx = Math.floor(curDraft.hoverX) - 1;
              gx <= Math.ceil(curDraft.hoverX + effW) + 1;
              gx++
            ) {
              for (
                let gz = Math.floor(curDraft.hoverY) - 1;
                gz <= Math.ceil(curDraft.hoverY + effD) + 1;
                gz++
              ) {
                const pt = projectToScreen(gx, dotY, gz);
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
          drawFloorCornerBrackets(curDraft.hoverX, curDraft.hoverY, effW, effD, accent, tint, 2.6);
        }
        ctx.restore();
      }

      // 1. Locked Wing Badges (compact fixed-pixel pill so zooming out never makes it look oversized!)
      for (const room of curRooms) {
        if (room.unlocked) continue;
        const cx = (room.minX + room.maxX + 1) / 2;
        const cz = (room.minY + room.maxY + 1) / 2;
        const sp = projectToScreen(cx, 1.9 + CLINIC_FLOOR_ELEV, cz);
        const bw = 78;
        const bh = 30;
        const bx = sp.x - bw / 2;
        const by = sp.y - bh / 2;

        ctx.save();
        // Zero-cost crisp offset drop shadow (replaces expensive per-frame CPU shadowBlur on mobile)
        ctx.fillStyle = 'rgba(4, 18, 42, 0.36)';
        ctx.beginPath();
        ctx.roundRect(bx + 1, by + 2.5, bw, bh, 8);
        ctx.fill();

        const bgGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
        bgGrad.addColorStop(0, 'rgba(13, 39, 77, 0.94)');
        bgGrad.addColorStop(1, 'rgba(8, 22, 48, 0.94)');
        ctx.fillStyle = bgGrad;
        ctx.strokeStyle = '#f5c04f';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 8);
        ctx.fill();
        ctx.stroke();

        // Compact gold coin emblem (left side)
        const coinX = sp.x - 24;
        const coinY = sp.y - 5.5;
        ctx.fillStyle = '#f5b82e';
        ctx.beginPath();
        ctx.arc(coinX, coinY, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff6cf';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = '#7c4a03';
        ctx.font = '800 5.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', coinX, coinY + 0.4);

        // Cost number
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${room.unlockCost}`, sp.x + 1, sp.y - 5.2);

        // Compact padlock glyph (right side)
        const lx = sp.x + 24;
        const ly = sp.y - 6;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(lx, ly - 1.8, 2.2, Math.PI, 0, false);
        ctx.stroke();
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.roundRect(lx - 3.1, ly - 1.1, 6.2, 5.1, 1.2);
        ctx.fill();

        // Compact action label
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 8.5px "Cairo", sans-serif';
        ctx.fillText(lang === 'ar' ? 'اضغط للفتح' : 'Tap to Open', sp.x, sp.y + 7.5);
        ctx.restore();
      }

      // 3. Minimal Edit-Mode Highlights (hovered item stands out crisply; wall items highlight on wall face)
      if (isEdit && !curDraft) {
        ctx.save();
        const hoveredId = hoveredEditItemIdRef.current;
        for (const item of curItems) {
          const cat = latestRef.current.catalogMap.get(item.catalogId);
          if (!cat) continue;
          const isHovered = hoveredId === item.instanceId;
          if (cat.isWallDecor) {
            drawWallBracket(
              item.gridX,
              item.gridY,
              item.rotation,
              isHovered ? 'rgba(56, 189, 248, 0.92)' : 'rgba(148, 163, 184, 0.42)',
              isHovered ? 'rgba(56, 189, 248, 0.10)' : null,
              isHovered ? 2.1 : 1.1
            );
          } else {
            const effW = item.rotation % 2 === 0 ? cat.width : cat.depth;
            const effD = item.rotation % 2 === 0 ? cat.depth : cat.width;
            drawFloorCornerBrackets(
              item.gridX,
              item.gridY,
              effW,
              effD,
              isHovered ? 'rgba(56, 189, 248, 0.92)' : 'rgba(148, 163, 184, 0.36)',
              isHovered ? 'rgba(56, 189, 248, 0.09)' : null,
              isHovered ? 2.4 : 1.2
            );
          }
        }
        ctx.restore();
      }

      // 3b. Selected Outer Tree Highlight Ring (for removal confirmation)
      if (selTreeId) {
        const tree = WORLD_TREES.find((t) => t.id === selTreeId);
        if (tree) {
          ctx.save();
          const segs = 24;
          const r =
            tree.species === 'cypress'
              ? 0.92 * tree.scale
              : tree.species === 'acacia'
                ? 1.55 * tree.scale
                : 1.28 * tree.scale;
          ctx.strokeStyle = '#f59e0b';
          ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          for (let i = 0; i <= segs; i++) {
            const ang = (i / segs) * Math.PI * 2;
            const pt = projectToScreen(tree.x + Math.cos(ang) * r, 0.12, tree.z + Math.sin(ang) * r);
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3c. Treatment Hall Assignment Indicators (free stations highlight when choosing + subtle badge over waiting patients)
      if (!isEdit && !curDraft) {
        const pulse = 0.55 + 0.45 * Math.sin(Date.now() * 0.006);
        if (selTreatWaitId || pendStationId) {
          ctx.save();
          for (let i = 0; i < curItems.length; i++) {
            const it = curItems[i];
            if (pendStationId && it.instanceId !== pendStationId) continue;
            const cat = curCatMap.get(it.catalogId);
            if (!cat?.isTreatmentStation) continue;
            if (
              cat.sprite !== 'treatment_bed' &&
              cat.sprite !== 'traction_table' &&
              cat.sprite !== 'magnetotherapy' &&
              cat.sprite !== 'tilt_table' &&
              cat.sprite !== 'exercise_mat' &&
              cat.sprite !== 'exercise_bike' &&
              cat.sprite !== 'treadmill' &&
              cat.sprite !== 'parallel_bars' &&
              cat.sprite !== 'balance_trainer' &&
              cat.sprite !== 'wall_bars' &&
              cat.sprite !== 'multi_gym_pulley'
            ) {
              continue;
            }
            const rm = curRooms.find((r) => r.id === it.roomId);
            if (rm && !rm.unlocked) continue;
            const occupied = curPatients.some(
              (pt) => pt.state !== 'treated_leaving' && pt.assignedStationId === it.instanceId
            );
            if (occupied) continue;

            const effW = it.rotation % 2 === 0 ? cat.width : cat.depth;
            const effD = it.rotation % 2 === 0 ? cat.depth : cat.width;
            const strokeCol = pendStationId
              ? `rgba(16, 185, 129, ${(0.72 + pulse * 0.28).toFixed(2)})`
              : `rgba(14, 165, 233, ${(0.62 + pulse * 0.32).toFixed(2)})`;
            const fillCol = pendStationId
              ? 'rgba(16, 185, 129, 0.14)'
              : 'rgba(14, 165, 233, 0.09)';
            drawFloorCornerBrackets(it.gridX, it.gridY, effW, effD, strokeCol, fillCol, 2.7);
          }
          ctx.restore();
        }

        if (hasTreatWaitPts) {
          for (let i = 0; i < curPatients.length; i++) {
            const pt = curPatients[i];
            if (pt.state !== 'waiting_in_treatment') continue;
            const pEntry = patientRigs.get(pt.id);
            const wx = pEntry ? pEntry.visX : pt.gridX + 0.5;
            const wz = pEntry ? pEntry.visZ : pt.gridY + 0.5;
            const wy = (pEntry ? pEntry.groundY : CLINIC_FLOOR_ELEV) + (pt.isSeatedWait ? 1.56 : 1.92);
            const sp = projectToScreen(wx, wy, wz);
            const isSel = selTreatWaitId === pt.id;
            ctx.save();
            ctx.fillStyle = isSel ? 'rgba(16, 185, 129, 0.94)' : 'rgba(14, 165, 233, 0.90)';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            const bw = isSel ? 88 : 74;
            ctx.beginPath();
            ctx.roundRect(sp.x - bw / 2, sp.y - 11, bw, 20, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = '800 9.5px "Cairo", "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              isSel
                ? lang === 'ar'
                  ? 'اختر الجهاز الآن'
                  : 'Tap Station'
                : lang === 'ar'
                  ? 'بانتظار التوجيه'
                  : 'Needs Station',
              sp.x,
              sp.y - 0.5
            );
            ctx.restore();
          }
        }
      }

      // 4. Floating Coins/Stars Feedbacks
      const now = Date.now();
      for (const fb of fbs) {
        const age = (now - fb.createdAt) / 1600;
        if (age < 0 || age > 1) continue;
        const fbSurf = getSurfaceElevation(fb.gridX + 0.5, fb.gridY + 0.5);
        const sp = projectToScreen(
          fb.gridX + 0.5,
          fbSurf.actorY + 1.86 + age * 0.95,
          fb.gridY + 0.5
        );
        ctx.save();
        ctx.globalAlpha = 1 - age;
        ctx.font = '900 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(fb.text, sp.x + 1, sp.y + 1);
        ctx.fillStyle = fb.color;
        ctx.fillText(fb.text, sp.x, sp.y);
        ctx.restore();
      }
    };

    const pushDoorActor = (x: number, z: number, vx: number, vz: number, isMoving: boolean) => {
      const idx = doorActorsScratch.length;
      if (idx >= doorActorsPool.length) {
        doorActorsPool.push({ x, z, vx, vz, isMoving });
      } else {
        const slot = doorActorsPool[idx];
        slot.x = x;
        slot.z = z;
        slot.vx = vx;
        slot.vz = vz;
        slot.isMoving = isMoving;
      }
      doorActorsScratch.push(doorActorsPool[idx]);
    };

    let lastShowItemMicro = true;
    let wasPureFpp = false;
    let wasDocHidden = false;
    let forceFppLightingSync = false;
    let lastBackdropNight: boolean | null = null;
    let lastIsolatedStationId: string | null = null;
    let postInitFrames = 0;
    let sceneReadyEmitted = false;

    const refreshSceneGpuResources = (fullRestore: boolean, rebuildEnv: boolean) => {
      if (disposed || isContextLost || gl.isContextLost()) return;
      renderer.state.reset();
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      onResize();

      if (fullRestore || rebuildEnv) {
        rebuildEnvironmentMap();
      }

      if (fullRestore) {
        renderer.renderLists.dispose();
        const refreshedTex = new Set<THREE.Texture>();
        const markTexture = (tex: unknown) => {
          if (tex instanceof THREE.Texture && tex !== envTarget?.texture && !refreshedTex.has(tex)) {
            refreshedTex.add(tex);
            tex.needsUpdate = true;
          }
        };
        for (const val of Object.values(textures)) {
          markTexture(val);
        }
        const texSlots = [
          'map',
          'normalMap',
          'roughnessMap',
          'metalnessMap',
          'bumpMap',
          'aoMap',
          'alphaMap',
          'emissiveMap',
          'clearcoatMap',
          'clearcoatNormalMap',
          'clearcoatRoughnessMap',
          'sheenColorMap',
          'sheenRoughnessMap',
          'specularIntensityMap',
          'specularColorMap',
          'lightMap',
        ] as const;
        scene.traverse((obj) => {
          const matField = (obj as THREE.Mesh).material;
          if (!matField) return;
          const mats = Array.isArray(matField) ? matField : [matField];
          for (let i = 0; i < mats.length; i++) {
            const mat = mats[i] as THREE.Material & Record<string, unknown>;
            if (!mat) continue;
            for (let s = 0; s < texSlots.length; s++) {
              markTexture(mat[texSlots[s]]);
            }
            mat.needsUpdate = true;
          }
        });
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }

      lastMs = performance.now();
      lastShadowUpdateMs = -1000;
      shadowsDirty = true;
      atmoDirty = true;
      lastNightBlend = -1;
      lastBackdropNight = null;
      forceFppLightingSync = true;
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.needsUpdate = true;
        sunLight.shadow.needsUpdate = true;
      }
      if (!latestRef.current.firstPersonPatientId) {
        updateAtmosphereAndLights(lastMs * 0.001, 0.05);
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
    };
    const handleContextRestored = () => {
      isContextLost = false;
      refreshSceneGpuResources(true, true);
    };
    const handlePageHide = () => {
      wasDocHidden = true;
    };
    const handlePageResume = () => {
      if (disposed) return;
      if (document.hidden) {
        wasDocHidden = true;
        return;
      }
      isContextLost = gl.isContextLost();
      if (isContextLost) return;
      const shouldRebuildEnv = wasDocHidden;
      wasDocHidden = false;
      refreshSceneGpuResources(false, shouldRebuildEnv);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);
    document.addEventListener('visibilitychange', handlePageResume);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageResume);
    window.addEventListener('focus', handlePageResume);

    let perfAvgDt = 0.016;
    let perfWindowStartMs = 0;
    let hiddenTimerId: ReturnType<typeof setTimeout> | null = null;
    let overviewWindFlip = false;

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        wasDocHidden = true;
        if (isSoftwareGl) {
          hiddenTimerId = setTimeout(tick, 250);
        } else {
          rafId = requestAnimationFrame(tick);
        }
        return;
      }
      if (isContextLost || gl.isContextLost()) {
        isContextLost = true;
        if (isSoftwareGl) {
          hiddenTimerId = setTimeout(tick, 250);
        } else {
          rafId = requestAnimationFrame(tick);
        }
        return;
      }
      const nowMs = performance.now();
      if (wasDocHidden) {
        wasDocHidden = false;
        refreshSceneGpuResources(false, true);
      }
      const rawDt = (nowMs - lastMs) / 1000;
      const dt = Math.min(0.08, Math.max(0.001, rawDt));
      lastMs = nowMs;

      // Calm hysteresis-guarded adaptive DPR (never thrashes; respects user's 'high' quality preference)
      if (!isSoftwareGl && rawDt > 0.004 && rawDt < 0.15) {
        perfAvgDt = perfAvgDt * 0.92 + rawDt * 0.08;
        if (perfWindowStartMs === 0) perfWindowStartMs = nowMs;
        if (nowMs - perfWindowStartMs >= 2000) {
          perfWindowStartMs = nowMs;
          const qNow = latestRef.current.graphicsQuality || 'balanced';
          if (qNow !== 'high') {
            let nextScale = adaptiveDprScale;
            if (perfAvgDt > 0.038 && adaptiveDprScale > 0.72) {
              nextScale = Math.max(0.72, adaptiveDprScale - 0.10);
            } else if (perfAvgDt < 0.018 && adaptiveDprScale < 1.0) {
              nextScale = Math.min(1.0, adaptiveDprScale + 0.08);
            }
            if (Math.abs(nextScale - adaptiveDprScale) >= 0.01) {
              adaptiveDprScale = nextScale;
              const nextDpr = getTargetDpr(containerW, containerH);
              renderer.setPixelRatio(nextDpr);
              renderer.setSize(containerW, containerH);
            }
          } else if (adaptiveDprScale !== 1.0) {
            adaptiveDprScale = 1.0;
            renderer.setPixelRatio(getTargetDpr(containerW, containerH));
            renderer.setSize(containerW, containerH);
          }
        }
      }

      const cs = camStateRef.current;
      const fpp = fppCamRef.current;
      const curFppId = latestRef.current.firstPersonPatientId ?? null;
      const isPureFpp = Boolean(curFppId);
      const tSec = nowMs * 0.001;

      if (curFppId && curFppId !== fpp.activeId) {
        fpp.activeId = curFppId;
        const pRig = patientRigs.get(curFppId);
        const pObj = latestRef.current.patients.find((pt) => pt.id === curFppId);
        let px = pRig ? pRig.visX : pObj ? pObj.gridX + 0.5 : 4.5;
        let pz = pRig ? pRig.visZ : pObj ? pObj.gridY + 0.5 : 16.5;
        let facing = pRig ? pRig.facingRad : 0;

        // Guarantee canonical bedside seated alignment & stowed device state when entering FPP on ANY bed/device
        if (pObj?.assignedStationId) {
          const stItem = latestRef.current.placedItems.find(
            (it) => it.instanceId === pObj.assignedStationId
          );
          const stCat = stItem
            ? latestRef.current.catalogMap.get(stItem.catalogId)
            : undefined;
          const stSpr = stCat?.sprite;
          if (
            stItem &&
            stCat &&
            (stSpr === 'treatment_bed' ||
              stSpr === 'traction_table' ||
              stSpr === 'magnetotherapy' ||
              stSpr === 'tilt_table' ||
              stSpr === 'exercise_mat')
          ) {
            if (
              pRig &&
              pRig.lastBedStationId === stItem.instanceId &&
              pRig.lastBedEdgeX !== undefined &&
              pRig.lastBedEdgeZ !== undefined &&
              pRig.lastBedEdgeFacing !== undefined
            ) {
              px = pRig.lastBedEdgeX;
              pz = pRig.lastBedEdgeZ;
              facing = pRig.lastBedEdgeFacing;
            } else {
              const { obstacles: boxes } = getWalkerObstacles(
                latestRef.current.rooms,
                latestRef.current.placedItems,
                latestRef.current.removedTreeIds
              );
              const bp = getTreatmentBedPose(
                stItem,
                stSpr,
                stCat.width,
                stCat.depth,
                boxes,
                px,
                pz
              );
              px = bp.edgeX;
              pz = bp.edgeZ;
              facing = bp.edgeFacing;
              if (pRig) {
                pRig.bedStationId = stItem.instanceId;
                pRig.bedEdgeSign = bp.edgeSign;
                pRig.lastBedStationId = stItem.instanceId;
                pRig.lastBedEdgeX = px;
                pRig.lastBedEdgeZ = pz;
                pRig.lastBedEdgeFacing = facing;
              }
            }
            if (pRig) {
              const restoredPosture = pObj.sessionPosture ?? latestRef.current.fppPosture ?? 'sitting';
              const wantsRestoreLie =
                restoredPosture === 'supine' ||
                restoredPosture === 'prone' ||
                restoredPosture === 'right_side' ||
                restoredPosture === 'left_side' ||
                (restoredPosture === 'standing' && stSpr === 'tilt_table');
              if (wantsRestoreLie) {
                const { obstacles: boxes } = getWalkerObstacles(
                  latestRef.current.rooms,
                  latestRef.current.placedItems,
                  latestRef.current.removedTreeIds
                );
                const bpCenter = getTreatmentBedPose(
                  stItem,
                  stSpr,
                  stCat.width,
                  stCat.depth,
                  boxes,
                  px,
                  pz
                );
                pRig.visX = bpCenter.bedCenterX;
                pRig.visZ = bpCenter.bedCenterZ;
                pRig.facingRad = bpCenter.stationFacing;
                pRig.bedPhase = 'lying';
                pRig.bedTimer = 0;
                pRig.sitBlend = 1;
                pRig.walkBlend = 0;
                pRig.lieBlend = 1;
                pRig.bodyRoll =
                  restoredPosture === 'prone'
                    ? Math.PI
                    : restoredPosture === 'right_side'
                      ? -Math.PI / 2
                      : restoredPosture === 'left_side'
                        ? Math.PI / 2
                        : 0;
                pRig.proneBlend = restoredPosture === 'prone' ? 1 : 0;
                pRig.rightSideBlend = restoredPosture === 'right_side' ? 1 : 0;
                pRig.leftSideBlend = restoredPosture === 'left_side' ? 1 : 0;
              } else if (restoredPosture === 'standing') {
                pRig.visX = px + Math.sin(facing) * 0.2;
                pRig.visZ = pz + Math.cos(facing) * 0.2;
                pRig.facingRad = facing;
                pRig.bedPhase = 'stand_beside';
                pRig.bedTimer = 0;
                pRig.sitBlend = 0;
                pRig.walkBlend = 0;
                pRig.lieBlend = 0;
                pRig.bodyRoll = 0;
                pRig.proneBlend = 0;
                pRig.rightSideBlend = 0;
                pRig.leftSideBlend = 0;
              } else {
                pRig.visX = px;
                pRig.visZ = pz;
                pRig.facingRad = facing;
                pRig.bedPhase = 'sit_edge';
                pRig.bedTimer = 0;
                pRig.sitBlend = 1;
                pRig.walkBlend = 0;
                pRig.lieBlend = 0;
                pRig.bodyRoll = 0;
                pRig.proneBlend = 0;
                pRig.rightSideBlend = 0;
                pRig.leftSideBlend = 0;
              }
            }
            const stEntry = itemMeshes.get(stItem.instanceId);
            const magRig = stEntry?.mesh.userData.magnetoRig as MagnetoRigMeta | undefined;
            if (magRig) {
              magRig.currentX = 0.38;
              magRig.currentVelX = 0;
              magRig.scanPhase = 0;
              magRig.solenoidRing.position.x = 0.38;
              magRig.coilMat.emissiveIntensity = 0.36;
              magRig.fluxMat.opacity = 0;
              magRig.ledMat.color.setHex(0x38bdf8);
              magRig.ledMat.emissive.setHex(0x38bdf8);
              magRig.ledMat.emissiveIntensity = 0.48;
            }
            const ttRig = stEntry?.mesh.userData.tiltTableRig as TiltTableRigMeta | undefined;
            if (ttRig) {
              const prevSavedTilt = stationTiltMap.get(stItem.instanceId);
              const tiltStand = pObj.sessionPosture === 'standing';
              const initDeg = tiltStand
                ? prevSavedTilt?.deviceParams.tiltDeg ?? 75
                : prevSavedTilt?.isRunning && pObj.sessionPosture === 'supine'
                  ? prevSavedTilt.deviceParams.tiltDeg ?? 45
                  : 0;
              const initRad = THREE.MathUtils.degToRad(initDeg);
              const cPhi = Math.cos(initRad);
              const sPhi = Math.sin(initRad);
              const tcY = 0.45 + 0.62 * sPhi;
              ttRig.currentDeg = initDeg;
              ttRig.currentTiltAlpha = THREE.MathUtils.clamp(initDeg / 55, 0, 1);
              ttRig.tiltGroup.position.y = tcY;
              ttRig.tiltGroup.rotation.z = -initRad;
              ttRig.strapsGroup.visible = initDeg > 4;
              const rtx = 0.16 * cPhi - 0.02 * sPhi;
              const rty = tcY - 0.16 * sPhi - 0.02 * cPhi;
              const rdx = rtx + 0.04;
              const rdy = rty - 0.24;
              const rLen = Math.max(0.18, Math.hypot(rdx, rdy));
              ttRig.ramMesh.position.set((-0.04 + rtx) * 0.5, (0.24 + rty) * 0.5, 0);
              ttRig.ramMesh.rotation.z = Math.atan2(-rdx, rdy);
              ttRig.ramMesh.scale.y = rLen / 0.44;
              const initLedHex = initDeg > 5 ? 0x10b981 : 0x38bdf8;
              ttRig.ledMat.color.setHex(initLedHex);
              ttRig.ledMat.emissive.setHex(initLedHex);
              ttRig.ledMat.emissiveIntensity = initDeg > 5 ? 0.92 : 0.48;
            }
          }
        }

        const surfPt = getSurfaceElevation(px, pz);

        const curStationItem = pObj?.assignedStationId
          ? latestRef.current.placedItems.find((it) => it.instanceId === pObj.assignedStationId)
          : undefined;
        const curStationCat = curStationItem
          ? latestRef.current.catalogMap.get(curStationItem.catalogId)
          : undefined;

        if (curStationItem && curStationCat?.sprite === 'exercise_bike' && pRig) {
          pRig.sitBlend = 1;
          pRig.walkBlend = 0;
          pRig.lieBlend = 0;
        }

        // Universal enclosed FPP bay: responsive anchor distance frames patient & full specialized bed/device cleanly
        const isWallFacingGym =
          curStationCat?.sprite === 'wall_bars' || curStationCat?.sprite === 'multi_gym_pulley';
        const backdropFacing = isWallFacingGym ? facing + Math.PI : facing;
        const anchorDist = camera.aspect < 0.85 ? 1.64 : 1.46;
        const anchorAngle = isWallFacingGym ? backdropFacing + 0.34 : facing;
        const anchorX = px + Math.sin(anchorAngle) * anchorDist;
        const anchorZ = pz + Math.cos(anchorAngle) * anchorDist;

        if (curStationItem && curStationCat?.sprite === 'magnetotherapy') {
          const prevSaved = stationMagMap.get(curStationItem.instanceId);
          const startRunning = prevSaved ? prevSaved.isRunning : pObj?.state === 'in_treatment';
          const startParams = prevSaved
            ? { ...prevSaved.deviceParams }
            : getDefaultDeviceParams('magnetotherapy');
          fppStationMagState.stationId = curStationItem.instanceId;
          fppStationMagState.catalogId = curStationCat.id;
          fppStationMagState.nameEn = curStationCat.nameEn;
          fppStationMagState.nameAr = curStationCat.nameAr;
          fppStationMagState.isRunning = startRunning;
          fppStationMagState.wasLyingWhileRunning = false;
          fppStationMagState.deviceParams = startParams;
          stationMagMap.set(curStationItem.instanceId, {
            isRunning: startRunning,
            deviceParams: { ...startParams },
          });
        } else {
          fppStationMagState.stationId = null;
          fppStationMagState.isRunning = false;
          fppStationMagState.wasLyingWhileRunning = false;
        }

        if (curStationItem && curStationCat?.sprite === 'tilt_table') {
          const prevSaved = stationTiltMap.get(curStationItem.instanceId);
          const startRunning = prevSaved
            ? prevSaved.isRunning
            : pObj?.state === 'in_treatment' || pObj?.sessionPosture === 'standing';
          const startParams = prevSaved
            ? { ...prevSaved.deviceParams }
            : getDefaultDeviceParams('tilt_table');
          if (!prevSaved && pObj?.sessionPosture === 'standing') {
            startParams.tiltDeg = 75;
          }
          const stRig = itemMeshes.get(curStationItem.instanceId)?.mesh.userData
            .tiltTableRig as TiltTableRigMeta | undefined;
          startParams.currentTiltDeg = Math.round(stRig?.currentDeg ?? 0);
          fppStationTiltState.stationId = curStationItem.instanceId;
          fppStationTiltState.catalogId = curStationCat.id;
          fppStationTiltState.nameEn = curStationCat.nameEn;
          fppStationTiltState.nameAr = curStationCat.nameAr;
          fppStationTiltState.isRunning = startRunning;
          fppStationTiltState.wasLyingWhileRunning = false;
          fppStationTiltState.isMotorMoving = false;
          fppStationTiltState.lastUiDeg = startParams.currentTiltDeg;
          fppStationTiltState.deviceParams = startParams;
          stationTiltMap.set(curStationItem.instanceId, {
            isRunning: startRunning,
            deviceParams: { ...startParams },
          });
        } else {
          fppStationTiltState.stationId = null;
          fppStationTiltState.isRunning = false;
          fppStationTiltState.wasLyingWhileRunning = false;
          fppStationTiltState.isMotorMoving = false;
          fppStationTiltState.lastUiDeg = -1;
        }

        if (curStationItem && curStationCat && GYM_STATION_SPRITES.has(curStationCat.sprite)) {
          const prevSaved = stationGymMap.get(curStationItem.instanceId);
          const startRunning = prevSaved
            ? prevSaved.isRunning
            : pObj?.state === 'in_treatment';
          const startParams = prevSaved
            ? { ...prevSaved.deviceParams }
            : getDefaultDeviceParams(curStationCat.sprite);
          fppStationGymState.stationId = curStationItem.instanceId;
          fppStationGymState.catalogId = curStationCat.id;
          fppStationGymState.sprite = curStationCat.sprite;
          fppStationGymState.nameEn = curStationCat.nameEn;
          fppStationGymState.nameAr = curStationCat.nameAr;
          fppStationGymState.isRunning = startRunning;
          fppStationGymState.wasActiveWhileRunning = false;
          fppStationGymState.deviceParams = startParams;
          stationGymMap.set(curStationItem.instanceId, {
            isRunning: startRunning,
            deviceParams: { ...startParams },
          });
        } else {
          fppStationGymState.stationId = null;
          fppStationGymState.isRunning = false;
          fppStationGymState.wasActiveWhileRunning = false;
        }

        fpp.patientX = px;
        fpp.patientZ = pz;
        fpp.patientFacing = backdropFacing;
        fpp.patientEdgeSign = (pRig?.bedEdgeSign ?? 1) as 1 | -1;
        fpp.patientStationSprite = curStationCat?.sprite ?? 'treatment_bed';
        fpp.anchorX = anchorX;
        fpp.anchorZ = anchorZ;
        fpp.roomMinX = -999;
        fpp.roomMaxX = 999;
        fpp.roomMinZ = -999;
        fpp.roomMaxZ = 999;
        fpp.baseY = surfPt.floorY + 1.32;
        fpp.posX = anchorX;
        fpp.posZ = anchorZ;
        fpp.posY = fpp.baseY;
        fpp.baseYaw = Math.atan2(-(px - anchorX), -(pz - anchorZ));
        fpp.yawOffset = 0;
        fpp.targetYawOffset = 0;
        fpp.yaw = fpp.baseYaw;
        fpp.pitch = -0.14;
        fpp.targetPitch = -0.14;
        fpp.walkBob = 0;
        fpp.velFwd = 0;
        fpp.velRight = 0;
        fpp.moveSpeedNorm = 0;
        fpp.prevYaw = fpp.baseYaw;
        fpp.prevPitch = -0.14;
        fpp.yawVel = 0;
        fpp.pitchVel = 0;
        fpp.consoleTapPulse = 0;
        fpp.handshakeTimer = 0;
        fpp.handshakeBlend = 0;
        fpp.handshakeOsc = 0;
        fpp.handshakeSmile = 0;
        fpp.probeLeanBlend = 0;
        fpp.probeLeanX = 0;
        fpp.probeLeanY = 0.9;
        fpp.probeLeanZ = 0;
        fppProbeActionRef.current.active = false;
        fppProbeActionRef.current.setupTimer = 0;
        fpp.blend = 1;
        fpp.entryBlend = 0;
        fpp.focusBlend = 0;
        fpp.focusKey = '';
        fpp.focusOrbitYaw = 0;
        fpp.focusTargetOrbitYaw = 0;
        fpp.focusOrbitPitch = 0;
        fpp.focusTargetOrbitPitch = 0;
        fpp.focusPosX = anchorX;
        fpp.focusPosY = fpp.baseY;
        fpp.focusPosZ = anchorZ;
        fpp.focusTargetX = px;
        fpp.focusTargetY = surfPt.floorY + 0.65;
        fpp.focusTargetZ = pz;

        fppBackdrop.group.position.set(px, surfPt.floorY, pz);
        fppBackdrop.group.rotation.set(0, backdropFacing, 0);

        lastFppEquipSig = '';
        lastFppNearKey = '';
        lastFppHeldKey = '';
        lastFppHandshakeReady = false;
        pushHoverBodyZone(null);
        latestRef.current.onFppHandshakeReadyChange?.(false);
        fppBoneCachePid = null;
        fppBoneCacheMap.clear();
        fppObjToBoneKey.clear();
        fppStimState.patientId = curFppId;
        fppStimState.level = 0;
        fppStimState.pulse = 0;
        fppStimState.spike = 0;
        fppStimState.prevLevel = 0;
        fppStimState.lastVoiceLevel = 0;
        fppStimState.lastSustainedVoiceAt = 0;
        soundFx.stopAllDevices();
        for (const eq of fppEquipBayMap.values()) {
          fppEquipLayer.remove(eq.handle.group);
          eq.handle.dispose();
        }
        fppEquipBayMap.clear();
        fppDropRingGroup.visible = false;
        syncFppEquipmentBay(
          latestRef.current.placedItems,
          latestRef.current.patients,
          latestRef.current.rooms,
          curFppId,
          true
        );

        cs.targetX = px;
        cs.targetZ = pz;
        cs.panVelX = 0;
        cs.panVelZ = 0;
      } else if (!curFppId && fpp.activeId) {
        if (fppStationMagState.stationId) {
          stationMagMap.set(fppStationMagState.stationId, {
            isRunning: fppStationMagState.isRunning,
            deviceParams: { ...fppStationMagState.deviceParams },
          });
        }
        fppStationMagState.stationId = null;
        fppStationMagState.isRunning = false;
        fppStationMagState.wasLyingWhileRunning = false;
        if (fppStationTiltState.stationId) {
          stationTiltMap.set(fppStationTiltState.stationId, {
            isRunning: fppStationTiltState.isRunning,
            deviceParams: { ...fppStationTiltState.deviceParams },
          });
        }
        fppStationTiltState.stationId = null;
        fppStationTiltState.isRunning = false;
        fppStationTiltState.wasLyingWhileRunning = false;
        fppStationTiltState.isMotorMoving = false;
        fppStationTiltState.lastUiDeg = -1;
        if (fppStationGymState.stationId) {
          stationGymMap.set(fppStationGymState.stationId, {
            isRunning: fppStationGymState.isRunning,
            deviceParams: { ...fppStationGymState.deviceParams },
          });
        }
        fppStationGymState.stationId = null;
        fppStationGymState.isRunning = false;
        fppStationGymState.wasActiveWhileRunning = false;
        fpp.activeId = null;
        fpp.blend = 0;
        fppDropRingGroup.visible = false;
        lastFppEquipSig = '';
        fppBoneCachePid = null;
        fppBoneCacheMap.clear();
        fppObjToBoneKey.clear();
        fppStimState.patientId = null;
        fppStimState.level = 0;
        fppStimState.pulse = 0;
        fppStimState.spike = 0;
        fppStimState.prevLevel = 0;
        fppStimState.lastVoiceLevel = 0;
        fppProbeAttentionActive = false;
        soundFx.stopAllDevices();
        for (const eq of fppEquipBayMap.values()) {
          fppEquipLayer.remove(eq.handle.group);
          eq.handle.dispose();
        }
        fppEquipBayMap.clear();
      } else {
        fpp.blend = isPureFpp ? 1 : 0;
      }

      if (isPureFpp) {
        deployedClinicEquipLayer.visible = false;
        syncFppEquipmentBay(
          latestRef.current.placedItems,
          latestRef.current.patients,
          latestRef.current.rooms,
          curFppId,
          false
        );

        // Silky FPP look + gentle entry step-in ease inside the expanded examination bay
        fpp.entryBlend = THREE.MathUtils.damp(fpp.entryBlend, 1, 6.2, dt);
        fpp.yawOffset = THREE.MathUtils.damp(fpp.yawOffset, fpp.targetYawOffset, 18, dt);
        fpp.pitch = THREE.MathUtils.damp(fpp.pitch, fpp.targetPitch, 18, dt);
        fpp.yaw = fpp.baseYaw + fpp.yawOffset;

        const invDt = 1 / Math.max(0.005, dt);
        const rawYawVel = THREE.MathUtils.clamp((fpp.yaw - fpp.prevYaw) * invDt, -5, 5);
        const rawPitchVel = THREE.MathUtils.clamp((fpp.pitch - fpp.prevPitch) * invDt, -4, 4);
        fpp.yawVel = THREE.MathUtils.damp(fpp.yawVel, rawYawVel, 14, dt);
        fpp.pitchVel = THREE.MathUtils.damp(fpp.pitchVel, rawPitchVel, 14, dt);
        fpp.prevYaw = fpp.yaw;
        fpp.prevPitch = fpp.pitch;
        fpp.consoleTapPulse = Math.max(0, fpp.consoleTapPulse - dt * 2.8);

        // Advance warm clinician-patient handshake timeline (2.25s: smooth reach -> 2.5 pumps -> gentle release)
        const fppPostureNow: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
        if (
          fpp.handshakeTimer > 0 &&
          (fppPostureNow !== 'sitting' && fppPostureNow !== 'standing')
        ) {
          fpp.handshakeTimer = 0;
        }
        if (fpp.handshakeTimer > 0) {
          fpp.handshakeTimer += dt;
          const u = fpp.handshakeTimer / 2.25;
          if (u >= 1) {
            fpp.handshakeTimer = 0;
            fpp.handshakeBlend = 0;
            fpp.handshakeOsc = 0;
          } else {
            const sReach = THREE.MathUtils.clamp(u / 0.22, 0, 1);
            const reach = sReach * sReach * (3 - 2 * sReach);
            const sRet = THREE.MathUtils.clamp((u - 0.78) / 0.22, 0, 1);
            const retreat = 1 - sRet * sRet * (3 - 2 * sRet);
            fpp.handshakeBlend = reach * retreat;

            const sShOn = THREE.MathUtils.clamp((u - 0.20) / 0.08, 0, 1);
            const sShOff = THREE.MathUtils.clamp((u - 0.72) / 0.08, 0, 1);
            const shEnv =
              sShOn * sShOn * (3 - 2 * sShOn) * (1 - sShOff * sShOff * (3 - 2 * sShOff));
            fpp.handshakeOsc = Math.sin(((u - 0.20) / 0.56) * Math.PI * 5.0) * shEnv;
          }
        } else {
          fpp.handshakeBlend = 0;
          fpp.handshakeOsc = 0;
        }
        const hsSmileTarget =
          fpp.handshakeTimer > 0
            ? THREE.MathUtils.clamp((fpp.handshakeTimer / 2.25) / 0.14, 0, 1)
            : 0;
        fpp.handshakeSmile = THREE.MathUtils.damp(
          fpp.handshakeSmile,
          hsSmileTarget,
          hsSmileTarget > fpp.handshakeSmile ? 10 : 2.2,
          dt
        );

        const joy = latestRef.current.fppMoveInputRef?.current ?? { x: 0, y: 0 };
        const keys = fppKeysRef.current;
        let inRight = THREE.MathUtils.clamp(joy.x + (keys.d ? 1 : 0) - (keys.a ? 1 : 0), -1, 1);
        let inFwd = THREE.MathUtils.clamp(joy.y + (keys.w ? 1 : 0) - (keys.s ? 1 : 0), -1, 1);
        const mag = Math.hypot(inRight, inFwd);
        if (mag > 1) {
          inRight /= mag;
          inFwd /= mag;
        }

        const pfX = Math.sin(fpp.patientFacing);
        const pfZ = Math.cos(fpp.patientFacing);
        const prX = Math.cos(fpp.patientFacing);
        const prZ = -Math.sin(fpp.patientFacing);

        const moveSpeed = keys.shift ? 2.65 : 1.85;
        const tgtFwdVel = mag > 0.03 ? inFwd * moveSpeed : 0;
        const tgtRightVel = mag > 0.03 ? inRight * moveSpeed : 0;
        fpp.velFwd = THREE.MathUtils.damp(fpp.velFwd, tgtFwdVel, mag > 0.03 ? 18 : 20, dt);
        fpp.velRight = THREE.MathUtils.damp(fpp.velRight, tgtRightVel, mag > 0.03 ? 18 : 20, dt);

        const curSpeed = Math.hypot(fpp.velFwd, fpp.velRight);
        fpp.moveSpeedNorm = THREE.MathUtils.clamp(curSpeed / moveSpeed, 0, 1);

        if (curSpeed > 0.015) {
          const fwdX = -Math.sin(fpp.yaw);
          const fwdZ = -Math.cos(fpp.yaw);
          const rightX = Math.cos(fpp.yaw);
          const rightZ = -Math.sin(fpp.yaw);
          const rawX = fpp.posX + (fwdX * fpp.velFwd + rightX * fpp.velRight) * dt;
          const rawZ = fpp.posZ + (fwdZ * fpp.velFwd + rightZ * fpp.velRight) * dt;

          // Keep clinician inside the expanded bay (roomW=6.8, backZ=-1.24, frontZ=3.60)
          const relX = rawX - fpp.patientX;
          const relZ = rawZ - fpp.patientZ;
          let fwdDist = THREE.MathUtils.clamp(relX * pfX + relZ * pfZ, -0.78, 3.12);
          let sideDist = THREE.MathUtils.clamp(relX * prX + relZ * prZ, -2.96, 2.96);

          // Central bed & standing-patient keep-out box while allowing walking along bed flanks & sides
          const bedMaxZ = latestRef.current.fppPosture === 'standing' ? 0.84 : 0.62;
          const bedMinZ = -0.72;
          const bedHalfW = 1.04;
          if (Math.abs(sideDist) < bedHalfW && fwdDist > bedMinZ && fwdDist < bedMaxZ) {
            const penLeft = Math.abs(sideDist + bedHalfW);
            const penRight = Math.abs(bedHalfW - sideDist);
            const penFront = Math.abs(bedMaxZ - fwdDist);
            const penBack = Math.abs(fwdDist - bedMinZ);
            const minPen = Math.min(penLeft, penRight, penFront, penBack);
            if (minPen === penFront) fwdDist = bedMaxZ;
            else if (minPen === penBack) fwdDist = bedMinZ;
            else if (minPen === penLeft) sideDist = -bedHalfW;
            else sideDist = bedHalfW;
          }

          // Smooth perimeter push-out around non-held bay equipment carts
          for (const eq of fppEquipBayMap.values()) {
            if (eq.mode === 'held') continue;
            if (eq.mode === 'placed_bed' && eq.sprite === 'cpm_device') continue;
            const eqHalfW = eq.handle.colliderHalfW + 0.16;
            const eqHalfD = eq.handle.colliderHalfD + 0.16;
            const dSide = sideDist - eq.curX;
            const dFwd = fwdDist - eq.curZ;
            if (Math.abs(dSide) < eqHalfW && Math.abs(dFwd) < eqHalfD) {
              const pSide = eqHalfW - Math.abs(dSide);
              const pFwd = eqHalfD - Math.abs(dFwd);
              if (pSide < pFwd) {
                sideDist = eq.curX + (dSide >= 0 ? eqHalfW : -eqHalfW);
              } else {
                fwdDist = eq.curZ + (dFwd >= 0 ? eqHalfD : -eqHalfD);
              }
            }
          }

          sideDist = THREE.MathUtils.clamp(sideDist, -2.96, 2.96);
          fwdDist = THREE.MathUtils.clamp(fwdDist, -0.78, 3.12);

          const candX = fpp.patientX + pfX * fwdDist + prX * sideDist;
          const candZ = fpp.patientZ + pfZ * fwdDist + prZ * sideDist;
          const moved = Math.hypot(candX - fpp.posX, candZ - fpp.posZ);
          fpp.posX = candX;
          fpp.posZ = candZ;
          if (moved > 0.0004) {
            fpp.walkBob += moved * 7.8;
          } else {
            fpp.velFwd *= 0.6;
            fpp.velRight *= 0.6;
          }
          const bobOffset = moved > 0.0004 ? Math.sin(fpp.walkBob) * 0.015 * fpp.moveSpeedNorm : 0;
          fpp.posY = THREE.MathUtils.damp(fpp.posY, fpp.baseY + bobOffset, 14, dt);
        } else {
          fpp.posY = THREE.MathUtils.damp(fpp.posY, fpp.baseY, 11, dt);
        }

        // Gently guide clinician step & gaze to ideal palm-to-palm range when handshake starts
        if (fpp.handshakeTimer > 0 && fpp.handshakeTimer < 0.78 && mag < 0.1) {
          const hsPosture: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
          const dHx = fpp.posX - fpp.patientX;
          const dHz = fpp.posZ - fpp.patientZ;
          const cSide = dHx * prX + dHz * prZ;
          const cFwd = dHx * pfX + dHz * pfZ;
          const goalSide = THREE.MathUtils.clamp(cSide, -0.22, 0.22);
          const goalFwd = hsPosture === 'standing' ? 0.86 : 0.66;
          const nextSide = THREE.MathUtils.damp(cSide, goalSide, 7.5, dt);
          const nextFwd = THREE.MathUtils.damp(cFwd, goalFwd, 7.5, dt);
          fpp.posX = fpp.patientX + pfX * nextFwd + prX * nextSide;
          fpp.posZ = fpp.patientZ + pfZ * nextFwd + prZ * nextSide;

          const pHeadZ = hsPosture === 'standing' ? 0.16 : -0.04;
          const desiredBayYaw = Math.atan2(-(0 - nextSide), -(pHeadZ - nextFwd));
          const goalYawOff = shortestAngleDelta(fpp.baseYaw, fpp.patientFacing + desiredBayYaw);
          fpp.targetYawOffset = THREE.MathUtils.damp(
            fpp.targetYawOffset,
            THREE.MathUtils.clamp(goalYawOff, -2.55, 2.55),
            8.5,
            dt
          );
          fpp.targetPitch = THREE.MathUtils.damp(
            fpp.targetPitch,
            hsPosture === 'standing' ? -0.06 : -0.12,
            8.5,
            dt
          );
        }

        // Dedicated Patient Focus Camera ONLY while adjusting a bedside-attached device
        const curActiveForCam = latestRef.current.fppActiveDevice;
        const focusActive = Boolean(curActiveForCam && curActiveForCam.placementMode === 'bed');
        const focusPosture: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
        const focusBedH = fpp.patientStationSprite === 'exercise_mat' ? 0.066 : 0.52;
        if (focusActive && curActiveForCam) {
          const nextFocusKey = curActiveForCam.instanceId || curActiveForCam.catalogId;
          if (nextFocusKey !== fpp.focusKey) {
            fpp.focusKey = nextFocusKey;
            fpp.focusTargetOrbitYaw = 0;
            fpp.focusTargetOrbitPitch = 0;
          }
          const focusEntry = curActiveForCam.instanceId
            ? fppEquipBayMap.get(curActiveForCam.instanceId) ?? resolveBayEntry(curActiveForCam.catalogId)
            : resolveBayEntry(curActiveForCam.catalogId);
          const isPortrait = camera.aspect < 0.85;
          const isMagStationCam = curActiveForCam.sprite === 'magnetotherapy';
          const isTiltStationCam = curActiveForCam.sprite === 'tilt_table';
          const isFixedBedCam = isMagStationCam || isTiltStationCam;
          const magFootSign = fpp.patientEdgeSign ?? 1;
          const pBayX = isFixedBedCam ? magFootSign * 0.16 : 0;
          const pBayY =
            isTiltStationCam
              ? focusBedH + 0.36
              : focusPosture === 'standing'
                ? 1.12
                : focusPosture === 'sitting'
                  ? focusBedH + 0.46
                  : focusBedH + 0.14;
          const pBayZ =
            focusPosture === 'standing' ? 0.18 : focusPosture === 'sitting' ? -0.02 : -0.24;

          const sideSign = isFixedBedCam
            ? magFootSign
            : focusEntry && focusEntry.curX > 0.12
              ? -1
              : 1;
          const frontSign = isFixedBedCam
            ? 1
            : focusEntry && focusEntry.curZ < -0.52
              ? -1
              : 1;
          const defaultAngle = (isTiltStationCam
            ? isPortrait
              ? 0.36
              : 0.30
            : isMagStationCam
              ? isPortrait
                ? 0.38
                : 0.32
              : isPortrait
                ? 0.24
                : 0.18) * sideSign;

          fpp.focusOrbitYaw = THREE.MathUtils.damp(fpp.focusOrbitYaw, fpp.focusTargetOrbitYaw, 10, dt);
          fpp.focusOrbitPitch = THREE.MathUtils.damp(fpp.focusOrbitPitch, fpp.focusTargetOrbitPitch, 10, dt);
          const theta = (frontSign > 0 ? 0 : Math.PI) + defaultAngle + fpp.focusOrbitYaw;

          // Smooth step/lean-in toward patient while placing probes/electrodes or holding an active wand
          const probeActNow = fppProbeActionRef.current;
          const activeAnchor0 =
            focusEntry && isContinuousHandheldDevice(focusEntry.sprite)
              ? focusEntry.probeAnchors[0]
              : undefined;
          const isHoldingPlacedWand = Boolean(activeAnchor0?.placed);
          const isPlacingProbeNow =
            probeActNow.active ||
            fppProbeDragRef.current.active ||
            (probeReticleHoverActive && Boolean(curActiveForCam.selectedProbeId));
          const leanGoal =
            probeActNow.active || fppProbeDragRef.current.active
              ? 1
              : probeReticleHoverActive && curActiveForCam.selectedProbeId
                ? 0.52
                : isHoldingPlacedWand
                  ? 0.82
                  : 0;
          fpp.probeLeanBlend = THREE.MathUtils.damp(fpp.probeLeanBlend, leanGoal, 7.5, dt);
          if (probeActNow.active) {
            fpp.probeLeanX = THREE.MathUtils.damp(fpp.probeLeanX, probeActNow.bayX, 11, dt);
            fpp.probeLeanY = THREE.MathUtils.damp(fpp.probeLeanY, probeActNow.bayY, 11, dt);
            fpp.probeLeanZ = THREE.MathUtils.damp(fpp.probeLeanZ, probeActNow.bayZ, 11, dt);
          } else if (probeReticleHoverActive) {
            fpp.probeLeanX = THREE.MathUtils.damp(fpp.probeLeanX, fppProbeReticleGroup.position.x, 11, dt);
            fpp.probeLeanY = THREE.MathUtils.damp(fpp.probeLeanY, fppProbeReticleGroup.position.y, 11, dt);
            fpp.probeLeanZ = THREE.MathUtils.damp(fpp.probeLeanZ, fppProbeReticleGroup.position.z, 11, dt);
          } else if (isHoldingPlacedWand && activeAnchor0) {
            fpp.probeLeanX = THREE.MathUtils.damp(fpp.probeLeanX, activeAnchor0.bayX, 7, dt);
            fpp.probeLeanY = THREE.MathUtils.damp(fpp.probeLeanY, activeAnchor0.bayY, 7, dt);
            fpp.probeLeanZ = THREE.MathUtils.damp(fpp.probeLeanZ, activeAnchor0.bayZ, 7, dt);
          } else if (!isPlacingProbeNow) {
            fpp.probeLeanX = THREE.MathUtils.damp(fpp.probeLeanX, pBayX, 6, dt);
            fpp.probeLeanY = THREE.MathUtils.damp(fpp.probeLeanY, pBayY, 6, dt);
            fpp.probeLeanZ = THREE.MathUtils.damp(fpp.probeLeanZ, pBayZ, 6, dt);
          }

          const baseHorizDist = isTiltStationCam
            ? isPortrait
              ? 1.72
              : 1.56
            : isMagStationCam
              ? isPortrait
                ? 1.66
                : 1.50
              : isPortrait
                ? 1.44
                : focusPosture === 'standing'
                  ? 1.32
                  : 1.22;
          const horizDist = THREE.MathUtils.lerp(
            baseHorizDist,
            isPortrait ? 0.88 : 0.72,
            fpp.probeLeanBlend
          );
          const baseCamY = isTiltStationCam
            ? focusBedH + 0.96
            : isMagStationCam
              ? focusPosture === 'standing'
                ? 1.38
                : focusPosture === 'sitting'
                  ? focusBedH + 0.94
                  : focusBedH + 0.82
              : focusPosture === 'standing'
                ? 1.36
                : focusPosture === 'sitting'
                  ? focusBedH + 0.86
                  : focusBedH + 0.72;

          const aimCenterX = THREE.MathUtils.lerp(pBayX, fpp.probeLeanX, fpp.probeLeanBlend * 0.65);
          const aimCenterZ = THREE.MathUtils.lerp(pBayZ, fpp.probeLeanZ, fpp.probeLeanBlend * 0.65);

          const camBayX = THREE.MathUtils.clamp(
            aimCenterX + Math.sin(theta) * horizDist,
            -2.6,
            2.6
          );
          const camBayZ = THREE.MathUtils.clamp(
            aimCenterZ + Math.cos(theta) * horizDist,
            -0.82,
            2.8
          );
          const camBayY = THREE.MathUtils.clamp(
            THREE.MathUtils.lerp(baseCamY, Math.max(0.84, fpp.probeLeanY + 0.28), fpp.probeLeanBlend * 0.55) +
              fpp.focusOrbitPitch * 0.65,
            0.84,
            2.02
          );

          // Gentle upward framing nudge so patient stays big & close right above bottom hardware bar
          const lookOffsetDown = (isPortrait ? 0.14 : 0.10) * (1 - fpp.probeLeanBlend * 0.6);
          const lookBayY = Math.max(
            0.20,
            THREE.MathUtils.lerp(pBayY - lookOffsetDown, fpp.probeLeanY - lookOffsetDown * 0.5, fpp.probeLeanBlend * 0.65)
          );

          const bayFloorY = fpp.baseY - 1.32;
          const goalPosX = fpp.patientX + pfX * camBayZ + prX * camBayX;
          const goalPosZ = fpp.patientZ + pfZ * camBayZ + prZ * camBayX;
          const goalPosY = bayFloorY + camBayY;
          const goalTgtX = fpp.patientX + pfX * aimCenterZ + prX * aimCenterX;
          const goalTgtZ = fpp.patientZ + pfZ * aimCenterZ + prZ * aimCenterX;
          const goalTgtY = bayFloorY + lookBayY;

          if (fpp.focusBlend < 0.02) {
            fpp.focusPosX = goalPosX;
            fpp.focusPosY = goalPosY;
            fpp.focusPosZ = goalPosZ;
            fpp.focusTargetX = goalTgtX;
            fpp.focusTargetY = goalTgtY;
            fpp.focusTargetZ = goalTgtZ;
          } else {
            fpp.focusPosX = THREE.MathUtils.damp(fpp.focusPosX, goalPosX, 9.5, dt);
            fpp.focusPosY = THREE.MathUtils.damp(fpp.focusPosY, goalPosY, 9.5, dt);
            fpp.focusPosZ = THREE.MathUtils.damp(fpp.focusPosZ, goalPosZ, 9.5, dt);
            fpp.focusTargetX = THREE.MathUtils.damp(fpp.focusTargetX, goalTgtX, 9.5, dt);
            fpp.focusTargetY = THREE.MathUtils.damp(fpp.focusTargetY, goalTgtY, 9.5, dt);
            fpp.focusTargetZ = THREE.MathUtils.damp(fpp.focusTargetZ, goalTgtZ, 9.5, dt);
          }
        } else {
          fpp.focusKey = '';
          fpp.probeLeanBlend = THREE.MathUtils.damp(fpp.probeLeanBlend, 0, 8, dt);
        }
        fpp.focusBlend = THREE.MathUtils.damp(fpp.focusBlend, focusActive ? 1 : 0, 8.5, dt);

        updateCameraTransform();

        // Update standby / held / placed FPP equipment poses, drop preview reticle & two-hand grips
        const curPosture: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
        const headSign = -(fpp.patientEdgeSign ?? 1);
        const bedHeight = fpp.patientStationSprite === 'exercise_mat' ? 0.066 : 0.52;

        const dCamWorldX = fpp.posX - fpp.patientX;
        const dCamWorldZ = fpp.posZ - fpp.patientZ;
        const camBayX = dCamWorldX * prX + dCamWorldZ * prZ;
        const camBayZ = dCamWorldX * pfX + dCamWorldZ * pfZ;
        const bayYaw = fpp.yaw - fpp.patientFacing;
        const fwdBayX = -Math.sin(bayYaw);
        const fwdBayZ = -Math.cos(bayYaw);

        const computeTargetZoneInBay = (region: FppTargetRegion, side: FppBedSide) =>
          computeFppTargetZoneInBay(region, side, curPosture, headSign, bedHeight);

        const fppBackdropPoseKey = `${fppBackdrop.group.position.x.toFixed(3)}_${fppBackdrop.group.position.y.toFixed(3)}_${fppBackdrop.group.position.z.toFixed(3)}_${fppBackdrop.group.rotation.y.toFixed(4)}`;
        if (fppBackdropPoseKey !== lastFppBackdropPoseKey) {
          lastFppBackdropPoseKey = fppBackdropPoseKey;
          fppBackdrop.group.updateMatrixWorld(true);
          _bayNrmMat.getNormalMatrix(fppBackdrop.group.matrixWorld);
        }
        let heldEntry: FppBayEquipEntry | null = null;
        let holdingHandheldEntry: FppBayEquipEntry | null = null;
        let postureEjectedAny = false;
        let timerStateChangedAny = false;
        let handheldHolsteredAny = false;
        let shouldPushActiveTimerUi = false;
        const curActiveDevice = latestRef.current.fppActiveDevice;
        const sync1HzTick = tSec - lastTimerUiSyncAt >= 0.48;
        if (sync1HzTick) lastTimerUiSyncAt = tSec;

        // First pass: update bay device states/positions, collect audio inputs, and compute physiological stimulation
        fppAudioDevicesScratch.length = 0;
        let heldMoveSpeed01 = 0;
        let heldMoveRolling = true;
        let totalStim = 0;
        let domStimScore = 0;
        let domPulseVal = 0;
        let domKind: PatientReactionKind = 'electrical';
        let domRegion: StimRegionType = 'general';

        for (const eq of fppEquipBayMap.values()) {
          // If patient posture switched to something incompatible with a bedside-deployed device, stow it back to standby
          if (eq.mode === 'placed_bed') {
            const eqCap = getFppDeviceCapability(eq.sprite);
            if (eqCap.requiredPosture && eqCap.requiredPosture !== curPosture) {
              eq.mode = 'standby';
              eq.isRunning = false;
              eq.suppressNearUntilAway = false;
              eq.selectedProbeId = null;
              eq.probeAnchors = getDefaultProbeAnchors(eq.sprite);
              postureEjectedAny = true;
              const curAct = latestRef.current.fppActiveDevice;
              if (
                curAct &&
                (curAct.instanceId === eq.instanceId ||
                  (!curAct.instanceId && curAct.catalogId === eq.catalogId))
              ) {
                latestRef.current.onFppActiveBedDeviceChange?.(null);
              }
            }
          }

          // Continuous handheld devices require bedside presence; auto-pause & holster if student walks away or switches focus while unstarted
          if (eq.mode === 'placed_bed' && isContinuousHandheldDevice(eq.sprite)) {
            const a0 = eq.probeAnchors[0];
            if (a0?.placed) {
              const distToTarget = Math.hypot(camBayX - a0.bayX, camBayZ - a0.bayZ);
              const isCurActiveEq = Boolean(
                curActiveDevice &&
                  (curActiveDevice.instanceId === eq.instanceId ||
                    (!curActiveDevice.instanceId && curActiveDevice.catalogId === eq.catalogId))
              );
              if ((!eq.isRunning && !isCurActiveEq) || (!focusActive && distToTarget > 1.24)) {
                eq.isRunning = false;
                for (let pi = 0; pi < eq.probeAnchors.length; pi++) {
                  eq.probeAnchors[pi].placed = false;
                }
                handheldHolsteredAny = true;
                if (isCurActiveEq) {
                  shouldPushActiveTimerUi = true;
                }
              } else if (
                !holdingHandheldEntry ||
                isCurActiveEq ||
                (eq.isRunning && !holdingHandheldEntry.isRunning)
              ) {
                holdingHandheldEntry = eq;
              }
            }
          }

          const isHeld = eq.mode === 'held';
          const isBedActive = eq.mode === 'placed_bed';
          const isDeviceRunning = (eq.mode === 'placed_bed' || eq.mode === 'placed_room') && eq.isRunning;
          if (isHeld) heldEntry = eq;

          // Live hardware countdown timer & shock counter
          if (isDeviceRunning) {
            const prevRem =
              eq.deviceParams.timerRemainingSec ?? (eq.deviceParams.timerMin ?? 15) * 60;
            const nextRem = Math.max(0, prevRem - dt);
            eq.deviceParams.timerRemainingSec = nextRem;

            if (eq.sprite === 'shockwave_eswt') {
              const targetShocks = Number(eq.deviceParams.shocks ?? 2000);
              const hz = Number(eq.deviceParams.freqHz ?? 10);
              eq.deviceParams.deliveredShocks = Math.min(
                targetShocks,
                (eq.deviceParams.deliveredShocks ?? 0) + hz * dt
              );
            }

            if (nextRem <= 0) {
              eq.isRunning = false;
              if (eq.mode === 'placed_bed') timerStateChangedAny = true;
              if (
                curActiveDevice &&
                (curActiveDevice.instanceId === eq.instanceId ||
                  (!curActiveDevice.instanceId && curActiveDevice.catalogId === eq.catalogId))
              ) {
                shouldPushActiveTimerUi = true;
              }
            } else if (
              sync1HzTick &&
              curActiveDevice &&
              (curActiveDevice.instanceId === eq.instanceId ||
                (!curActiveDevice.instanceId && curActiveDevice.catalogId === eq.catalogId))
            ) {
              shouldPushActiveTimerUi = true;
            }
          }

          eq.activeBlend = THREE.MathUtils.damp(
            eq.activeBlend,
            eq.isRunning && (eq.mode === 'placed_bed' || eq.mode === 'placed_room') ? 1 : 0,
            8.5,
            dt
          );

          const prevEqX = eq.curX;
          const prevEqY = eq.curY;
          const prevEqZ = eq.curZ;
          const prevEqRot = eq.curRotY;

          if (isHeld) {
            const spec = getFppEquipCarrySpec(eq.sprite);
            let hDist = spec.holdDist;
            let hx = camBayX + fwdBayX * hDist;
            let hz = camBayZ + fwdBayZ * hDist;

            // Prevent rolling floor carts from clipping deep into the mattress while pushing close
            if (spec.carryMode === 'roll') {
              const bedCoreW = 0.88;
              const bedCoreMinZ = -0.52;
              const bedCoreMaxZ = curPosture === 'standing' ? 0.50 : 0.38;
              if (Math.abs(hx) < bedCoreW && hz > bedCoreMinZ && hz < bedCoreMaxZ) {
                hDist = Math.max(0.46, hDist - 0.18);
                hx = camBayX + fwdBayX * hDist;
                hz = camBayZ + fwdBayZ * hDist;
                if (Math.abs(hx) < bedCoreW && hz > bedCoreMinZ && hz < bedCoreMaxZ) {
                  const pF = Math.abs(bedCoreMaxZ - hz);
                  const pB = Math.abs(hz - bedCoreMinZ);
                  const pL = Math.abs(hx + bedCoreW);
                  const pR = Math.abs(bedCoreW - hx);
                  const m = Math.min(pF, pB, pL, pR);
                  if (m === pF) hz = bedCoreMaxZ;
                  else if (m === pB) hz = bedCoreMinZ;
                  else if (m === pL) hx = -bedCoreW;
                  else hx = bedCoreW;
                }
              }
            }

            hx = THREE.MathUtils.clamp(hx, -3.02, 3.02);
            hz = THREE.MathUtils.clamp(hz, -0.96, 3.24);
            const hy = spec.carryMode === 'lift' ? spec.holdY + Math.cos(fpp.walkBob * 2) * 0.008 : 0;
            const hRot = bayYaw + spec.holdRotOffset;

            eq.curX = THREE.MathUtils.damp(eq.curX, hx, 18, dt);
            eq.curY = THREE.MathUtils.damp(eq.curY, hy, 18, dt);
            eq.curZ = THREE.MathUtils.damp(eq.curZ, hz, 18, dt);
            eq.curRotY = lerpAngle(eq.curRotY, hRot, Math.min(1, dt * 18));

            const stepDist = Math.hypot(eq.curX - prevEqX, eq.curZ - prevEqZ);
            const stepVel = stepDist / Math.max(0.004, dt);
            const rotVel = Math.abs(eq.curRotY - prevEqRot) / Math.max(0.004, dt);
            heldMoveSpeed01 = THREE.MathUtils.clamp((stepVel * 0.85 + rotVel * 0.25) / 1.45, 0, 1);
            heldMoveRolling = spec.carryMode === 'roll';
          } else {
            let destX = eq.standbyX;
            let destY = 0;
            let destZ = eq.standbyZ;
            let destRotY = eq.standbyRotY;

            if (eq.mode === 'placed_room' || eq.mode === 'placed_bed') {
              destX = eq.placedX;
              destY = eq.placedY;
              destZ = eq.placedZ;
              destRotY = eq.placedRotY;
            }

            eq.curX = THREE.MathUtils.damp(eq.curX, destX, 9.5, dt);
            eq.curY = THREE.MathUtils.damp(eq.curY, destY, 9.5, dt);
            eq.curZ = THREE.MathUtils.damp(eq.curZ, destZ, 9.5, dt);
            eq.curRotY = lerpAngle(eq.curRotY, destRotY, Math.min(1, dt * 9.5));
          }

          const eqTransformMoved =
            isHeld ||
            Math.abs(eq.curX - prevEqX) > 1e-4 ||
            Math.abs(eq.curY - prevEqY) > 1e-4 ||
            Math.abs(eq.curZ - prevEqZ) > 1e-4 ||
            Math.abs(eq.curRotY - prevEqRot) > 1e-4;
          eq.handle.group.position.set(eq.curX, eq.curY, eq.curZ);
          eq.handle.group.rotation.y = eq.curRotY;
          if (eqTransformMoved || eq.isRunning) {
            eq.handle.group.updateMatrixWorld(true);
          }

          if ((eq.mode === 'placed_bed' || eq.mode === 'placed_room') && eq.isRunning) {
            let placedCount = 0;
            let firstBone: string | undefined;
            let firstBayX: number | undefined;
            for (let ai = 0; ai < eq.probeAnchors.length; ai++) {
              if (eq.probeAnchors[ai].placed) {
                placedCount++;
                if (!firstBone) firstBone = eq.probeAnchors[ai].boneName;
                if (firstBayX === undefined) firstBayX = eq.probeAnchors[ai].bayX;
              }
            }
            fppAudioDevicesScratch.push({
              instanceId: eq.instanceId,
              sprite: eq.sprite,
              isRunning: eq.isRunning,
              placedCount,
              irIntensity: eq.irIntensity,
              irDistance: eq.irDistance,
              deviceParams: eq.deviceParams,
            });

            if (isBedActive) {
              let contrib = 0;
              let pulseW = 0;
              let rKind: PatientReactionKind = 'electrical';
              const dp = eq.deviceParams;
              if (eq.sprite === 'tens_unit') {
                const padFactor = placedCount >= 2 ? 1.0 : placedCount === 1 ? 0.65 : 0.04;
                const mA = Number(dp.intensity ?? 24);
                const hz = Number(dp.freqHz ?? 80);
                const us = Number(dp.pulseUs ?? 180);
                const mode = String(dp.mode ?? 'CONV');
                // <=26 mA is normal therapeutic sensory/motor range (<=0.25); >=44 mA enters severe pain/scream zone
                const maNorm =
                  mA <= 26
                    ? THREE.MathUtils.clamp((mA - 4) / 88, 0.02, 0.25)
                    : THREE.MathUtils.clamp(0.25 + ((mA - 26) / 34) * 0.98, 0.25, 1.23);
                const pwMul = 0.88 + 0.22 * THREE.MathUtils.clamp(us / 300, 0, 1.4);
                contrib = maNorm * padFactor * pwMul;
                if (mode === 'BURST') {
                  const burstEnv = Math.pow(Math.max(0, Math.sin(tSec * Math.PI * 2 * 2.1)), 0.7);
                  pulseW = burstEnv * (0.65 + 0.35 * Math.sin(tSec * Math.PI * 2 * 10));
                } else if (mode === 'IFC') {
                  pulseW = 0.5 + 0.5 * Math.sin(tSec * Math.PI * 2 * THREE.MathUtils.clamp(hz * 0.08, 2, 12));
                } else {
                  const rate = THREE.MathUtils.clamp(hz * 0.12, 2.5, 16);
                  pulseW = Math.pow(0.5 + 0.5 * Math.sin(tSec * Math.PI * 2 * rate), 2);
                }
                rKind = 'electrical';
              } else if (eq.sprite === 'shockwave_eswt' && placedCount >= 1) {
                const bar = Number(dp.intensity ?? 2.2);
                const hz = Number(dp.freqHz ?? 10);
                const hzBoost = hz >= 14 ? ((hz - 14) / 7) * 0.12 : 0;
                contrib =
                  bar <= 2.6
                    ? THREE.MathUtils.clamp((bar - 0.8) / 7.2, 0.05, 0.25)
                    : THREE.MathUtils.clamp(0.25 + ((bar - 2.6) / 2.2) * 0.92 + hzBoost, 0.25, 1.22);
                pulseW = Math.pow(Math.max(0, Math.sin(tSec * Math.PI * hz)), 6);
                rKind = 'percussion';
              } else if (eq.sprite === 'ultrasound_unit' && placedCount >= 1) {
                const wCm2 = Number(dp.intensity ?? 1.2);
                const duty = Number(dp.dutyPct ?? 100) / 100;
                const base =
                  wCm2 <= 1.5
                    ? Math.max(0.04, (wCm2 - 0.2) * 0.15)
                    : 0.2 + ((wCm2 - 1.5) / 0.9) * 0.95;
                contrib = THREE.MathUtils.clamp(base * (0.36 + 0.64 * duty), 0.04, 1.15);
                pulseW = 0.25;
                rKind = 'thermal';
              } else if (eq.sprite === 'laser_hilt' && placedCount >= 1) {
                const watts = Number(dp.intensity ?? 8);
                contrib =
                  watts <= 10
                    ? THREE.MathUtils.clamp(watts / 44, 0.05, 0.23)
                    : THREE.MathUtils.clamp(0.23 + ((watts - 10) / 5) * 0.87, 0.23, 1.10);
                pulseW = 0.2;
                rKind = 'thermal';
              } else if (eq.sprite === 'infrared_lamp') {
                // Safe 45-65cm feels gently warm; <=42cm at high intensity burns skin -> crosses >0.90 scream threshold!
                const closeness = THREE.MathUtils.clamp((0.72 - eq.irDistance) / 0.34, 0.05, 1.06);
                const closeBurn = eq.irDistance <= 0.44 ? ((0.44 - eq.irDistance) / 0.08) * 0.46 : 0;
                contrib = THREE.MathUtils.clamp(eq.irIntensity * (closeness * 0.78 + closeBurn), 0.04, 1.22);
                pulseW = 0.15;
                rKind = 'thermal';
              } else if (eq.sprite === 'swd_unit') {
                const watts = Number(dp.intensity ?? 80);
                const pulsed = String(dp.mode ?? 'CONT') === 'PULSED';
                const wBase =
                  watts <= 120
                    ? watts / 480
                    : 0.25 + ((watts - 120) / 80) * 0.92;
                contrib = THREE.MathUtils.clamp(wBase * (pulsed ? 0.62 : 1), 0.06, 1.17);
                pulseW = pulsed ? Math.max(0, Math.sin(tSec * 9)) * 0.5 : 0.2;
                rKind = 'thermal';
              } else if (eq.sprite === 'cryo_unit' && placedCount >= 1) {
                const tempC = Number(dp.tempC ?? 6);
                const mmHg = Number(dp.pressureMmHg ?? 45);
                const flowBoost = dp.flow === 'HIGH' ? 0.16 : 0;
                const coldNorm = THREE.MathUtils.clamp((10 - tempC) / 11, 0.06, 1);
                const pressNorm = THREE.MathUtils.clamp((mmHg - 15) / 55, 0.05, 1);
                const extremeBoost = (tempC <= 2 ? 0.28 : 0) + (mmHg >= 65 ? 0.2 : 0) + flowBoost;
                contrib = THREE.MathUtils.clamp(coldNorm * 0.34 + pressNorm * 0.32 + extremeBoost, 0.06, 1.14);
                pulseW = 0.35 + 0.35 * Math.sin(tSec * 1.1);
                rKind = 'cold';
              } else if (eq.sprite === 'hydro_sink' && placedCount >= 1) {
                const tempC = Number(dp.tempC ?? 68);
                contrib =
                  tempC <= 75
                    ? THREE.MathUtils.clamp((tempC - 58) / 68, 0.08, 0.25)
                    : THREE.MathUtils.clamp(0.25 + ((tempC - 75) / 3) * 0.80, 0.25, 1.05);
                pulseW = 0.18;
                rKind = 'thermal';
              } else if (eq.sprite === 'cpm_device') {
                const flexDeg = Number(dp.flexDeg ?? 60);
                const speed = Number(dp.speed ?? 1.5);
                contrib =
                  flexDeg <= 75
                    ? THREE.MathUtils.clamp((flexDeg - 30) / 160, 0.06, 0.28)
                    : THREE.MathUtils.clamp(0.28 + ((flexDeg - 75) / 45) * 0.86, 0.28, 1.14) *
                      (0.82 + 0.18 * (speed / 4));
                pulseW = 0.5 + 0.5 * Math.sin(tSec * (0.65 + speed * 0.45));
                rKind = 'stretch';
              } else if (eq.sprite === 'emg_biofeedback' && placedCount >= 1) {
                contrib = 0.04;
                pulseW = 0;
              } else if (eq.sprite === 'paraffin_bath' && placedCount >= 1) {
                const tempC = Number(dp.tempC ?? 53);
                contrib =
                  tempC <= 54
                    ? THREE.MathUtils.clamp((tempC - 46) / 40, 0.05, 0.22)
                    : THREE.MathUtils.clamp(0.22 + ((tempC - 54) / 3) * 0.72, 0.22, 0.94);
                pulseW = 0.16;
                rKind = 'thermal';
              } else if (eq.sprite === 'hand_rehab_table' || eq.sprite === 'ball_rack') {
                contrib = 0.05;
                pulseW = 0.08 * Math.sin(tSec * 2.2);
                rKind = 'stretch';
              } else if (eq.sprite === 'pt_toolkit_cart' && placedCount >= 1) {
                const tool = String(dp.tool ?? 'GONIOMETER');
                contrib = tool === 'REFLEX' ? 0.14 : tool === 'IASTM' ? 0.18 : 0.04;
                pulseW = tool === 'REFLEX' ? Math.pow(Math.max(0, Math.sin(tSec * 6.5)), 4) : 0.08;
                rKind = tool === 'REFLEX' ? 'percussion' : 'stretch';
              }

              totalStim += contrib;
              if (contrib > domStimScore) {
                domStimScore = contrib;
                domPulseVal = pulseW;
                domKind = rKind;
                domRegion = boneToStimRegion(firstBone, eq.bedRegion, firstBayX);
              }
            }
          }
        }

        // PEMF Magnetotherapy station countdown, audio, lying interlock, & mild sensory sensation
        let shouldPushMagTimerUi = false;
        if (fppStationMagState.stationId && fppStationMagState.isRunning) {
          const occRigMag = curFppId ? patientRigs.get(curFppId) : undefined;
          const isMagLying = Boolean(occRigMag && occRigMag.bedPhase === 'lying' && occRigMag.lieBlend >= 0.88);
          if (isMagLying) {
            fppStationMagState.wasLyingWhileRunning = true;
            const prevRem =
              fppStationMagState.deviceParams.timerRemainingSec ??
              (fppStationMagState.deviceParams.timerMin ?? 20) * 60;
            const nextRem = Math.max(0, prevRem - dt);
            fppStationMagState.deviceParams.timerRemainingSec = nextRem;
            if (nextRem <= 0) {
              fppStationMagState.isRunning = false;
              fppStationMagState.wasLyingWhileRunning = false;
              soundFx.deviceToggle(false);
              if (curActiveDevice?.sprite === 'magnetotherapy') {
                shouldPushMagTimerUi = true;
              }
            } else {
              if (sync1HzTick && curActiveDevice?.sprite === 'magnetotherapy') {
                shouldPushMagTimerUi = true;
              }
              fppAudioDevicesScratch.push({
                instanceId: fppStationMagState.stationId,
                sprite: 'magnetotherapy',
                isRunning: true,
                placedCount: 1,
                deviceParams: fppStationMagState.deviceParams,
              });
              const mT = Number(fppStationMagState.deviceParams.intensity ?? 45);
              const magContrib = THREE.MathUtils.clamp(0.03 + (mT / 100) * 0.13, 0.03, 0.16);
              totalStim += magContrib;
              if (magContrib > domStimScore) {
                domStimScore = magContrib;
                domPulseVal = 0.12 + 0.12 * Math.sin(tSec * 4.5);
                domKind = 'thermal';
                const z = fppStationMagState.deviceParams.magnetZone ?? 'SCAN';
                domRegion = z === 'CERVICAL' ? 'neck' : z === 'KNEE' ? 'shin_l' : 'torso';
              }
            }
            stationMagMap.set(fppStationMagState.stationId, {
              isRunning: fppStationMagState.isRunning,
              deviceParams: { ...fppStationMagState.deviceParams },
            });
          } else if (fppStationMagState.wasLyingWhileRunning) {
            fppStationMagState.isRunning = false;
            fppStationMagState.wasLyingWhileRunning = false;
            stationMagMap.set(fppStationMagState.stationId, {
              isRunning: false,
              deviceParams: { ...fppStationMagState.deviceParams },
            });
            soundFx.deviceToggle(false);
            if (curActiveDevice?.sprite === 'magnetotherapy') {
              shouldPushMagTimerUi = true;
            }
          }
        }

        // Electric Standing Tilt Table countdown, linear actuator motor audio, interlock, & orthostatic stim
        let shouldPushTiltUi = false;
        if (fppStationTiltState.stationId) {
          const ttStEntry = itemMeshes.get(fppStationTiltState.stationId);
          const ttRig = ttStEntry?.mesh.userData.tiltTableRig as TiltTableRigMeta | undefined;
          const liveDeg = Math.round(ttRig?.currentDeg ?? 0);
          fppStationTiltState.deviceParams.currentTiltDeg = liveDeg;
          const occRigTilt = curFppId ? patientRigs.get(curFppId) : undefined;
          const isTiltLying = Boolean(
            occRigTilt && occRigTilt.bedPhase === 'lying' && occRigTilt.lieBlend >= 0.88
          );
          const postureNowTilt: FppPatientPosture = latestRef.current.fppPosture ?? 'sitting';
          const wantsSitAway = postureNowTilt === 'sitting';

          if (fppStationTiltState.isRunning) {
            if (isTiltLying && !wantsSitAway) {
              fppStationTiltState.wasLyingWhileRunning = true;
              const prevRem =
                fppStationTiltState.deviceParams.timerRemainingSec ??
                (fppStationTiltState.deviceParams.timerMin ?? 15) * 60;
              const nextRem = Math.max(0, prevRem - dt);
              fppStationTiltState.deviceParams.timerRemainingSec = nextRem;
              if (nextRem <= 0) {
                fppStationTiltState.isRunning = false;
                fppStationTiltState.wasLyingWhileRunning = false;
                soundFx.deviceToggle(false);
                if (curActiveDevice?.sprite === 'tilt_table') {
                  shouldPushTiltUi = true;
                }
              } else {
                if (sync1HzTick && curActiveDevice?.sprite === 'tilt_table') {
                  shouldPushTiltUi = true;
                }
                const tiltContrib = THREE.MathUtils.clamp(0.03 + (liveDeg / 85) * 0.14, 0.03, 0.17);
                totalStim += tiltContrib;
                if (tiltContrib > domStimScore) {
                  domStimScore = tiltContrib;
                  domPulseVal = fppStationTiltState.isMotorMoving ? 0.16 : 0.04;
                  domKind = 'stretch';
                  domRegion = 'torso';
                }
              }
              stationTiltMap.set(fppStationTiltState.stationId, {
                isRunning: fppStationTiltState.isRunning,
                deviceParams: { ...fppStationTiltState.deviceParams },
              });
            } else if (!isTiltLying || wantsSitAway) {
              if (fppStationTiltState.wasLyingWhileRunning) {
                fppStationTiltState.isRunning = false;
                fppStationTiltState.wasLyingWhileRunning = false;
                stationTiltMap.set(fppStationTiltState.stationId, {
                  isRunning: false,
                  deviceParams: { ...fppStationTiltState.deviceParams },
                });
                soundFx.deviceToggle(false);
                if (curActiveDevice?.sprite === 'tilt_table') {
                  shouldPushTiltUi = true;
                }
              }
            }
          }

          if (fppStationTiltState.isMotorMoving) {
            fppAudioDevicesScratch.push({
              instanceId: fppStationTiltState.stationId,
              sprite: 'tilt_table',
              isRunning: true,
              placedCount: 1,
              deviceParams: fppStationTiltState.deviceParams,
              isMoving: true,
            });
          }
          if (
            curActiveDevice?.sprite === 'tilt_table' &&
            liveDeg !== fppStationTiltState.lastUiDeg
          ) {
            fppStationTiltState.lastUiDeg = liveDeg;
            shouldPushTiltUi = true;
          }
        }

        // Traction & Rehab Gym Stations (traction_table, exercise_bike, treadmill, parallel_bars, wall_bars, multi_gym_pulley, balance_trainer)
        let shouldPushGymTimerUi = false;
        if (fppStationGymState.stationId && fppStationGymState.isRunning) {
          const occRigGym = curFppId ? patientRigs.get(curFppId) : undefined;
          const isTraction = fppStationGymState.sprite === 'traction_table';
          const isReady = isTraction
            ? Boolean(occRigGym && occRigGym.bedPhase === 'lying' && occRigGym.lieBlend >= 0.88)
            : true;
          if (isReady) {
            fppStationGymState.wasActiveWhileRunning = true;
            const prevRem =
              fppStationGymState.deviceParams.timerRemainingSec ??
              (fppStationGymState.deviceParams.timerMin ?? 12) * 60;
            const nextRem = Math.max(0, prevRem - dt);
            fppStationGymState.deviceParams.timerRemainingSec = nextRem;
            if (nextRem <= 0) {
              fppStationGymState.isRunning = false;
              fppStationGymState.wasActiveWhileRunning = false;
              soundFx.deviceToggle(false);
              if (curActiveDevice?.instanceId === fppStationGymState.stationId) {
                shouldPushGymTimerUi = true;
              }
            } else {
              if (sync1HzTick && curActiveDevice?.instanceId === fppStationGymState.stationId) {
                shouldPushGymTimerUi = true;
              }
              fppAudioDevicesScratch.push({
                instanceId: fppStationGymState.stationId,
                sprite: fppStationGymState.sprite,
                isRunning: true,
                placedCount: 1,
                deviceParams: fppStationGymState.deviceParams,
              });
              let gymContrib = 0.06;
              if (fppStationGymState.sprite === 'traction_table') {
                const kg = Number(fppStationGymState.deviceParams.tensionKg ?? 22);
                gymContrib = THREE.MathUtils.clamp((kg - 5) / 80, 0.05, 0.55);
              } else if (fppStationGymState.sprite === 'multi_gym_pulley') {
                const kg = Number(fppStationGymState.deviceParams.weightKg ?? 7.5);
                gymContrib = THREE.MathUtils.clamp(kg / 55, 0.04, 0.25);
              } else if (fppStationGymState.sprite === 'treadmill') {
                const sp = Number(fppStationGymState.deviceParams.speed ?? 2.8);
                gymContrib = THREE.MathUtils.clamp(sp / 24, 0.05, 0.22);
              } else if (fppStationGymState.sprite === 'exercise_bike') {
                const res = Number(fppStationGymState.deviceParams.resistance ?? 4);
                gymContrib = THREE.MathUtils.clamp(0.04 + res * 0.02, 0.05, 0.24);
              }
              totalStim += gymContrib;
              if (gymContrib > domStimScore) {
                domStimScore = gymContrib;
                domPulseVal = 0.14;
                domKind = 'stretch';
                domRegion =
                  fppStationGymState.sprite === 'traction_table'
                    ? 'torso'
                    : fppStationGymState.sprite === 'multi_gym_pulley' ||
                        fppStationGymState.sprite === 'wall_bars'
                      ? 'upper_l'
                      : 'shin_l';
              }
            }
            stationGymMap.set(fppStationGymState.stationId, {
              isRunning: fppStationGymState.isRunning,
              deviceParams: { ...fppStationGymState.deviceParams },
            });
          } else if (isTraction && fppStationGymState.wasActiveWhileRunning) {
            fppStationGymState.isRunning = false;
            fppStationGymState.wasActiveWhileRunning = false;
            stationGymMap.set(fppStationGymState.stationId, {
              isRunning: false,
              deviceParams: { ...fppStationGymState.deviceParams },
            });
            soundFx.deviceToggle(false);
            if (curActiveDevice?.instanceId === fppStationGymState.stationId) {
              shouldPushGymTimerUi = true;
            }
          }
        }

        totalStim = THREE.MathUtils.clamp(totalStim, 0, 1.25);
        let fppPatient: PatientEntity | undefined;
        const _curPts = latestRef.current.patients;
        for (let pi = 0; pi < _curPts.length; pi++) {
          if (_curPts[pi].id === curFppId) {
            fppPatient = _curPts[pi];
            break;
          }
        }
        const isFemalePatient = fppPatient?.clinicalCase.gender === 'female';
        if (totalStim < 0.24) {
          fppStimState.lastVoiceLevel = 0;
        } else if (totalStim < fppStimState.lastVoiceLevel - 0.12) {
          fppStimState.lastVoiceLevel = totalStim;
        }
        const stimDelta = totalStim - fppStimState.prevLevel;
        const stepJump = totalStim - fppStimState.lastVoiceLevel;
        const crossedOverdose = totalStim >= 0.86 && fppStimState.lastVoiceLevel < 0.86;
        // Trigger flinch/cry immediately when entering overdose OR stepping up into discomfort
        if (crossedOverdose || ((stimDelta > 0.08 || stepJump >= 0.13) && totalStim >= 0.44)) {
          const mag = Math.max(stimDelta, stepJump);
          fppStimState.spike = Math.max(
            fppStimState.spike,
            crossedOverdose ? 1.0 : Math.min(1, 0.5 + mag * 1.4)
          );
          fppStimState.lastVoiceLevel = totalStim;
        }
        fppStimState.spike = Math.max(0, fppStimState.spike - dt * 2.3);
        fppStimState.prevLevel = THREE.MathUtils.damp(fppStimState.prevLevel, totalStim, 8, dt);
        fppStimState.level = totalStim;
        fppStimState.pulse = domPulseVal;
        fppStimState.kind = domKind;
        fppStimState.region = domRegion;

        soundFx.syncFppDevices(fppAudioDevicesScratch, tSec);
        soundFx.syncFppEquipMove(Boolean(heldEntry), heldMoveSpeed01, heldMoveRolling, tSec);
        soundFx.syncPatientReaction(
          {
            active: totalStim >= 0.24,
            intensity01: totalStim,
            pulse01: domPulseVal,
            spike01: fppStimState.spike,
            isFemale: Boolean(isFemalePatient),
            kind: domKind,
          },
          tSec
        );

        // Pure FPP Isolation: hide outside clinic, staff, and non-session patients
        const fppStationId = fppPatient?.assignedStationId ?? null;

        if (!wasPureFpp || lastIsolatedStationId !== fppStationId || forceFppLightingSync) {
          forceFppLightingSync = false;
          lastIsolatedStationId = fppStationId;
          worldLayer.visible = false;
          draftLayer.visible = false;
          lightsLayer.visible = false;
          itemsLayer.visible = Boolean(fppStationId);
          for (const [id, entry] of itemMeshes.entries()) {
            entry.mesh.visible = id === fppStationId;
          }
          for (const [id, entry] of patientRigs.entries()) {
            entry.rig.root.visible = id === curFppId;
          }
          for (const entry of staffRigs.values()) {
            entry.rig.root.visible = false;
          }
          sunLight.visible = false;
          hemi.intensity = 0.44;
          scene.environmentIntensity = 0.64;
          renderer.toneMappingExposure = 0.96;
          drawOverlayBadges();
        }

        // Update patient rig & bone world matrices FIRST so skin-attached pads track moving limbs with zero lag
        syncAndAnimateActors(tSec, dt, curFppId);

        // Second pass: resolve bone-tracked skin coordinates & animate each bay device
        for (const eq of fppEquipBayMap.values()) {
          const isBedActive = eq.mode === 'placed_bed';
          const region: FppTargetRegion = isBedActive ? eq.bedRegion : 'lumbar';
          const side: FppBedSide = isBedActive ? eq.bedSide : 'front';
          const closeRange = isBedActive ? eq.closeRange : true;
          const aim = computeTargetZoneInBay(region, side);
          if (eq.sprite === 'infrared_lamp' && isBedActive) {
            aim.ax += eq.irLateralOffset;
            aim.ay += eq.irHeightOffset * 0.45;
          }

          _fppAimWorld.set(aim.ax, aim.ay, aim.az).applyMatrix4(fppBackdrop.group.matrixWorld);

          let worldTargets: FppProbeWorldTarget[] | undefined;
          const actRef = fppProbeActionRef.current;
          const actMatchingEquip = actRef.active && actRef.instanceId === eq.instanceId;
          if (eq.probeAnchors.length > 0) {
            let pool = fppProbeTargetsPool.get(eq.instanceId);
            if (!pool || pool.length !== eq.probeAnchors.length) {
              pool = eq.probeAnchors.map((a) => ({
                id: a.id,
                placed: a.placed,
                worldX: 0,
                worldY: 0,
                worldZ: 0,
                wnx: 0,
                wny: 1,
                wnz: 0,
                selected: false,
                holding: false,
                attachBlend: 0,
              }));
              fppProbeTargetsPool.set(eq.instanceId, pool);
            }
            for (let pi = 0; pi < eq.probeAnchors.length; pi++) {
              const a = eq.probeAnchors[pi];
              const t = pool[pi];
              t.id = a.id;
              t.placed = a.placed;
              t.selected = eq.selectedProbeId === a.id;
              t.holding = false;
              t.attachBlend = 1;
              if (actMatchingEquip && actRef.probeId === a.id && !a.placed) {
                const u = THREE.MathUtils.clamp(actRef.elapsed / Math.max(0.01, actRef.duration), 0, 1);
                const app = THREE.MathUtils.clamp(u / 0.44, 0, 1);
                t.holding = true;
                t.attachBlend = app * app * (3 - 2 * app);
                const actBone = actRef.boneName ? fppBoneCacheMap.get(actRef.boneName) : undefined;
                if (
                  actBone &&
                  actRef.blx !== undefined &&
                  actRef.bly !== undefined &&
                  actRef.blz !== undefined
                ) {
                  _probePosWorld
                    .set(actRef.blx, actRef.bly, actRef.blz)
                    .applyMatrix4(actBone.matrixWorld);
                  _boneNrmMatTmp.getNormalMatrix(actBone.matrixWorld);
                  _probeNrmBay
                    .set(actRef.bnx ?? 0, actRef.bny ?? 1, actRef.bnz ?? 0)
                    .applyMatrix3(_boneNrmMatTmp)
                    .normalize();
                } else {
                  _probePosWorld
                    .set(actRef.bayX, actRef.bayY, actRef.bayZ)
                    .applyMatrix4(fppBackdrop.group.matrixWorld);
                  _probeNrmBay
                    .set(actRef.nx, actRef.ny, actRef.nz)
                    .applyMatrix3(_bayNrmMat)
                    .normalize();
                }
                t.worldX = _probePosWorld.x;
                t.worldY = _probePosWorld.y;
                t.worldZ = _probePosWorld.z;
                t.wnx = _probeNrmBay.x;
                t.wny = _probeNrmBay.y;
                t.wnz = _probeNrmBay.z;
              } else if (
                !a.placed &&
                eq.selectedProbeId === a.id &&
                probeReticleHoverActive &&
                !actRef.active
              ) {
                t.holding = true;
                t.attachBlend = 0.25;
                _probePosWorld
                  .copy(fppProbeReticleGroup.position)
                  .applyMatrix4(fppBackdrop.group.matrixWorld);
                _probeNrmBay
                  .set(0, 0, 1)
                  .applyQuaternion(fppProbeReticleGroup.quaternion)
                  .applyMatrix3(_bayNrmMat)
                  .normalize();
                t.worldX = _probePosWorld.x;
                t.worldY = _probePosWorld.y;
                t.worldZ = _probePosWorld.z;
                t.wnx = _probeNrmBay.x;
                t.wny = _probeNrmBay.y;
                t.wnz = _probeNrmBay.z;
              } else if (a.placed) {
                const trackedBone = a.boneName ? fppBoneCacheMap.get(a.boneName) : undefined;
                if (
                  trackedBone &&
                  a.blx !== undefined &&
                  a.bly !== undefined &&
                  a.blz !== undefined
                ) {
                  _probePosWorld
                    .set(a.blx, a.bly, a.blz)
                    .applyMatrix4(trackedBone.matrixWorld);
                  _boneNrmMatTmp.getNormalMatrix(trackedBone.matrixWorld);
                  _probeNrmBay
                    .set(a.bnx ?? 0, a.bny ?? 1, a.bnz ?? 0)
                    .applyMatrix3(_boneNrmMatTmp)
                    .normalize();
                } else {
                  _probePosWorld.set(a.bayX, a.bayY, a.bayZ).applyMatrix4(fppBackdrop.group.matrixWorld);
                  _probeNrmBay
                    .set(a.nx ?? 0, a.ny ?? 1, a.nz ?? 0)
                    .applyMatrix3(_bayNrmMat)
                    .normalize();
                }
                t.worldX = _probePosWorld.x;
                t.worldY = _probePosWorld.y;
                t.worldZ = _probePosWorld.z;
                t.wnx = _probeNrmBay.x;
                t.wny = _probeNrmBay.y;
                t.wnz = _probeNrmBay.z;
              }
            }
            worldTargets = pool;
          }

          eq.handle.updateMotion({
            activeBlend: eq.activeBlend,
            onBedBlend: isBedActive ? 1 : 0,
            timeSec: tSec,
            aimWorldX: _fppAimWorld.x,
            aimWorldY: _fppAimWorld.y,
            aimWorldZ: _fppAimWorld.z,
            bedHeight,
            closeRange,
            isRunning: eq.isRunning,
            irIntensity: eq.irIntensity,
            irHeightOffset: eq.irHeightOffset,
            irLateralOffset: eq.irLateralOffset,
            irDistance: eq.irDistance,
            deviceParams: eq.deviceParams,
            probeWorldTargets: worldTargets,
          });
        }

        if (curActiveDevice) {
          if (curActiveDevice.sprite === 'magnetotherapy') {
            if (shouldPushMagTimerUi && fppStationMagState.stationId) {
              latestRef.current.onFppActiveBedDeviceChange?.(
                buildMagnetoStationPayload(curActiveDevice.screenTapped)
              );
            }
          } else if (curActiveDevice.sprite === 'tilt_table') {
            if (shouldPushTiltUi && fppStationTiltState.stationId) {
              latestRef.current.onFppActiveBedDeviceChange?.(
                buildTiltStationPayload(curActiveDevice.screenTapped)
              );
            }
          } else if (
            fppStationGymState.stationId &&
            curActiveDevice.instanceId === fppStationGymState.stationId
          ) {
            if (shouldPushGymTimerUi) {
              latestRef.current.onFppActiveBedDeviceChange?.(
                buildGymStationPayload(curActiveDevice.screenTapped)
              );
            }
          } else {
            const activeEntry = curActiveDevice.instanceId
              ? fppEquipBayMap.get(curActiveDevice.instanceId) ?? resolveBayEntry(curActiveDevice.catalogId)
              : resolveBayEntry(curActiveDevice.catalogId);
            if (
              curActiveDevice.placementMode === 'room' &&
              (!activeEntry ||
                activeEntry.mode !== 'placed_room' ||
                getBayDeviceSurfaceGap(activeEntry, camBayX, camBayZ) > 0.65)
            ) {
              latestRef.current.onFppActiveBedDeviceChange?.(null);
            } else if (shouldPushActiveTimerUi && activeEntry) {
              latestRef.current.onFppActiveBedDeviceChange?.(
                buildActiveDevicePayload(activeEntry, curActiveDevice.screenTapped)
              );
            }
          }
        }

        if (postureEjectedAny || timerStateChangedAny || handheldHolsteredAny) {
          emitAttachedDevicesForActiveFpp();
        }

        // Update drop reticle + held info + grip hand IK
        if (heldEntry) {
          const plan = computeBayDropPlan(heldEntry);
          fppDropRingGroup.visible = true;
          fppDropRingGroup.position.set(plan.finalX, 0.015, plan.finalZ);
          const pulse = 0.94 + Math.sin(tSec * 5.2) * 0.06;
          fppDropRingGroup.scale.set(pulse, 1, pulse);
          fppDropRingMat.color.setHex(
            plan.postureBlocked ? 0xf59e0b : plan.nearBed ? 0x10b981 : 0x38bdf8
          );
          fppDropDiscMat.color.setHex(
            plan.postureBlocked ? 0xf59e0b : plan.nearBed ? 0x34d399 : 0x38bdf8
          );

          const heldKey = `${heldEntry.instanceId}|${plan.nearBed ? 1 : 0}|${plan.region}|${plan.postureBlocked ? 1 : 0}`;
          if (heldKey !== lastFppHeldKey) {
            lastFppHeldKey = heldKey;
            latestRef.current.onFppHeldDeviceChange?.({
              instanceId: heldEntry.instanceId,
              catalogId: heldEntry.catalogId,
              sprite: heldEntry.sprite,
              nameEn: heldEntry.nameEn,
              nameAr: heldEntry.nameAr,
              nearBed: plan.nearBed,
              nearBedRegion: plan.region,
              nearBedPostureBlocked: plan.postureBlocked,
              requiredPosture: plan.requiredPosture,
            });
          }

          if (lastFppNearKey !== '') {
            lastFppNearKey = '';
            latestRef.current.onFppNearbyDeviceChange?.(null);
          }

          // Compute exact world->camera palm grip anchors on the held device
          fppBackdrop.group.updateMatrixWorld(false);
          heldEntry.handle.group.updateMatrixWorld(false);
          camera.updateMatrixWorld(false);
          const spec = getFppEquipCarrySpec(heldEntry.sprite);
          _lGripWorld.set(spec.leftLocal[0], spec.leftLocal[1], spec.leftLocal[2]);
          heldEntry.handle.group.localToWorld(_lGripWorld);
          _lGripCam.copy(_lGripWorld).applyMatrix4(camera.matrixWorldInverse);

          _rGripWorld.set(spec.rightLocal[0], spec.rightLocal[1], spec.rightLocal[2]);
          heldEntry.handle.group.localToWorld(_rGripWorld);
          _rGripCam.copy(_rGripWorld).applyMatrix4(camera.matrixWorldInverse);

          _fppGripScratch.active = true;
          _fppGripScratch.style = spec.gripStyle;
          _fppGripScratch.leftX = THREE.MathUtils.clamp(_lGripCam.x, -0.32, 0.06);
          _fppGripScratch.leftY = THREE.MathUtils.clamp(_lGripCam.y, -0.44, -0.02);
          _fppGripScratch.leftZ = THREE.MathUtils.clamp(_lGripCam.z, -0.72, -0.24);
          _fppGripScratch.rightX = THREE.MathUtils.clamp(_rGripCam.x, -0.06, 0.32);
          _fppGripScratch.rightY = THREE.MathUtils.clamp(_rGripCam.y, -0.44, -0.02);
          _fppGripScratch.rightZ = THREE.MathUtils.clamp(_rGripCam.z, -0.72, -0.24);
        } else {
          fppDropRingGroup.visible = false;
          _fppGripScratch.active = false;
          if (lastFppHeldKey !== '') {
            lastFppHeldKey = '';
            latestRef.current.onFppHeldDeviceChange?.(null);
          }

          // Tight close-range proximity detection: must stand right beside and face a device for Use to appear
          let nearestEntry: FppBayEquipEntry | null = null;
          let nearestGap = 0.24;
          for (const eq of fppEquipBayMap.values()) {
            const eqCap = getFppDeviceCapability(eq.sprite);
            if (!eqCap.canDeploy) continue;
            const gap = getBayDeviceSurfaceGap(eq, camBayX, camBayZ);
            if (eq.suppressNearUntilAway && eq.mode !== 'placed_bed' && gap > 0.48) {
              eq.suppressNearUntilAway = false;
            }
            if (eq.suppressNearUntilAway || eq.mode === 'placed_bed') continue;
            if (gap <= nearestGap && isBayDeviceFacing(eq, camBayX, camBayZ, fwdBayX, fwdBayZ)) {
              nearestGap = gap;
              nearestEntry = eq;
            }
          }

          let handledMagNear = false;
          if (!nearestEntry && !curActiveDevice && fppStationMagState.stationId) {
            const stEntry = itemMeshes.get(fppStationMagState.stationId);
            const magRig = stEntry?.mesh.userData.magnetoRig as MagnetoRigMeta | undefined;
            if (stEntry && stEntry.mesh.visible && magRig?.consoleAnchor) {
              magRig.consoleAnchor.getWorldPosition(_magConsoleWorld);
              const cdx = _magConsoleWorld.x - fpp.posX;
              const cdz = _magConsoleWorld.z - fpp.posZ;
              const cDist = Math.hypot(cdx, cdz);
              const cFwdX = -Math.sin(fpp.yaw);
              const cFwdZ = -Math.cos(fpp.yaw);
              const cDot = cDist < 0.25 ? 1 : (cdx * cFwdX + cdz * cFwdZ) / cDist;
              if (cDist <= 1.35 && cDot >= 0.12) {
                const magNearKey = `mag_${fppStationMagState.stationId}|${fppStationMagState.isRunning ? 1 : 0}`;
                if (magNearKey !== lastFppNearKey) {
                  lastFppNearKey = magNearKey;
                  latestRef.current.onFppNearbyDeviceChange?.({
                    instanceId: fppStationMagState.stationId,
                    catalogId: fppStationMagState.catalogId,
                    sprite: 'magnetotherapy',
                    nameEn: fppStationMagState.nameEn,
                    nameAr: fppStationMagState.nameAr,
                    canDeploy: false,
                    isActive: fppStationMagState.isRunning,
                    isAdjustable: false,
                    supportsDistance: false,
                    isStationConsole: true,
                  });
                }
                handledMagNear = true;
              }
            }
          }

          if (!handledMagNear && !nearestEntry && !curActiveDevice && fppStationTiltState.stationId) {
            const stEntry = itemMeshes.get(fppStationTiltState.stationId);
            const ttRig = stEntry?.mesh.userData.tiltTableRig as TiltTableRigMeta | undefined;
            if (stEntry && stEntry.mesh.visible && ttRig?.consoleAnchor) {
              ttRig.consoleAnchor.getWorldPosition(_tiltConsoleWorld);
              const cdx = _tiltConsoleWorld.x - fpp.posX;
              const cdz = _tiltConsoleWorld.z - fpp.posZ;
              const cDist = Math.hypot(cdx, cdz);
              const cFwdX = -Math.sin(fpp.yaw);
              const cFwdZ = -Math.cos(fpp.yaw);
              const cDot = cDist < 0.25 ? 1 : (cdx * cFwdX + cdz * cFwdZ) / cDist;
              if (cDist <= 1.35 && cDot >= 0.12) {
                const tiltNearKey = `tilt_${fppStationTiltState.stationId}|${fppStationTiltState.isRunning ? 1 : 0}`;
                if (tiltNearKey !== lastFppNearKey) {
                  lastFppNearKey = tiltNearKey;
                  latestRef.current.onFppNearbyDeviceChange?.({
                    instanceId: fppStationTiltState.stationId,
                    catalogId: fppStationTiltState.catalogId,
                    sprite: 'tilt_table',
                    nameEn: fppStationTiltState.nameEn,
                    nameAr: fppStationTiltState.nameAr,
                    canDeploy: false,
                    isActive: fppStationTiltState.isRunning,
                    isAdjustable: false,
                    supportsDistance: false,
                    isStationConsole: true,
                  });
                }
                handledMagNear = true;
              }
            }
          }

          if (!handledMagNear && !nearestEntry && !curActiveDevice && fppStationGymState.stationId) {
            const stEntry = itemMeshes.get(fppStationGymState.stationId);
            const stUd = stEntry?.mesh.userData;
            const gymAnchor =
              (stUd?.tractionRig as TractionTableRigMeta | undefined)?.consoleAnchor ??
              (stUd?.bikeRig as BikeStationRigMeta | undefined)?.consoleAnchor ??
              (stUd?.treadmillRig as TreadmillStationRigMeta | undefined)?.consoleAnchor ??
              (stUd?.parallelBarsRig as ParallelBarsRigMeta | undefined)?.consoleAnchor ??
              (stUd?.wallBarsRig as WallBarsRigMeta | undefined)?.consoleAnchor ??
              (stUd?.pulleyRig as PulleyRigMeta | undefined)?.consoleAnchor ??
              (stUd?.balanceStationRig as BalanceStationRigMeta | undefined)?.consoleAnchor;
            if (stEntry && stEntry.mesh.visible && gymAnchor) {
              gymAnchor.getWorldPosition(_gymConsoleWorld);
              const cdx = _gymConsoleWorld.x - fpp.posX;
              const cdz = _gymConsoleWorld.z - fpp.posZ;
              const cDist = Math.hypot(cdx, cdz);
              const cFwdX = -Math.sin(fpp.yaw);
              const cFwdZ = -Math.cos(fpp.yaw);
              const cDot = cDist < 0.25 ? 1 : (cdx * cFwdX + cdz * cFwdZ) / cDist;
              if (cDist <= 1.65 && cDot >= 0.08) {
                const gymNearKey = `gym_${fppStationGymState.stationId}|${fppStationGymState.isRunning ? 1 : 0}`;
                if (gymNearKey !== lastFppNearKey) {
                  lastFppNearKey = gymNearKey;
                  latestRef.current.onFppNearbyDeviceChange?.({
                    instanceId: fppStationGymState.stationId,
                    catalogId: fppStationGymState.catalogId,
                    sprite: fppStationGymState.sprite,
                    nameEn: fppStationGymState.nameEn,
                    nameAr: fppStationGymState.nameAr,
                    canDeploy: false,
                    isActive: fppStationGymState.isRunning,
                    isAdjustable: false,
                    supportsDistance: false,
                    isStationConsole: true,
                  });
                }
                handledMagNear = true;
              }
            }
          }

          if (!handledMagNear) {
            const nearIsBedActive = Boolean(nearestEntry && nearestEntry.mode === 'placed_bed');
            const nearKey = nearestEntry ? `${nearestEntry.instanceId}|${nearIsBedActive ? 1 : 0}` : '';
            if (nearKey !== lastFppNearKey) {
              lastFppNearKey = nearKey;
              if (nearestEntry) {
                const cap = getFppDeviceCapability(nearestEntry.sprite);
                latestRef.current.onFppNearbyDeviceChange?.({
                  instanceId: nearestEntry.instanceId,
                  catalogId: nearestEntry.catalogId,
                  sprite: nearestEntry.sprite,
                  nameEn: nearestEntry.nameEn,
                  nameAr: nearestEntry.nameAr,
                  canDeploy: cap.canDeploy,
                  isActive: nearIsBedActive,
                  isAdjustable: cap.isAdjustable,
                  supportsDistance: cap.supportsDistance,
                  requiredPosture: cap.requiredPosture,
                });
              } else {
                latestRef.current.onFppNearbyDeviceChange?.(null);
              }
            }
          }
        }

        fppBackdrop.group.visible = true;
        const curBackdropNight = latestRef.current.lightingMode === 'night';
        if (lastBackdropNight !== curBackdropNight) {
          lastBackdropNight = curBackdropNight;
          fppBackdrop.setLightFactor(1, curBackdropNight);
        }
        const handEntryAlpha = THREE.MathUtils.lerp(0.50, 1.0, fpp.entryBlend);

        // Advance clinician probe attach & bedside device mounting timers
        const probeAct = fppProbeActionRef.current;
        let probePressAmt = 0;
        let probeReleaseAmt = 0;
        if (probeAct.setupTimer > 0) {
          probeAct.setupTimer = Math.max(0, probeAct.setupTimer - dt);
        }
        if (probeAct.active) {
          probeAct.elapsed += dt;
          const u = probeAct.elapsed / Math.max(0.01, probeAct.duration);
          if (u >= 0.44 && !probeAct.committed) {
            commitActiveProbeAction();
          }
          if (u >= 1) {
            probeAct.active = false;
          } else {
            // Smooth 3-stage gesture: carry -> skin press/smooth (u ~ 0.28..0.68) -> gentle lift-off (pads/wraps only)
            const pOn = THREE.MathUtils.clamp((u - 0.28) / 0.16, 0, 1);
            const pOff = THREE.MathUtils.clamp((u - 0.68) / 0.28, 0, 1);
            const smoothOff = pOff * pOff * (3 - 2 * pOff);
            const keepHeld = isContinuousHandheldDevice(probeAct.sprite);
            probePressAmt = (pOn * pOn * (3 - 2 * pOn)) * (keepHeld ? 1 : 1 - smoothOff);
            probeReleaseAmt = keepHeld ? 0 : smoothOff;
          }
        }

        const isDraggingProbeNow = Boolean(fppProbeDragRef.current.active);
        const hasSelectedProbeNow = Boolean(
          curActiveDevice &&
            curActiveDevice.placementMode === 'bed' &&
            curActiveDevice.selectedProbeId
        );
        const setupActiveNow = probeAct.setupTimer > 0 && !heldEntry;
        const isPlacingOrAdjusting =
          isDraggingProbeNow ||
          probeAct.active ||
          setupActiveNow ||
          hasSelectedProbeNow ||
          probeReticleHoverActive;
        const holdingHandheldNow = Boolean(holdingHandheldEntry && !heldEntry);
        const activeProbeInteract = isPlacingOrAdjusting || holdingHandheldNow;

        _fppInteractionScratch.velRight = fpp.velRight;
        _fppInteractionScratch.velForward = fpp.velFwd;
        _fppInteractionScratch.yawVel = fpp.yawVel;
        _fppInteractionScratch.pitchVel = fpp.pitchVel;
        _fppInteractionScratch.focusBlend = fpp.focusBlend;
        _fppInteractionScratch.isDraggingProbe = isDraggingProbeNow;
        _fppInteractionScratch.hasSelectedProbe = activeProbeInteract;
        _fppInteractionScratch.consoleTapPulse = fpp.consoleTapPulse;
        _fppInteractionScratch.activeDeviceSprite =
          holdingHandheldNow && !isPlacingOrAdjusting
            ? holdingHandheldEntry!.sprite
            : curActiveDevice?.sprite ?? null;
        _fppInteractionScratch.probePressBlend =
          probeAct.active
            ? probePressAmt
            : holdingHandheldNow && !isPlacingOrAdjusting
              ? holdingHandheldEntry!.isRunning
                ? 0.58
                : 0.25
              : probePressAmt;
        _fppInteractionScratch.probeReleaseBlend =
          probeAct.active && !setupActiveNow ? probeReleaseAmt : 0;
        _fppInteractionScratch.probeActionMode =
          probeAct.active
            ? resolveProbeActionMode(probeAct.sprite)
            : curActiveDevice && (isDraggingProbeNow || hasSelectedProbeNow || probeReticleHoverActive)
              ? resolveProbeActionMode(curActiveDevice.sprite)
              : setupActiveNow
                ? 'setup'
                : holdingHandheldNow
                  ? 'hold_wand'
                  : 'pad';

        if (activeProbeInteract) {
          camera.updateMatrixWorld(false);
          fppBackdrop.group.updateMatrixWorld(false);
          let resolvedGripWorld = false;
          let resolvedAxisWorld = false;
          if (holdingHandheldNow && !isPlacingOrAdjusting && holdingHandheldEntry) {
            const tHold = fppProbeTargetsPool.get(holdingHandheldEntry.instanceId)?.[0];
            if (
              tHold &&
              tHold.gripWorldX !== undefined &&
              tHold.gripWorldY !== undefined &&
              tHold.gripWorldZ !== undefined
            ) {
              _probeHandWorld.set(tHold.gripWorldX, tHold.gripWorldY, tHold.gripWorldZ);
              resolvedGripWorld = true;
              if (
                tHold.gripAxisX !== undefined &&
                tHold.gripAxisY !== undefined &&
                tHold.gripAxisZ !== undefined
              ) {
                _probeAxisWorld.set(tHold.gripAxisX, tHold.gripAxisY, tHold.gripAxisZ);
                resolvedAxisWorld = true;
              }
            } else {
              const a0 = holdingHandheldEntry.probeAnchors[0];
              if (a0?.placed) {
                _probeHandWorld.set(a0.bayX, a0.bayY, a0.bayZ).applyMatrix4(fppBackdrop.group.matrixWorld);
                resolvedGripWorld = true;
              }
            }
          } else if (probeAct.active) {
            const actPool = fppProbeTargetsPool.get(probeAct.instanceId);
            const actTarget = actPool?.find((pt) => pt.id === probeAct.probeId);
            if (
              actTarget &&
              actTarget.gripWorldX !== undefined &&
              actTarget.gripWorldY !== undefined &&
              actTarget.gripWorldZ !== undefined
            ) {
              _probeHandWorld.set(actTarget.gripWorldX, actTarget.gripWorldY, actTarget.gripWorldZ);
              resolvedGripWorld = true;
              if (
                actTarget.gripAxisX !== undefined &&
                actTarget.gripAxisY !== undefined &&
                actTarget.gripAxisZ !== undefined
              ) {
                _probeAxisWorld.set(actTarget.gripAxisX, actTarget.gripAxisY, actTarget.gripAxisZ);
                resolvedAxisWorld = true;
              }
            } else {
              _probeHandWorld.set(probeAct.bayX, probeAct.bayY, probeAct.bayZ).applyMatrix4(fppBackdrop.group.matrixWorld);
              resolvedGripWorld = true;
            }
          } else if (probeReticleHoverActive) {
            const selEq =
              curActiveDevice?.instanceId
                ? fppEquipBayMap.get(curActiveDevice.instanceId)
                : curActiveDevice?.catalogId
                  ? resolveBayEntry(curActiveDevice.catalogId)
                  : undefined;
            const selPool = selEq ? fppProbeTargetsPool.get(selEq.instanceId) : undefined;
            const selTarget = selPool?.find((pt) => pt.id === selEq?.selectedProbeId);
            if (
              selTarget &&
              selTarget.gripWorldX !== undefined &&
              selTarget.gripWorldY !== undefined &&
              selTarget.gripWorldZ !== undefined
            ) {
              _probeHandWorld.set(selTarget.gripWorldX, selTarget.gripWorldY, selTarget.gripWorldZ);
              resolvedGripWorld = true;
              if (
                selTarget.gripAxisX !== undefined &&
                selTarget.gripAxisY !== undefined &&
                selTarget.gripAxisZ !== undefined
              ) {
                _probeAxisWorld.set(selTarget.gripAxisX, selTarget.gripAxisY, selTarget.gripAxisZ);
                resolvedAxisWorld = true;
              }
            } else {
              _probeHandWorld.copy(fppProbeReticleGroup.position).applyMatrix4(fppBackdrop.group.matrixWorld);
              resolvedGripWorld = true;
            }
          } else if (setupActiveNow) {
            _probeHandWorld.set(probeAct.setupBayX, probeAct.setupBayY, probeAct.setupBayZ).applyMatrix4(fppBackdrop.group.matrixWorld);
            resolvedGripWorld = true;
          }
          if (!resolvedGripWorld) {
            _probeHandWorld.set(0.14, bedHeight + 0.34, 0.02).applyMatrix4(fppBackdrop.group.matrixWorld);
          }
          fppProbeAttentionActive = true;
          _fppProbeAttentionWorld.x = _probeHandWorld.x;
          _fppProbeAttentionWorld.y = _probeHandWorld.y;
          _fppProbeAttentionWorld.z = _probeHandWorld.z;
          _probeHandCam.copy(_probeHandWorld).applyMatrix4(camera.matrixWorldInverse);
          _fppInteractionScratch.probeTargetCamX = _probeHandCam.x;
          _fppInteractionScratch.probeTargetCamY = _probeHandCam.y;
          _fppInteractionScratch.probeTargetCamZ = _probeHandCam.z;
          if (resolvedAxisWorld) {
            _probeAxisCam.copy(_probeAxisWorld).transformDirection(camera.matrixWorldInverse);
            _fppInteractionScratch.probeAxisCamX = _probeAxisCam.x;
            _fppInteractionScratch.probeAxisCamY = _probeAxisCam.y;
            _fppInteractionScratch.probeAxisCamZ = _probeAxisCam.z;
          } else {
            _fppInteractionScratch.probeAxisCamX = undefined;
            _fppInteractionScratch.probeAxisCamY = undefined;
            _fppInteractionScratch.probeAxisCamZ = undefined;
          }
        } else {
          fppProbeAttentionActive = false;
        }

        const pChestZ = curPosture === 'standing' ? 0.18 : -0.02;
        const toPtX = -camBayX;
        const toPtZ = pChestZ - camBayZ;
        const distToPt = Math.hypot(toPtX, toPtZ);
        const facingPtDot = distToPt > 0.04 ? (toPtX * fwdBayX + toPtZ * fwdBayZ) / distToPt : 1;
        const handshakeEligible =
          (curPosture === 'sitting' || curPosture === 'standing') &&
          !heldEntry &&
          !curActiveDevice &&
          fpp.handshakeTimer <= 0 &&
          camBayZ > -0.12 &&
          distToPt <= 1.06 &&
          facingPtDot >= 0.45;
        if (handshakeEligible !== lastFppHandshakeReady) {
          lastFppHandshakeReady = handshakeEligible;
          latestRef.current.onFppHandshakeReadyChange?.(handshakeEligible);
        }

        const effectiveHandAlpha =
          activeProbeInteract || fpp.consoleTapPulse > 0.02 || fpp.handshakeBlend > 0.01
            ? handEntryAlpha
            : Math.max(0.28, handEntryAlpha - fpp.focusBlend * 0.55);

        _fppInteractionScratch.handshakeBlend = fpp.handshakeBlend;
        _fppInteractionScratch.handshakeOsc = fpp.handshakeOsc;
        if (curFppId && fpp.handshakeBlend > 0.005) {
          camera.updateMatrixWorld(false);
          const fppPtRig = patientRigs.get(curFppId);
          const rHandBone = fppPtRig?.rig.bones?.['HandR']?.bone;
          if (fppPtRig && rHandBone) {
            _hsHandWorld.setFromMatrixPosition(rHandBone.matrixWorld);
            _hsHandCam.copy(_hsHandWorld).applyMatrix4(camera.matrixWorldInverse);
            _fppInteractionScratch.handshakeTargetCamX = _hsHandCam.x;
            _fppInteractionScratch.handshakeTargetCamY = _hsHandCam.y - 0.015;
            _fppInteractionScratch.handshakeTargetCamZ = _hsHandCam.z + 0.015;
          } else {
            _fppInteractionScratch.handshakeTargetCamX = 0.055;
            _fppInteractionScratch.handshakeTargetCamY = -0.145;
            _fppInteractionScratch.handshakeTargetCamZ = -0.42;
          }
        }

        fppHands.updateMotion(
          effectiveHandAlpha,
          fpp.walkBob,
          tSec,
          Boolean(latestRef.current.speakingPatientId),
          camera.aspect,
          _fppGripScratch,
          _fppInteractionScratch
        );
        if (renderer.shadowMap.enabled) {
          if (shadowsDirty || nowMs - lastShadowUpdateMs >= shadowIntervalMs) {
            renderer.shadowMap.needsUpdate = true;
            lastShadowUpdateMs = nowMs;
            shadowsDirty = false;
          }
        }
        renderer.render(scene, camera);
      } else {
        if (wasPureFpp) {
          lastIsolatedStationId = null;
          lastBackdropNight = null;
          lastFppNearKey = '';
          lastFppHeldKey = '';
          fpp.handshakeTimer = 0;
          fpp.handshakeBlend = 0;
          fpp.handshakeOsc = 0;
          fpp.handshakeSmile = 0;
          fpp.probeLeanBlend = 0;
          fppProbeActionRef.current.active = false;
          fppProbeActionRef.current.setupTimer = 0;
          pushHoverBodyZone(null);
          if (lastFppHandshakeReady) {
            lastFppHandshakeReady = false;
            latestRef.current.onFppHandshakeReadyChange?.(false);
          }
          latestRef.current.onFppNearbyDeviceChange?.(null);
          latestRef.current.onFppHeldDeviceChange?.(null);
          latestRef.current.onFppActiveBedDeviceChange?.(null);
          worldLayer.visible = true;
          itemsLayer.visible = true;
          for (const entry of itemMeshes.values()) {
            entry.mesh.visible = true;
          }
          draftLayer.visible = true;
          lightsLayer.visible = wasNightActive;
          fppBackdrop.group.visible = false;
          fppBackdrop.setLightFactor(0, false);
          fppHands.updateMotion(0, 0, tSec, false, camera.aspect);
          cs.curX = cs.targetX;
          cs.curZ = cs.targetZ;
          sunLight.visible = true;
          atmoDirty = true;
          shadowsDirty = true;
        }

        const liveAspect = containerW / Math.max(1, containerH);
        const ik = isoKeysRef.current;
        const isoMoveX = (ik.d ? 1 : 0) - (ik.a ? 1 : 0);
        const isoMoveZ = (ik.w ? 1 : 0) - (ik.s ? 1 : 0);
        if (isoMoveX !== 0 || isoMoveZ !== 0) {
          const iMag = Math.hypot(isoMoveX, isoMoveZ);
          const nx = isoMoveX / iMag;
          const nz = isoMoveZ / iMag;
          const fwdX = -Math.sin(cs.curYaw);
          const fwdZ = -Math.cos(cs.curYaw);
          const rightX = Math.cos(cs.curYaw);
          const rightZ = -Math.sin(cs.curYaw);
          const keyPanSpeed = ((ik.shift ? 18 : 11.5) * dt) / Math.max(0.66, cs.curZoom);
          const clamped = clampPanToView(
            cs.targetX + (rightX * nx + fwdX * nz) * keyPanSpeed,
            cs.targetZ + (rightZ * nx + fwdZ * nz) * keyPanSpeed,
            cs.targetZoom,
            cs.curYaw,
            liveAspect
          );
          cs.targetX = clamped.x;
          cs.targetZ = clamped.z;
          cs.panVelX = 0;
          cs.panVelZ = 0;
        } else if (Math.abs(cs.panVelX) > 0.005 || Math.abs(cs.panVelZ) > 0.005) {
          const clamped = clampPanToView(
            cs.targetX + cs.panVelX * dt,
            cs.targetZ + cs.panVelZ * dt,
            cs.targetZoom,
            cs.curYaw,
            liveAspect
          );
          cs.targetX = clamped.x;
          cs.targetZ = clamped.z;
          cs.panVelX = THREE.MathUtils.damp(cs.panVelX, 0, 6.5, dt);
          cs.panVelZ = THREE.MathUtils.damp(cs.panVelZ, 0, 6.5, dt);
        } else {
          cs.panVelX = 0;
          cs.panVelZ = 0;
        }
        if (ik.plus || ik.minus) {
          const prevZoom = cs.targetZoom;
          const nextZoom = Math.max(
            MIN_ZOOM,
            Math.min(MAX_ZOOM, prevZoom * Math.exp(((ik.plus ? 1 : 0) - (ik.minus ? 1 : 0)) * 1.1 * dt))
          );
          cs.targetZoom = nextZoom;
        }
        const tClamped = clampPanToView(cs.targetX, cs.targetZ, cs.targetZoom, cs.curYaw, liveAspect);
        cs.targetX = tClamped.x;
        cs.targetZ = tClamped.z;
        cs.curX = THREE.MathUtils.damp(cs.curX, cs.targetX, 11.5, dt);
        cs.curZ = THREE.MathUtils.damp(cs.curZ, cs.targetZ, 11.5, dt);
        cs.curZoom = THREE.MathUtils.damp(cs.curZoom, cs.targetZoom, 14, dt);
        cs.curYaw = THREE.MathUtils.damp(cs.curYaw, cs.targetYaw, 8.5, dt);
        // Guarantee damped camera position stays inside the exact same boundary across zoom levels
        const cClamped = clampPanToView(cs.curX, cs.curZ, cs.curZoom, cs.curYaw, liveAspect);
        cs.curX = cClamped.x;
        cs.curZ = cClamped.z;
        updateCameraTransform();

        worldLayer.visible = true;
        itemsLayer.visible = true;
        draftLayer.visible = true;
        lightsLayer.visible = wasNightActive;
        fppBackdrop.group.visible = false;

        const effectiveLodZoom = cs.curZoom;
        if (worldHandle) {
          if (effectiveLodZoom >= 0.85) {
            textures.waterNormal.offset.x = (tSec * 0.045) % 1;
            textures.waterNormal.offset.y = (tSec * 0.032) % 1;
          }
          worldHandle.setZoomLod(effectiveLodZoom);
        }
        if (animatedFountains.length > 0 && effectiveLodZoom >= 0.85) {
          for (let fi = 0; fi < animatedFountains.length; fi++) {
            const f = animatedFountains[fi];
            const shimmer = 0.92 + 0.1 * Math.sin(tSec * 8.5 + fi);
            for (let ai = 0; ai < f.arcs.length; ai++) {
              const s = shimmer + 0.06 * Math.sin(tSec * 12 + ai * 1.4);
              f.arcs[ai].scale.set(s, 1, s);
            }
            for (let ri = 0; ri < f.ripples.length; ri++) {
              const phase = (tSec * 0.56 + ri * 0.5 + fi * 0.17) % 1;
              const ringScale = 0.72 + phase * 1.9;
              const rMesh = f.ripples[ri];
              rMesh.scale.set(ringScale, ringScale, 1);
              (rMesh.material as THREE.MeshBasicMaterial).opacity = 0.36 * (1 - phase);
            }
          }
        }
        overviewWindFlip = !overviewWindFlip;
        if (effectiveLodZoom >= 0.88 || overviewWindFlip) {
          updateFoliageWindTime(textures, tSec);
        }

        const showItemMicro = effectiveLodZoom >= 0.5;
        if (showItemMicro !== lastShowItemMicro) {
          lastShowItemMicro = showItemMicro;
          itemsLayer.traverse((obj) => {
            if (obj.userData.lodMicro) {
              obj.visible = showItemMicro;
            }
          });
        }

        if (hasPlacedDisplayKiosk || hasDraftDisplayKiosk) {
          textures.updateReceptionScreen(tSec);
        }
        const curQuality = latestRef.current.graphicsQuality || 'balanced';
        if (curQuality !== lastGraphicsQuality) {
          lastGraphicsQuality = curQuality;
          renderer.setPixelRatio(getTargetDpr(containerW, containerH));
          renderer.setSize(containerW, containerH);
        }
        const curMonumentTitle = latestRef.current.monumentTitle || 'عيادة د. demo';
        if (curMonumentTitle !== lastAppliedMonumentTitle) {
          lastAppliedMonumentTitle = curMonumentTitle;
          textures.updateMonumentTitle(curMonumentTitle);
        }

        syncAndAnimateActors(tSec, dt, null);

        // Render any devices deployed beside patients in normal 2.5D clinic view and hide their idle clinic slots
        deployedInstanceIdsScratch.clear();
        activeDeployedKeysScratch.clear();
        const clinicPatients = latestRef.current.patients;
        const clinicItems = latestRef.current.placedItems;
        const clinicCatMap = latestRef.current.catalogMap;

        for (let pi = 0; pi < clinicPatients.length; pi++) {
          const p = clinicPatients[pi];
          if (p.state === 'treated_leaving' || !p.attachedDevices || p.attachedDevices.length === 0) {
            continue;
          }
          for (let di = 0; di < p.attachedDevices.length; di++) {
            deployedInstanceIdsScratch.add(p.attachedDevices[di].instanceId);
          }
          if (
            p.state !== 'ready_for_exam' &&
            p.state !== 'in_exam' &&
            p.state !== 'in_treatment'
          ) {
            continue;
          }

          const pRig = patientRigs.get(p.id);
          const station = p.assignedStationId
            ? placedItemByIdScratch.get(p.assignedStationId)
            : undefined;
          const stCat = station ? clinicCatMap.get(station.catalogId) : undefined;
          const stSpr = stCat?.sprite;
          const isBedSt = Boolean(
            station &&
              stCat &&
              (stSpr === 'treatment_bed' ||
                stSpr === 'traction_table' ||
                stSpr === 'magnetotherapy' ||
                stSpr === 'tilt_table' ||
                stSpr === 'exercise_mat')
          );

          let bx = pRig ? pRig.visX : p.gridX + 0.5;
          let bz = pRig ? pRig.visZ : p.gridY + 0.5;
          let bFacing = pRig ? pRig.facingRad : 0;
          let bEdgeSign: 1 | -1 = (pRig?.bedEdgeSign ?? 1) as 1 | -1;

          if (isBedSt && station && stCat && stSpr) {
            if (
              pRig &&
              pRig.lastBedStationId === station.instanceId &&
              pRig.lastBedEdgeX !== undefined &&
              pRig.lastBedEdgeZ !== undefined &&
              pRig.lastBedEdgeFacing !== undefined
            ) {
              bx = pRig.lastBedEdgeX;
              bz = pRig.lastBedEdgeZ;
              bFacing = pRig.lastBedEdgeFacing;
            } else {
              const { obstacles: boxes } = getWalkerObstacles(
                latestRef.current.rooms,
                clinicItems,
                latestRef.current.removedTreeIds
              );
              const bp = getTreatmentBedPose(
                station,
                stSpr,
                stCat.width,
                stCat.depth,
                boxes,
                bx,
                bz
              );
              bx = bp.edgeX;
              bz = bp.edgeZ;
              bFacing = bp.edgeFacing;
              bEdgeSign = bp.edgeSign;
            }
          }

          const bSurfPt = getSurfaceElevation(bx, bz);
          const cosF = Math.cos(bFacing);
          const sinF = Math.sin(bFacing);
          const headSign = -bEdgeSign;
          const bedHeight = stSpr === 'exercise_mat' ? 0.066 : 0.52;
          const posture: FppPatientPosture =
            p.sessionPosture ?? (p.state === 'in_treatment' ? 'supine' : 'sitting');

          for (let di = 0; di < p.attachedDevices.length; di++) {
            const dev = p.attachedDevices[di];
            if (!placedItemByIdScratch.has(dev.instanceId)) continue;
            const depKey = `${p.id}_${dev.instanceId}`;
            activeDeployedKeysScratch.add(depKey);

            let dEntry = deployedClinicEquipMap.get(depKey);
            if (!dEntry || dEntry.sprite !== dev.sprite) {
              if (dEntry) {
                deployedClinicEquipLayer.remove(dEntry.handle.group);
                dEntry.handle.dispose();
              }
              const handle = createFppEquipment3D(dev.sprite, textures, {
                enableShadows: !isSoftwareGl,
              });
              handle.group.userData.deployedPatientId = p.id;
              handle.group.userData.instanceId = dev.instanceId;
              deployedClinicEquipLayer.add(handle.group);
              dEntry = {
                key: depKey,
                handle,
                activeBlend: dev.isRunning ? 1 : 0,
                sprite: dev.sprite,
              };
              deployedClinicEquipMap.set(depKey, dEntry);
            }

            const wx = bx + cosF * dev.placedX + sinF * dev.placedZ;
            const wz = bz - sinF * dev.placedX + cosF * dev.placedZ;
            const wy = bSurfPt.floorY + dev.placedY;
            dEntry.handle.group.position.set(wx, wy, wz);
            dEntry.handle.group.rotation.set(0, bFacing + dev.placedRotY, 0);
            if (dev.isRunning || dEntry.activeBlend > 0.02) {
              actorsOrEquipMoving = true;
            }

            const aimLocal = computeFppTargetZoneInBay(
              dev.region,
              dev.side,
              posture,
              headSign,
              bedHeight
            );
            if (dev.sprite === 'infrared_lamp' && typeof dev.irLateralOffset === 'number') {
              aimLocal.ax += dev.irLateralOffset;
            }
            const aimWorldX = bx + cosF * aimLocal.ax + sinF * aimLocal.az;
            const aimWorldY = bSurfPt.floorY + aimLocal.ay;
            const aimWorldZ = bz - sinF * aimLocal.ax + cosF * aimLocal.az;

            let clinicProbeTargets: FppProbeWorldTarget[] | undefined;
            if (dev.probeAnchors && dev.probeAnchors.length > 0) {
              let cPool = clinicProbeTargetsPool.get(depKey);
              if (!cPool || cPool.length !== dev.probeAnchors.length) {
                cPool = dev.probeAnchors.map((a) => ({
                  id: a.id,
                  placed: a.placed,
                  worldX: 0,
                  worldY: 0,
                  worldZ: 0,
                  wnx: 0,
                  wny: 1,
                  wnz: 0,
                  selected: false,
                }));
                clinicProbeTargetsPool.set(depKey, cPool);
              }
              let pRigMatrixUpdated = false;
              for (let ai = 0; ai < dev.probeAnchors.length; ai++) {
                const a = dev.probeAnchors[ai];
                const t = cPool[ai];
                t.id = a.id;
                t.placed = a.placed;
                t.selected = false;
                if (a.placed) {
                  const boneObj =
                    a.boneName && pRig?.rig.bones?.[a.boneName]?.bone
                      ? pRig.rig.bones[a.boneName].bone
                      : undefined;
                  if (
                    boneObj &&
                    a.blx !== undefined &&
                    a.bly !== undefined &&
                    a.blz !== undefined
                  ) {
                    if (!pRigMatrixUpdated && pRig) {
                      pRig.rig.root.updateMatrixWorld(true);
                      pRigMatrixUpdated = true;
                    }
                    _probePosWorld.set(a.blx, a.bly, a.blz).applyMatrix4(boneObj.matrixWorld);
                    _boneNrmMatTmp.getNormalMatrix(boneObj.matrixWorld);
                    _probeNrmBay
                      .set(a.bnx ?? 0, a.bny ?? 1, a.bnz ?? 0)
                      .applyMatrix3(_boneNrmMatTmp)
                      .normalize();
                    t.worldX = _probePosWorld.x;
                    t.worldY = _probePosWorld.y;
                    t.worldZ = _probePosWorld.z;
                    t.wnx = _probeNrmBay.x;
                    t.wny = _probeNrmBay.y;
                    t.wnz = _probeNrmBay.z;
                  } else {
                    const enx = a.nx ?? 0;
                    const eny = a.ny ?? 1;
                    const enz = a.nz ?? 0;
                    t.worldX = bx + cosF * a.bayX + sinF * a.bayZ;
                    t.worldY = bSurfPt.floorY + a.bayY;
                    t.worldZ = bz - sinF * a.bayX + cosF * a.bayZ;
                    t.wnx = cosF * enx + sinF * enz;
                    t.wny = eny;
                    t.wnz = -sinF * enx + cosF * enz;
                  }
                }
              }
              clinicProbeTargets = cPool;
            }

            dEntry.activeBlend = THREE.MathUtils.damp(
              dEntry.activeBlend,
              dev.isRunning ? 1 : 0,
              8.5,
              dt
            );
            dEntry.handle.updateMotion({
              activeBlend: dEntry.activeBlend,
              onBedBlend: 1,
              timeSec: tSec,
              aimWorldX,
              aimWorldY,
              aimWorldZ,
              bedHeight,
              closeRange: dev.closeRange,
              isRunning: dev.isRunning,
              irIntensity: dev.irIntensity,
              irHeightOffset: dev.irHeightOffset,
              irLateralOffset: dev.irLateralOffset,
              irDistance: dev.irDistance,
              deviceParams: dev.deviceParams,
              probeWorldTargets: clinicProbeTargets,
            });
          }
        }

        for (const [depKey, dEntry] of deployedClinicEquipMap.entries()) {
          if (!activeDeployedKeysScratch.has(depKey)) {
            deployedClinicEquipLayer.remove(dEntry.handle.group);
            dEntry.handle.dispose();
            deployedClinicEquipMap.delete(depKey);
            clinicProbeTargetsPool.delete(depKey);
          }
        }
        deployedClinicEquipLayer.visible = deployedClinicEquipMap.size > 0;

        for (const [itemId, itemEntry] of itemMeshes.entries()) {
          const shouldHide = deployedInstanceIdsScratch.has(itemId);
          if (itemEntry.mesh.visible === shouldHide) {
            itemEntry.mesh.visible = !shouldHide;
          }
        }

        updateAtmosphereAndLights(tSec, dt);

        // Velocity- & proximity-driven clinic doors (manual push interior doors + automatic entrance doors)
        if (worldHandle) {
          doorActorsScratch.length = 0;
          for (const entry of patientRigs.values()) {
            pushDoorActor(entry.visX, entry.visZ, entry.vx, entry.vz, entry.walkBlend > 0.15 && entry.sitBlend < 0.4);
          }
          for (const entry of staffRigs.values()) {
            pushDoorActor(entry.visX, entry.visZ, entry.vx, entry.vz, entry.walkBlend > 0.15 && entry.sitBlend < 0.4);
          }
          const unlockedSet = getUnlockedRoomsSet(latestRef.current.rooms);
          updateDoors3D(worldHandle.doors, doorActorsScratch, unlockedSet, dt);
          worldHandle.updateExterior?.(tSec, nightBlend);
        }

        if (renderer.shadowMap.enabled) {
          const isoShadowCadence = effectiveLodZoom < 0.82 ? Math.max(shadowIntervalMs, 180) : shadowIntervalMs;
          if (shadowsDirty || (actorsOrEquipMoving && nowMs - lastShadowUpdateMs >= isoShadowCadence)) {
            renderer.shadowMap.needsUpdate = true;
            lastShadowUpdateMs = nowMs;
            shadowsDirty = false;
          }
        }
        renderer.render(scene, camera);
        drawOverlayBadges();
      }

      wasPureFpp = isPureFpp;

      if (!sceneReadyEmitted && sceneAssetsInitialized) {
        postInitFrames += 1;
        if (postInitFrames >= 2) {
          sceneReadyEmitted = true;
          latestRef.current.onSceneReady?.();
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    updateCameraTransform();
    tick();

    return () => {
      disposed = true;
      soundFx.stopAllDevices();
      unsubGlb();
      unsubAssetLoaded();
      if (initStepRafId) cancelAnimationFrame(initStepRafId);
      if (hiddenTimerId) clearTimeout(hiddenTimerId);
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      sceneHooksRef.current = null;

      if (worldHandle) worldHandle.dispose();
      for (const entry of itemMeshes.values()) disposeObject3D(entry.mesh);
      itemMeshes.clear();
      if (draftGhost) disposeObject3D(draftGhost);
      draftPadMesh.geometry.dispose();
      draftPadMat.dispose();
      for (const entry of patientRigs.values()) disposeHumanoid3D(entry.rig);
      patientRigs.clear();
      for (const entry of staffRigs.values()) disposeHumanoid3D(entry.rig);
      staffRigs.clear();

      for (const eq of fppEquipBayMap.values()) eq.handle.dispose();
      fppEquipBayMap.clear();
      for (const dEntry of deployedClinicEquipMap.values()) dEntry.handle.dispose();
      deployedClinicEquipMap.clear();
      clinicProbeTargetsPool.clear();
      deployedInstanceIdsScratch.clear();
      activeDeployedKeysScratch.clear();
      doorActorsScratch.length = 0;
      fppDropRingGeom.dispose();
      fppDropRingMat.dispose();
      fppDropDiscGeom.dispose();
      fppDropDiscMat.dispose();
      if (fppCommandRef) fppCommandRef.current = null;
      if (transportApiRef) transportApiRef.current = null;
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      document.removeEventListener('visibilitychange', handlePageResume);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageResume);
      window.removeEventListener('focus', handlePageResume);
      fppBackdrop.dispose();
      fppHands.dispose();
      camera.remove(fppHands.group);
      envTarget?.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const removedTreeKey = (removedTreeIds || []).join(',');
  useEffect(() => {
    sceneHooksRef.current?.rebuildWorld(rooms, removedTreeIds);
  }, [rooms, removedTreeKey]);

  useEffect(() => {
    sceneHooksRef.current?.updateFppHandsAppearance?.(playerProfile);
  }, [playerProfile]);

  useEffect(() => {
    sceneHooksRef.current?.syncItems(placedItems, placementDraft?.movingInstanceId);
  }, [placedItems, placementDraft?.movingInstanceId]);

  useEffect(() => {
    sceneHooksRef.current?.syncDraft(placementDraft);
  }, [placementDraft]);

  useEffect(() => {
    if (!placementDraft && !editMode) {
      hoveredEditItemIdRef.current = null;
      if (pointerSurfaceRef.current) {
        pointerSurfaceRef.current.style.cursor = 'default';
      }
    }
  }, [placementDraft, editMode]);

  useEffect(() => {
    if (!placementDraft) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'r' || e.key === 'R') {
        if (placementDraft.catalogItem.fixedRotation === undefined) {
          e.preventDefault();
          onRotatePlacement();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancelPlacement();
      } else if (e.key === 'Enter') {
        if (isPlacementValid(placementDraft.hoverX, placementDraft.hoverY, placementDraft)) {
          e.preventDefault();
          onConfirmPlacement(placementDraft.hoverX, placementDraft.hoverY, placementDraft.rotation);
        }
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        placementDraft.movingInstanceId &&
        onSellMovingDraft
      ) {
        e.preventDefault();
        onSellMovingDraft(placementDraft.movingInstanceId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    placementDraft,
    onRotatePlacement,
    onCancelPlacement,
    onConfirmPlacement,
    onSellMovingDraft,
  ]);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    draggingDraft: boolean;
    pendingDragItem: PlacedItem | null;
    startX: number;
    startY: number;
    camStartX: number;
    camStartZ: number;
    hasGrabOffset: boolean;
    grabOffX: number;
    grabOffZ: number;
  }>({
    active: false,
    moved: false,
    draggingDraft: false,
    pendingDragItem: null,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartZ: 0,
    hasGrabOffset: false,
    grabOffX: 0,
    grabOffZ: 0,
  });
  const longPressTimerRef = useRef<number | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    dist: number;
    startZoom: number;
    midX: number;
    midY: number;
    anchorWorldX: number;
    anchorWorldZ: number;
    startCamX: number;
    startCamZ: number;
  } | null>(null);
  const panVelocityRef = useRef({ lastX: 0, lastY: 0, lastT: 0, vx: 0, vz: 0 });
  const hoverRafRef = useRef<number | null>(null);
  const pendingHoverRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = null;
      }
    };
  }, []);

  const findHitItemAt = (gx: number, gy: number): PlacedItem | undefined =>
    placedItems.find((item) => {
      const cat = catalogMap.get(item.catalogId);
      if (!cat) return false;
      const ew = item.rotation % 2 === 0 ? cat.width : cat.depth;
      const ed = item.rotation % 2 === 0 ? cat.depth : cat.width;
      return gx >= item.gridX && gx < item.gridX + ew && gy >= item.gridY && gy < item.gridY + ed;
    });

  const resolveDraftTarget = (
    clientX: number,
    clientY: number,
    rawX: number,
    rawZ: number,
    _gx: number,
    _gy: number,
    draft: PlacementDraft,
    useGrabOffset = false,
    grabOffX = 0,
    grabOffZ = 0
  ): { gx: number; gy: number; rotation: 0 | 1 | 2 | 3 } => {
    if (draft.catalogItem.isWallDecor) {
      const wallSlot = sceneHooksRef.current?.screenToWallSlot(clientX, clientY, draft.rotation);
      if (wallSlot) return wallSlot;
      if (!useGrabOffset) {
        const snapped = snapToNearestValidWallSlot(rawX, rawZ, draft.rotation, rooms);
        if (snapped) {
          const dSq = (snapped.gx + 0.5 - rawX) ** 2 + (snapped.gy + 0.5 - rawZ) ** 2;
          if (dSq <= 6.76) return snapped;
        }
      }
      return { gx: draft.hoverX, gy: draft.hoverY, rotation: draft.rotation };
    }
    const effW = draft.rotation % 2 === 0 ? draft.catalogItem.width : draft.catalogItem.depth;
    const effD = draft.rotation % 2 === 0 ? draft.catalogItem.depth : draft.catalogItem.width;
    const targetGx = useGrabOffset ? snapFine(rawX - grabOffX) : snapFine(rawX - effW / 2);
    const targetGy = useGrabOffset ? snapFine(rawZ - grabOffZ) : snapFine(rawZ - effD / 2);
    if (draft.catalogItem.isSolarPanel || draft.catalogItem.id === 'solar_panel') {
      const clamped = clampToSolarZone(targetGx, targetGy, effW, effD);
      return { gx: snapFine(clamped.gx), gy: snapFine(clamped.gy), rotation: draft.rotation };
    }
    return { gx: targetGx, gy: targetGy, rotation: draft.rotation };
  };

  const handleTap = (clientX: number, clientY: number) => {
    const hooks = sceneHooksRef.current;
    if (!hooks) return;
    const { gx, gy, rawX, rawZ } = hooks.screenToGrid(clientX, clientY);

    if (placementDraft) {
      const resolved = resolveDraftTarget(clientX, clientY, rawX, rawZ, gx, gy, placementDraft);
      const isSameSlot =
        resolved.gx === placementDraft.hoverX &&
        resolved.gy === placementDraft.hoverY &&
        resolved.rotation === placementDraft.rotation;

      const nextDraft = {
        ...placementDraft,
        hoverX: resolved.gx,
        hoverY: resolved.gy,
        rotation: resolved.rotation,
      };
      const nextValid = isPlacementValid(resolved.gx, resolved.gy, nextDraft);

      // 1-tap switching between placed items while rearranging ONLY when actually tapping another item's tile (not an open valid target tile!)
      const tappedOnActiveGhost = hooks.hitTestDraftGhost(clientX, clientY);
      if (editMode && !tappedOnActiveGhost && onSwitchEditingItem) {
        const footprintHit = findHitItemAt(rawX, rawZ);
        const visualHit = hooks.hitTestPlacedItem(clientX, clientY);
        const otherHit = footprintHit || (!nextValid ? visualHit : undefined);
        if (otherHit && otherHit.instanceId !== placementDraft.movingInstanceId) {
          const curValid = isPlacementValid(
            placementDraft.hoverX,
            placementDraft.hoverY,
            placementDraft
          );
          onSwitchEditingItem(otherHit, curValid);
          return;
        }
      }

      if (tappedOnActiveGhost || isSameSlot) {
        if (nextValid) {
          onConfirmPlacement(resolved.gx, resolved.gy, resolved.rotation);
        }
      } else {
        // Move preview cleanly to tapped exact coordinates without forcing tile snaps
        onUpdatePlacementHover(resolved.gx, resolved.gy, resolved.rotation);
      }
      return;
    }

    const directPatient = hooks.hitTestPatient(clientX, clientY);
    if (directPatient) {
      onTapPatient(directPatient);
      return;
    }

    const deployedHit = hooks.hitTestDeployedPatient(clientX, clientY);
    if (deployedHit) {
      if (editMode && deployedHit.item) {
        onTapPlacedItem(deployedHit.item);
        return;
      }
      onTapPatient(deployedHit.patient);
      return;
    }

    const treeHit = hooks.hitTestWorldTreeDetail(clientX, clientY);
    const itemHit = hooks.hitTestPlacedItemDetail(clientX, clientY);
    const lockedRoomHit = hooks.hitTestLockedRoomDetail(clientX, clientY);
    const groundDistSq = hooks.getRayGroundDistSq(rawX, rawZ);

    const tappedRoom =
      lockedRoomHit?.room ||
      rooms.find((r) => gx >= r.minX && gx <= r.maxX && gy >= r.minY && gy <= r.maxY);

    if (treeHit) {
      const lockedDistSq = lockedRoomHit
        ? lockedRoomHit.distSq
        : tappedRoom && !tappedRoom.unlocked
          ? groundDistSq
          : Infinity;
      const itemDistSq = itemHit ? itemHit.distSq : Infinity;
      if (treeHit.distSq <= itemDistSq + 0.35 && treeHit.distSq <= lockedDistSq + 0.35) {
        onTapWorldTree?.(treeHit.tree);
        return;
      }
    }

    if (tappedRoom && !tappedRoom.unlocked) {
      onTapLockedRoom(tappedRoom);
      return;
    }

    const hitItemEarly = itemHit?.item || null;
    if (!editMode && hitItemEarly) {
      const hitCat = catalogMap.get(hitItemEarly.catalogId);
      const hasHallWaiter =
        Boolean(latestRef.current.selectedTreatmentWaitPatientId) ||
        patients.some(
          (p) => p.state === 'waiting_in_treatment' || p.state === 'walking_to_treatment_wait'
        );
      if (
        hasHallWaiter &&
        hitCat?.isTreatmentStation &&
        !patients.some(
          (p) => p.state !== 'treated_leaving' && p.assignedStationId === hitItemEarly.instanceId
        )
      ) {
        onInspectItem?.(hitItemEarly);
        return;
      }
    }

    let nearPatient: PatientEntity | null = null;
    let bestDist = 1.05;
    for (const p of patients) {
      const d = Math.hypot(p.gridX + 0.5 - rawX, p.gridY + 0.5 - rawZ);
      if (d < bestDist) {
        bestDist = d;
        nearPatient = p;
      }
    }
    if (nearPatient) {
      onTapPatient(nearPatient);
      return;
    }

    const hitItem = hitItemEarly || findHitItemAt(rawX, rawZ);

    if (editMode) {
      if (hitItem) {
        onTapPlacedItem(hitItem);
        return;
      }
      if (treeHit) {
        onTapWorldTree?.(treeHit.tree);
      }
      return;
    }

    if (hitItem && hitItem.catalogId === 'reception_desk') {
      onTapReceptionDesk?.();
    } else if (hitItem) {
      onInspectItem?.(hitItem);
    } else if (treeHit) {
      onTapWorldTree?.(treeHit.tree);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (firstPersonPatientId) {
      if (
        e.button === 2 &&
        viewport.isKeyboardMouseActive &&
        !latestRef.current.fppActiveDevice?.hasScreen
      ) {
        e.preventDefault();
        const el = pointerSurfaceRef.current;
        if (el) {
          if (document.pointerLockElement === el) {
            try {
              document.exitPointerLock();
            } catch {
              // Ignore
            }
          } else {
            try {
              const res = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
              if (res && typeof res.catch === 'function') {
                res.catch(() => {});
              }
            } catch {
              // Ignore
            }
          }
        }
        return;
      }

      const lockedNow = Boolean(
        pointerSurfaceRef.current && document.pointerLockElement === pointerSurfaceRef.current
      );
      const tapX = lockedNow ? window.innerWidth / 2 : e.clientX;
      const tapY = lockedNow ? window.innerHeight / 2 : e.clientY;

      clearLongPress();
      pointersRef.current.set(e.pointerId, { x: tapX, y: tapY });
      if (pointersRef.current.size === 1) {
        if (!lockedNow) {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic pointer events
          }
        }
        if (sceneHooksRef.current?.startFppProbeDrag(tapX, tapY)) {
          if (pointerSurfaceRef.current) {
            pointerSurfaceRef.current.style.cursor = 'grabbing';
          }
          return;
        }
        fppLastPointerRef.current = { x: e.clientX, y: e.clientY };
        dragRef.current = {
          active: true,
          moved: false,
          draggingDraft: false,
          pendingDragItem: null,
          startX: e.clientX,
          startY: e.clientY,
          camStartX: fppCamRef.current.targetYawOffset,
          camStartZ: fppCamRef.current.targetPitch,
          hasGrabOffset: false,
          grabOffX: 0,
          grabOffZ: 0,
        };
      } else {
        dragRef.current.active = false;
      }
      return;
    }
    clearLongPress();
    if (hoverRafRef.current !== null) {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
    pendingHoverRef.current = null;
    camStateRef.current.panVelX = 0;
    camStateRef.current.panVelZ = 0;
    panVelocityRef.current = {
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: performance.now(),
      vx: 0,
      vz: 0,
    };
    liveDragDraftRef.current = null;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      const curHooks = sceneHooksRef.current;
      const midWorld = curHooks
        ? curHooks.screenToGrid(midX, midY)
        : { rawX: camStateRef.current.targetX, rawZ: camStateRef.current.targetZ };
      pinchRef.current = {
        dist: Math.max(10, dist),
        startZoom: camStateRef.current.targetZoom,
        midX,
        midY,
        anchorWorldX: midWorld.rawX,
        anchorWorldZ: midWorld.rawZ,
        startCamX: camStateRef.current.targetX,
        startCamZ: camStateRef.current.targetZ,
      };
      dragRef.current.active = false;
      dragRef.current.draggingDraft = false;
      dragRef.current.pendingDragItem = null;
      dragRef.current.moved = true;
      dragRef.current.hasGrabOffset = false;
      draggingDraftActiveRef.current = false;
      return;
    }

    const hooks = sceneHooksRef.current;
    const isCameraMouseButton = e.pointerType === 'mouse' && (e.button === 1 || e.button === 2);
    let grabbingDraft = false;
    let pendingDragItem: PlacedItem | null = null;
    let hasGrabOffset = false;
    let grabOffX = 0;
    let grabOffZ = 0;

    if (isCameraMouseButton) {
      if (pointerSurfaceRef.current) {
        pointerSurfaceRef.current.style.cursor = 'grabbing';
      }
    } else if (placementDraft && hooks) {
      const { rawX, rawZ } = hooks.screenToGrid(e.clientX, e.clientY);
      const effW = placementDraft.rotation % 2 === 0 ? placementDraft.catalogItem.width : placementDraft.catalogItem.depth;
      const effD = placementDraft.rotation % 2 === 0 ? placementDraft.catalogItem.depth : placementDraft.catalogItem.width;
      const wallSlotHit = placementDraft.catalogItem.isWallDecor
        ? hooks.screenToWallSlot(e.clientX, e.clientY, placementDraft.rotation)
        : null;
      if (
        hooks.hitTestDraftGhost(e.clientX, e.clientY) ||
        (wallSlotHit &&
          Math.abs(wallSlotHit.gx - placementDraft.hoverX) < 0.65 &&
          Math.abs(wallSlotHit.gy - placementDraft.hoverY) < 0.65 &&
          wallSlotHit.rotation === placementDraft.rotation) ||
        (!placementDraft.catalogItem.isWallDecor &&
          rawX >= placementDraft.hoverX - 0.35 &&
          rawX <= placementDraft.hoverX + effW + 0.35 &&
          rawZ >= placementDraft.hoverY - 0.35 &&
          rawZ <= placementDraft.hoverY + effD + 0.35)
      ) {
        grabbingDraft = true;
        draggingDraftActiveRef.current = true;
        hasGrabOffset = true;
        grabOffX = rawX - placementDraft.hoverX;
        grabOffZ = rawZ - placementDraft.hoverY;
        if (pointerSurfaceRef.current) {
          pointerSurfaceRef.current.style.cursor = 'grabbing';
        }
      }
    } else if (!placementDraft && hooks) {
      const { rawX, rawZ } = hooks.screenToGrid(e.clientX, e.clientY);
      const hitItem = hooks.hitTestPlacedItem(e.clientX, e.clientY) || findHitItemAt(rawX, rawZ);
      if (hitItem && editMode) {
        pendingDragItem = hitItem;
        hasGrabOffset = true;
        grabOffX = rawX - hitItem.gridX;
        grabOffZ = rawZ - hitItem.gridY;
      }
    }

    dragRef.current = {
      active: true,
      moved: isCameraMouseButton,
      draggingDraft: grabbingDraft,
      pendingDragItem,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: camStateRef.current.targetX,
      camStartZ: camStateRef.current.targetZ,
      hasGrabOffset,
      grabOffX,
      grabOffZ,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (firstPersonPatientId) {
      if (document.pointerLockElement === pointerSurfaceRef.current) {
        return;
      }
      if (fppProbeDragRef.current.active) {
        sceneHooksRef.current?.moveFppProbeDrag(e.clientX, e.clientY);
        return;
      }
      if (!dragRef.current.active) {
        if (sceneHooksRef.current) {
          pendingHoverRef.current = { x: e.clientX, y: e.clientY };
          if (hoverRafRef.current === null) {
            hoverRafRef.current = requestAnimationFrame(() => {
              hoverRafRef.current = null;
              const pos = pendingHoverRef.current;
              if (pos && !fppProbeDragRef.current.active && !dragRef.current.active) {
                sceneHooksRef.current?.hoverFppProbePlacement(pos.x, pos.y);
              }
            });
          }
        }
        return;
      }
      const ddx = e.clientX - fppLastPointerRef.current.x;
      const ddy = e.clientY - fppLastPointerRef.current.y;
      fppLastPointerRef.current = { x: e.clientX, y: e.clientY };
      if (Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY) > 4) {
        dragRef.current.moved = true;
      }
      if (fppCamRef.current.focusBlend > 0.35) {
        fppCamRef.current.focusTargetOrbitYaw = THREE.MathUtils.clamp(
          fppCamRef.current.focusTargetOrbitYaw - ddx * 0.0044,
          -1.45,
          1.45
        );
        fppCamRef.current.focusTargetOrbitPitch = THREE.MathUtils.clamp(
          fppCamRef.current.focusTargetOrbitPitch + ddy * 0.0032,
          -0.28,
          0.32
        );
      } else {
        fppCamRef.current.targetYawOffset = THREE.MathUtils.clamp(
          fppCamRef.current.targetYawOffset - ddx * 0.0044,
          -2.6,
          2.6
        );
        fppCamRef.current.targetPitch = THREE.MathUtils.clamp(
          fppCamRef.current.targetPitch - ddy * 0.0034,
          -0.38,
          0.26
        );
      }
      return;
    }

    if (pointersRef.current.size === 2 && pinchRef.current) {
      clearLongPress();
      const pts = Array.from(pointersRef.current.values());
      const pr = pinchRef.current;
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      const ratio = dist / pr.dist;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pr.startZoom * ratio)
      );
      const cs = camStateRef.current;
      const pull = nextZoom > pr.startZoom ? Math.min(0.85, (1 - pr.startZoom / nextZoom) * 0.92) : 0;
      const curHooks = sceneHooksRef.current;
      let panDx = 0;
      let panDz = 0;
      if (curHooks) {
        const { right, forward, scale } = curHooks.getPanVectors();
        const mDx = midX - pr.midX;
        const mDy = midY - pr.midY;
        panDx = -mDx * scale * right.x + mDy * scale * 1.72 * forward.x;
        panDz = -mDx * scale * right.z + mDy * scale * 1.72 * forward.z;
      }
      const nextX = pr.startCamX + (pr.anchorWorldX - pr.startCamX) * pull + panDx;
      const nextZ = pr.startCamZ + (pr.anchorWorldZ - pr.startCamZ) * pull + panDz;
      const clamped = clampPanToView(
        nextX,
        nextZ,
        nextZoom,
        cs.curYaw,
        getLiveAspect(mountRef.current)
      );
      cs.targetZoom = nextZoom;
      cs.targetX = clamped.x;
      cs.targetZ = clamped.z;
      return;
    }

    const hooks = sceneHooksRef.current;

    // Hover feedback in editMode/placementDraft or desktop interactive cursors — throttled to 1 raycast per rAF
    if (!dragRef.current.active && hooks) {
      if (editMode || placementDraft || (viewport.hasFinePointer && e.pointerType === 'mouse')) {
        pendingHoverRef.current = { x: e.clientX, y: e.clientY };
        if (hoverRafRef.current === null) {
          hoverRafRef.current = requestAnimationFrame(() => {
            hoverRafRef.current = null;
            const pos = pendingHoverRef.current;
            const curHooks = sceneHooksRef.current;
            if (!pos || !curHooks || dragRef.current.active) return;
            if (editMode && !placementDraft) {
              const { rawX, rawZ } = curHooks.screenToGrid(pos.x, pos.y);
              const hoverHit = curHooks.hitTestPlacedItem(pos.x, pos.y) || findHitItemAt(rawX, rawZ);
              hoveredEditItemIdRef.current = hoverHit ? hoverHit.instanceId : null;
              if (pointerSurfaceRef.current) {
                pointerSurfaceRef.current.style.cursor = hoverHit ? 'grab' : 'default';
              }
            } else if (placementDraft && pointerSurfaceRef.current) {
              const hoverGhost = curHooks.hitTestDraftGhost(pos.x, pos.y);
              pointerSurfaceRef.current.style.cursor = hoverGhost ? 'grab' : 'pointer';
            } else if (pointerSurfaceRef.current) {
              const hitInteractive = Boolean(
                curHooks.hitTestPatient(pos.x, pos.y) ||
                  curHooks.hitTestDeployedPatient(pos.x, pos.y) ||
                  curHooks.hitTestLockedRoomDetail(pos.x, pos.y) ||
                  curHooks.hitTestWorldTreeDetail(pos.x, pos.y) ||
                  curHooks.hitTestPlacedItemDetail(pos.x, pos.y)
              );
              pointerSurfaceRef.current.style.cursor = hitInteractive ? 'pointer' : 'default';
            }
          });
        }
      }
      return;
    }

    if (!dragRef.current.active || !hooks) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const moveDist = Math.hypot(dx, dy);

    // 1-gesture direct drag-to-move for any item in editMode
    if (
      editMode &&
      !dragRef.current.draggingDraft &&
      dragRef.current.pendingDragItem &&
      moveDist > 7
    ) {
      const item = dragRef.current.pendingDragItem;
      dragRef.current.pendingDragItem = null;
      const cat = catalogMap.get(item.catalogId);
      if (cat) {
        liveDragDraftRef.current = {
          catalogItem: cat,
          movingInstanceId: item.instanceId,
          rotation: item.rotation,
          hoverX: item.gridX,
          hoverY: item.gridY,
        };
        dragRef.current.draggingDraft = true;
        dragRef.current.moved = true;
        draggingDraftActiveRef.current = true;
        hoveredEditItemIdRef.current = null;
        if (pointerSurfaceRef.current) {
          pointerSurfaceRef.current.style.cursor = 'grabbing';
        }
        onStartDragPlacedItem?.(item);
      }
    }

    if (moveDist > 10) {
      clearLongPress();
      dragRef.current.moved = true;
    }

    const activeDraft = liveDragDraftRef.current || placementDraft;
    if (dragRef.current.draggingDraft && activeDraft) {
      const { gx, gy, rawX, rawZ } = hooks.screenToGrid(e.clientX, e.clientY);
      const resolved = resolveDraftTarget(
        e.clientX,
        e.clientY,
        rawX,
        rawZ,
        gx,
        gy,
        activeDraft,
        dragRef.current.hasGrabOffset,
        dragRef.current.grabOffX,
        dragRef.current.grabOffZ
      );
      if (
        resolved.gx !== activeDraft.hoverX ||
        resolved.gy !== activeDraft.hoverY ||
        resolved.rotation !== activeDraft.rotation
      ) {
        liveDragDraftRef.current = {
          ...activeDraft,
          hoverX: resolved.gx,
          hoverY: resolved.gy,
          rotation: resolved.rotation,
        };
        onUpdatePlacementHover(resolved.gx, resolved.gy, resolved.rotation);
      }
      return;
    }

    if (dragRef.current.moved) {
      const { right, forward, scale } = hooks.getPanVectors();
      const moveX = -dx * scale * right.x + dy * scale * 1.65 * forward.x;
      const moveZ = -dx * scale * right.z + dy * scale * 1.65 * forward.z;
      const zNow = camStateRef.current.targetZoom;
      const clamped = clampPanToView(
        dragRef.current.camStartX + moveX,
        dragRef.current.camStartZ + moveZ,
        zNow,
        camStateRef.current.curYaw,
        getLiveAspect(mountRef.current)
      );
      camStateRef.current.targetX = clamped.x;
      camStateRef.current.targetZ = clamped.z;

      const now = performance.now();
      const dtPan = (now - panVelocityRef.current.lastT) / 1000;
      if (dtPan > 0.002) {
        const sDx = e.clientX - panVelocityRef.current.lastX;
        const sDy = e.clientY - panVelocityRef.current.lastY;
        const stepX = -sDx * scale * right.x + sDy * scale * 1.65 * forward.x;
        const stepZ = -sDx * scale * right.z + sDy * scale * 1.65 * forward.z;
        const instVx = Math.max(-18, Math.min(18, stepX / dtPan));
        const instVz = Math.max(-18, Math.min(18, stepZ / dtPan));
        panVelocityRef.current.vx = panVelocityRef.current.vx * 0.45 + instVx * 0.55;
        panVelocityRef.current.vz = panVelocityRef.current.vz * 0.45 + instVz * 0.55;
        panVelocityRef.current.lastX = e.clientX;
        panVelocityRef.current.lastY = e.clientY;
        panVelocityRef.current.lastT = now;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearLongPress();
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (firstPersonPatientId && fppProbeDragRef.current.active) {
      if (pointerSurfaceRef.current) {
        pointerSurfaceRef.current.style.cursor = 'default';
      }
      sceneHooksRef.current?.endFppProbeDrag(
        e.clientX,
        e.clientY,
        fppProbeDragRef.current.moved
      );
      dragRef.current.active = false;
      return;
    }

    if (!dragRef.current.active) return;
    const wasTap = !dragRef.current.moved;
    const wasDraggingDraft = dragRef.current.draggingDraft;
    dragRef.current.active = false;
    dragRef.current.draggingDraft = false;
    dragRef.current.pendingDragItem = null;
    dragRef.current.hasGrabOffset = false;
    draggingDraftActiveRef.current = false;

    if (pointerSurfaceRef.current) {
      pointerSurfaceRef.current.style.cursor = 'default';
    }

    const activeDraft = liveDragDraftRef.current || placementDraft;
    liveDragDraftRef.current = null;

    const lockedNow = Boolean(
      pointerSurfaceRef.current && document.pointerLockElement === pointerSurfaceRef.current
    );
    const tapX = lockedNow ? window.innerWidth / 2 : e.clientX;
    const tapY = lockedNow ? window.innerHeight / 2 : e.clientY;

    if (firstPersonPatientId) {
      dragRef.current.active = false;
      dragRef.current.draggingDraft = false;
      dragRef.current.pendingDragItem = null;
      if (wasTap && e.button === 0) {
        const placedProbe = sceneHooksRef.current?.tryPlaceSelectedProbeAtPointer(
          tapX,
          tapY
        );
        if (!placedProbe) {
          sceneHooksRef.current?.handleFppTap(tapX, tapY);
        }
      }
      return;
    }

    if (wasTap && e.button === 0) {
      handleTap(e.clientX, e.clientY);
    } else if (wasDraggingDraft && activeDraft) {
      const valid = isPlacementValid(activeDraft.hoverX, activeDraft.hoverY, activeDraft);
      if (valid && activeDraft.movingInstanceId) {
        // 1-gesture drag-and-drop auto-commits existing item cleanly in the exact target slot
        onConfirmPlacement(activeDraft.hoverX, activeDraft.hoverY, activeDraft.rotation);
      } else {
        onUpdatePlacementHover(activeDraft.hoverX, activeDraft.hoverY, activeDraft.rotation);
      }
    } else if (performance.now() - panVelocityRef.current.lastT < 90) {
      camStateRef.current.panVelX = panVelocityRef.current.vx * 0.68;
      camStateRef.current.panVelZ = panVelocityRef.current.vz * 0.68;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (firstPersonPatientId) return;
    const cs = camStateRef.current;
    const curZoom = cs.targetZoom;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, curZoom * Math.exp(-e.deltaY * 0.00145)));
    if (Math.abs(nextZoom - curZoom) > 1e-4) {
      const hooks = sceneHooksRef.current;
      const aspect = getLiveAspect(mountRef.current);
      if (hooks && nextZoom > curZoom) {
        const { rawX, rawZ } = hooks.screenToGrid(e.clientX, e.clientY);
        const pull = (1 - curZoom / nextZoom) * 0.85;
        const clamped = clampPanToView(
          cs.targetX + (rawX - cs.targetX) * pull,
          cs.targetZ + (rawZ - cs.targetZ) * pull,
          nextZoom,
          cs.curYaw,
          aspect
        );
        cs.targetX = clamped.x;
        cs.targetZ = clamped.z;
      } else {
        const clamped = clampPanToView(cs.targetX, cs.targetZ, nextZoom, cs.curYaw, aspect);
        cs.targetX = clamped.x;
        cs.targetZ = clamped.z;
      }
      cs.targetZoom = nextZoom;
    }
  };

  const draftValid = placementDraft
    ? isPlacementValid(placementDraft.hoverX, placementDraft.hoverY, placementDraft)
    : false;
  const sellRefund = placementDraft
    ? Math.round(placementDraft.catalogItem.priceCoins * 0.7)
    : 0;

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <div
        ref={pointerSurfaceRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={(e) => {
          if (viewport.isDesktopOrTablet) {
            e.preventDefault();
          }
        }}
        onPointerCancel={(e) => {
          clearLongPress();
          pointersRef.current.delete(e.pointerId);
          pinchRef.current = null;
          dragRef.current.active = false;
          dragRef.current.draggingDraft = false;
          dragRef.current.pendingDragItem = null;
          draggingDraftActiveRef.current = false;
          liveDragDraftRef.current = null;
        }}
        onWheel={handleWheel}
        className="relative w-full h-full touch-none"
      >
        <div ref={mountRef} className="w-full h-full" />
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 w-full h-full"
        />
        {!glbsReady && !hideInternalLoader && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#0e2239]/85">
            <div className="flex items-center gap-3 rounded-2xl bg-slate-900/95 px-5 py-3 text-white border border-white/15 shadow-2xl">
              <span className="h-3 w-3 rounded-full bg-sky-400 animate-ping" />
              <span className="text-xs sm:text-sm font-bold tracking-wide">
                {language === 'ar' ? 'جاري تجهيز مجسمات العيادة ثلاثية الأبعاد...' : 'Preparing 3D clinic models...'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Subtle PC Center Crosshair Reticle when FPP Mouse-Look Pointer Lock is active */}
      {firstPersonPatientId && fppPointerLocked && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-25 flex items-center justify-center"
        >
          <div className="relative w-5 h-5 flex items-center justify-center">
            <span className="absolute w-3.5 h-[1.5px] bg-white/85 rounded-full shadow-[0_0_4px_rgba(0,0,0,0.85)]" />
            <span className="absolute h-3.5 w-[1.5px] bg-white/85 rounded-full shadow-[0_0_4px_rgba(0,0,0,0.85)]" />
            <span className="w-1 h-1 rounded-full bg-sky-300 shadow-[0_0_6px_rgba(56,189,248,0.95)]" />
          </div>
        </div>
      )}

      {/* Minimal Phone Center-Camera Control (untouched mobile phone experience) */}
      {!firstPersonPatientId && (
        <div
          className={`md:hidden absolute left-3.5 z-20 flex-col gap-2 ${
            placementDraft ? 'hidden sm:flex' : 'flex'
          } bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)] sm:bottom-20`}
        >
          <button
            type="button"
            onClick={() => {
              camStateRef.current.panVelX = 0;
              camStateRef.current.panVelZ = 0;
              camStateRef.current.targetX = 13.2;
              camStateRef.current.targetZ = 12.8;
              camStateRef.current.targetZoom = DEFAULT_ZOOM;
            }}
            aria-label="Center clinic"
            title={language === 'ar' ? 'توسيط العيادة' : 'Center View'}
            className="w-11 h-11 rounded-2xl bg-slate-900/80 hover:bg-slate-900 text-white font-bold text-sm border border-white/15 shadow-lg flex items-center justify-center active:scale-95 transition-transform"
          >
            ⌖
          </button>
        </div>
      )}

      {/* Desktop / Laptop / Tablet Isometric Camera & Orbit Strip */}
      {!firstPersonPatientId && (
        <div
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          className="hidden md:flex absolute left-4 bottom-[5.35rem] z-20 items-center gap-1 rounded-2xl bg-slate-950/94 border border-white/15 p-1 shadow-xl text-white"
        >
          {onOrbitStepDelta && (
            <>
              <button
                type="button"
                onClick={() => onOrbitStepDelta(-1)}
                title={language === 'ar' ? 'تدوير لليسار (Q)' : 'Orbit Left (Q)'}
                aria-label="Orbit Left"
                className="w-9 h-9 rounded-xl hover:bg-slate-800 active:scale-95 flex items-center justify-center text-slate-200 hover:text-sky-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOrbitStepDelta(1)}
                title={language === 'ar' ? 'تدوير لليمين (E)' : 'Orbit Right (E)'}
                aria-label="Orbit Right"
                className="w-9 h-9 rounded-xl hover:bg-slate-800 active:scale-95 flex items-center justify-center text-slate-200 hover:text-sky-300 transition-colors cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <div className="w-px h-5 bg-white/15 mx-0.5" />
            </>
          )}
          <button
            type="button"
            onClick={() => {
              const cs = camStateRef.current;
              const nextZoom = Math.max(MIN_ZOOM, cs.targetZoom / 1.18);
              cs.targetZoom = nextZoom;
              const clamped = clampPanToView(
                cs.targetX,
                cs.targetZ,
                nextZoom,
                cs.curYaw,
                getLiveAspect(mountRef.current)
              );
              cs.targetX = clamped.x;
              cs.targetZ = clamped.z;
            }}
            title={language === 'ar' ? 'تصغير (-)' : 'Zoom Out (-)'}
            aria-label="Zoom Out"
            className="w-9 h-9 rounded-xl hover:bg-slate-800 active:scale-95 flex items-center justify-center text-slate-200 hover:text-sky-300 transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              camStateRef.current.targetZoom = Math.min(
                MAX_ZOOM,
                camStateRef.current.targetZoom * 1.18
              );
            }}
            title={language === 'ar' ? 'تكبير (+)' : 'Zoom In (+)'}
            aria-label="Zoom In"
            className="w-9 h-9 rounded-xl hover:bg-slate-800 active:scale-95 flex items-center justify-center text-slate-200 hover:text-sky-300 transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <div className="w-px h-5 bg-white/15 mx-0.5" />
          <button
            type="button"
            onClick={() => {
              camStateRef.current.panVelX = 0;
              camStateRef.current.panVelZ = 0;
              camStateRef.current.targetX = 13.2;
              camStateRef.current.targetZ = 12.8;
              camStateRef.current.targetZoom = DEFAULT_ZOOM;
            }}
            title={language === 'ar' ? 'توسيط الكاميرا (Space)' : 'Center View (Space)'}
            aria-label="Center clinic"
            className="h-9 px-2.5 rounded-xl hover:bg-slate-800 active:scale-95 flex items-center gap-1 text-xs font-extrabold text-slate-100 hover:text-sky-300 transition-colors cursor-pointer"
          >
            <span className="text-sm leading-none">⌖</span>
            <span className="hidden lg:inline">{language === 'ar' ? 'توسيط' : 'Center'}</span>
          </button>
        </div>
      )}

      {/* Subtle Edit-Mode Guide when no item is grabbed */}
      {editMode && !placementDraft && (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          className="therason-tip-enter pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] md:bottom-[5.75rem] left-1/2 -translate-x-1/2 z-20 bg-slate-950/92 text-slate-100 text-xs font-bold px-4 py-2 rounded-2xl border border-sky-300/20 shadow-xl whitespace-nowrap max-w-[92vw] truncate"
        >
          {language === 'ar'
            ? 'اسحب أي عنصر لنقله مباشرة أو اضغط عليه للتعديل'
            : 'Drag any item to move or tap to edit'}
        </div>
      )}

      {/* Smart Floating Placement & Rearranging Action Dock (Elevated clearly above Store & Rearrange buttons on mobile) */}
      {placementDraft && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+5.75rem)] sm:bottom-24 left-1/2 -translate-x-1/2 z-40 flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-900/96 text-white px-3 py-2.5 sm:py-2 rounded-2xl border border-white/20 shadow-2xl w-[calc(100vw-1.5rem)] max-w-md sm:w-auto sm:max-w-[95vw]"
        >
          <div className="flex items-center justify-between gap-2 min-w-0 sm:max-w-[175px]">
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-xs sm:text-[13px] font-extrabold truncate">
                {language === 'ar' ? placementDraft.catalogItem.nameAr : placementDraft.catalogItem.nameEn}
              </span>
              <span
                className={`text-[11px] sm:text-[10px] font-semibold truncate ${
                  draftValid ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {!draftValid
                  ? language === 'ar'
                    ? 'موقع غير متاح'
                    : 'Blocked slot'
                  : placementDraft.catalogItem.isWallDecor
                    ? language === 'ar'
                      ? 'على الجدار · اسحب أو ثبّت'
                      : 'Wall mount · drag or confirm'
                    : placementDraft.catalogItem.fixedRotation !== undefined
                      ? language === 'ar'
                        ? 'ثابتة الاتجاه · اسحب لنقلها'
                        : 'Fixed facing · drag to move'
                      : language === 'ar'
                        ? 'جاهز · اسحب أو ثبّت'
                        : 'Ready · drag or confirm'}
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelPlacement}
              aria-label="Cancel placement"
              title={language === 'ar' ? 'إلغاء (Esc)' : 'Cancel (Esc)'}
              className="sm:hidden min-w-[40px] min-h-[40px] px-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-xs font-bold flex items-center justify-center shrink-0 active:scale-95 transition-transform"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {placementDraft.catalogItem.fixedRotation === undefined && (
              <button
                type="button"
                onClick={onRotatePlacement}
                title={language === 'ar' ? 'تدوير (R)' : 'Rotate (R)'}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold whitespace-nowrap active:scale-95 transition-transform"
              >
                {language === 'ar' ? 'تدوير ↻' : 'Rotate ↻'}
              </button>
            )}
            {placementDraft.movingInstanceId && onSellMovingDraft && (
              <button
                type="button"
                onClick={() => onSellMovingDraft(placementDraft.movingInstanceId!)}
                title={language === 'ar' ? 'بيع واسترداد' : 'Sell & refund'}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-bold whitespace-nowrap active:scale-95 transition-transform"
              >
                {language === 'ar' ? `بيع +${sellRefund}` : `Sell +${sellRefund}`}
              </button>
            )}
            <button
              type="button"
              disabled={!draftValid}
              onClick={() =>
                onConfirmPlacement(
                  placementDraft.hoverX,
                  placementDraft.hoverY,
                  placementDraft.rotation
                )
              }
              className={`flex-[1.25] sm:flex-none min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap active:scale-95 transition-transform ${
                draftValid
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              {language === 'ar' ? 'تثبيت ✓' : 'Place ✓'}
            </button>
            <button
              type="button"
              onClick={onCancelPlacement}
              aria-label="Cancel placement"
              title={language === 'ar' ? 'إلغاء (Esc)' : 'Cancel (Esc)'}
              className="hidden sm:flex items-center justify-center min-w-[38px] min-h-[38px] px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold whitespace-nowrap active:scale-95 transition-transform"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
