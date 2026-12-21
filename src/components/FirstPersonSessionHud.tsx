import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Armchair,
  ArrowLeft,
  ArrowRight,
  Award,
  BedDouble,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Coins,
  Crosshair,
  FileCheck2,
  Flame,
  Hand,
  Handshake,
  Lock,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Pause,
  PersonStanding,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Stethoscope,
  Undo2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { getPostureRulesForStation } from '../data/catalog';
import {
  buildCategorizedHistory,
  ClinicalEvaluationReport,
  DeviceExecutionLog,
  evaluateClinicalSubmissionDetailed,
  getRecommendedDeviceGuidance,
  getRecommendedPrescription,
  HISTORY_CATEGORIES,
  HistoryCategory,
  HistoryQuestionItem,
  HOME_PRECAUTION_OPTIONS,
  HomePrecautionId,
  ModalityId,
  PRESCRIPTION_MODALITIES,
} from '../data/clinicalReasoning';
import {
  formatTimerMmSs,
  getDefaultDeviceParams,
  getDefaultProbeAnchors,
  isContinuousHandheldDevice,
} from '../engine3d/fppEquipment3d';
import {
  FppActiveDeviceState,
  FppHeldDeviceInfo,
  FppNearbyDeviceInfo,
  FppPatientPosture,
  Language,
  LightingMode,
  PatientEntity,
  SpriteKind,
} from '../types/clinic';
import { PhysicalDeviceController } from './PhysicalDeviceController';
import { useViewportProfile } from '../hooks/useViewportProfile';

type SessionStep = 'history' | 'exam' | 'plan' | 'treat' | 'report';
type SessionPhase = 'welcome' | 'assess' | 'therapy' | 'summary';

const REGION_LABEL_MAP: Record<string, { ar: string; en: string }> = {
  cervical: { ar: 'الرقبة', en: 'Cervical' },
  shoulder: { ar: 'الكتف', en: 'Shoulder' },
  lumbar: { ar: 'أسفل الظهر', en: 'Lumbar' },
  knee: { ar: 'الركبة', en: 'Knee' },
};

const OBJECTIVE_CATEGORY_EN: Record<'rom' | 'mmt' | 'special' | 'palpation', string> = {
  rom: 'ROM',
  mmt: 'MMT',
  special: 'SPECIAL TEST',
  palpation: 'PALPATION',
};

const POSTURE_LABELS: Record<FppPatientPosture, { ar: string; en: string }> = {
  standing: { ar: 'وقوف', en: 'Standing' },
  sitting: { ar: 'جلوس', en: 'Sitting' },
  supine: { ar: 'استلقاء', en: 'Supine' },
  prone: { ar: 'على البطن', en: 'Prone' },
  right_side: { ar: 'جانب أيمن', en: 'Right Side' },
  left_side: { ar: 'جانب أيسر', en: 'Left Side' },
};

interface FirstPersonSessionHudProps {
  patient: PatientEntity;
  stationSprite?: SpriteKind;
  stationNameEn?: string;
  posture: FppPatientPosture;
  onChangePosture: (posture: FppPatientPosture) => void;
  nearbyDevice?: FppNearbyDeviceInfo | null;
  heldDevice?: FppHeldDeviceInfo | null;
  activeDevice?: FppActiveDeviceState | null;
  onGrabDevice?: (catalogId: string) => void;
  onPlaceHeldDevice?: () => void;
  onReturnDevice?: (catalogId: string) => void;
  onUpdateActiveDevice?: (next: FppActiveDeviceState) => void;
  onOpenStationConsole?: (deviceId: string) => void;
  onCloseActiveDevice?: () => void;
  handshakeReady?: boolean;
  onHandshake?: () => void;
  hoverBodyZone?: { ar: string; en: string } | null;
  language: Language;
  lightingMode?: LightingMode;
  moveInputRef: React.MutableRefObject<{ x: number; y: number }>;
  onPatientSpeak: (patientId: string, durationMs?: number) => void;
  onRecenterCamera?: () => void;
  onExit: () => void;
  onCompleteCase: (result: {
    patientId: string;
    coinsEarned: number;
    starsEarned: number;
    satisfactionDelta: number;
    caughtRedFlag: boolean;
  }) => void;
}

const VirtualJoystick: React.FC<{
  isAr: boolean;
  isNight: boolean;
  moveInputRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ isAr, isNight, moveInputRef }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [isActive, setIsActive] = useState(false);
  const visualMaxR = 46;
  const fullThrottleR = 34;
  const deadzone = 0.05;

  useEffect(() => {
    return () => {
      moveInputRef.current = { x: 0, y: 0 };
    };
  }, [moveInputRef]);

  const setKnobTransform = (x: number, y: number, active: boolean) => {
    const k = knobRef.current;
    if (!k) return;
    k.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${active ? 1.06 : 1})`;
  };

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);

    let visDx = rawDx;
    let visDy = rawDy;
    if (dist > visualMaxR && dist > 1e-4) {
      visDx = (rawDx / dist) * visualMaxR;
      visDy = (rawDy / dist) * visualMaxR;
    }
    setKnobTransform(visDx, visDy, true);

    const normDist = Math.min(1, dist / fullThrottleR);
    if (normDist <= deadzone || dist < 1e-4) {
      moveInputRef.current = { x: 0, y: 0 };
      return;
    }
    const linear = (normDist - deadzone) / (1 - deadzone);
    const responsiveMag = Math.pow(linear, 0.82);
    const ux = rawDx / dist;
    const uy = rawDy / dist;
    moveInputRef.current = {
      x: ux * responsiveMag,
      y: -uy * responsiveMag,
    };
  };

  const resetStick = () => {
    activePointerId.current = null;
    setIsActive(false);
    setKnobTransform(0, 0, false);
    moveInputRef.current = { x: 0, y: 0 };
  };

  return (
    <div
      className="pointer-events-auto flex flex-col items-center gap-1 select-none touch-none"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <div className="p-3 -m-3 touch-none">
        <div
          ref={trackRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            activePointerId.current = e.pointerId;
            setIsActive(true);
            updateFromClient(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            e.stopPropagation();
            if (activePointerId.current !== e.pointerId) return;
            updateFromClient(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            if (activePointerId.current === e.pointerId) {
              resetStick();
            }
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            if (activePointerId.current === e.pointerId) {
              resetStick();
            }
          }}
          className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 touch-none flex items-center justify-center shadow-2xl transition-colors cursor-grab active:cursor-grabbing ${
            isActive
              ? isNight
                ? 'bg-slate-950/92 border-sky-400/80 ring-4 ring-sky-400/20'
                : 'bg-slate-900/85 border-sky-300/85 ring-4 ring-sky-400/25'
              : isNight
                ? 'bg-slate-950/82 border-sky-400/40'
                : 'bg-slate-900/72 border-white/30'
          }`}
        >
          <div className="absolute inset-3.5 rounded-full border border-dashed border-white/20 pointer-events-none" />
          <div className="absolute w-2 h-2 rounded-full bg-white/25 pointer-events-none" />
          <span className="absolute top-2 text-[10px] font-black text-sky-300/85 pointer-events-none">
            ▲
          </span>
          <span className="absolute bottom-2 text-[10px] font-black text-sky-300/85 pointer-events-none">
            ▼
          </span>
          <span className="absolute left-2.5 text-[10px] font-black text-sky-300/85 pointer-events-none">
            ◀
          </span>
          <span className="absolute right-2.5 text-[10px] font-black text-sky-300/85 pointer-events-none">
            ▶
          </span>
          <div
            ref={knobRef}
            style={{ transform: 'translate3d(0px, 0px, 0) scale(1)' }}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b from-sky-300 via-sky-500 to-sky-600 border-2 border-white/95 shadow-lg flex items-center justify-center pointer-events-none will-change-transform ${
              isActive ? '' : 'transition-transform duration-100 ease-out'
            }`}
          >
            <div className="w-5 h-5 rounded-full border border-white/50 bg-white/20" />
          </div>
        </div>
      </div>
      <span className="text-xs font-extrabold text-white/95 drop-shadow">
        {isAr ? 'تحرك' : 'Move'}
      </span>
    </div>
  );
};

// 2-Axis Motorized Gimbal Joystick for Infrared Lamp Gooseneck Arm
const IrAimJoystick: React.FC<{
  activeDevice: FppActiveDeviceState;
  isAr: boolean;
  onUpdate: (next: FppActiveDeviceState) => void;
}> = ({ activeDevice, isAr, onUpdate }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const vecRef = useRef<{ nx: number; ny: number }>({ nx: 0, ny: 0 });
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);
  const lastEmitTsRef = useRef<number>(0);
  const dirtyEmitRef = useRef<boolean>(false);
  const latestRef = useRef<{ dev: FppActiveDeviceState; onUpdate: (n: FppActiveDeviceState) => void }>({
    dev: activeDevice,
    onUpdate,
  });
  latestRef.current = { dev: activeDevice, onUpdate };

  const [stickPx, setStickPx] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const maxR = 24;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, []);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (dirtyEmitRef.current) {
      dirtyEmitRef.current = false;
      latestRef.current.onUpdate(latestRef.current.dev);
    }
    vecRef.current = { nx: 0, ny: 0 };
    setStickPx({ x: 0, y: 0 });
    setDragging(false);
    pointerIdRef.current = null;
  };

  const applyStickCurve = (v: number): number => {
    const dead = 0.08;
    const av = Math.abs(v);
    if (av <= dead) return 0;
    const norm = (av - dead) / (1 - dead);
    return Math.sign(v) * Math.pow(norm, 1.85);
  };

  const stepLoop = (ts: number) => {
    if (pointerIdRef.current === null) {
      rafRef.current = null;
      return;
    }
    const dt = lastTsRef.current ? Math.min(0.05, Math.max(0.008, (ts - lastTsRef.current) / 1000)) : 0.016;
    lastTsRef.current = ts;

    const cx = applyStickCurve(vecRef.current.nx);
    const cy = applyStickCurve(vecRef.current.ny);
    if (cx !== 0 || cy !== 0) {
      const curDev = latestRef.current.dev;
      const sign = curDev.visualRightSign ?? 1;
      const curLat = curDev.irLateralOffset ?? 0;
      const curH = curDev.irHeightOffset ?? 0;
      const nextLat = Math.max(-0.9, Math.min(0.9, Number((curLat + cx * sign * dt * 0.36).toFixed(3))));
      const nextH = Math.max(-0.32, Math.min(0.44, Number((curH - cy * dt * 0.22).toFixed(3))));

      if (Math.abs(nextLat - curLat) > 0.0004 || Math.abs(nextH - curH) > 0.0004) {
        const nextDev: FppActiveDeviceState = {
          ...curDev,
          irLateralOffset: nextLat,
          irHeightOffset: nextH,
        };
        latestRef.current.dev = nextDev;
        dirtyEmitRef.current = true;
        if (ts - lastEmitTsRef.current >= 34) {
          lastEmitTsRef.current = ts;
          dirtyEmitRef.current = false;
          latestRef.current.onUpdate(nextDev);
        }
      }
    }
    rafRef.current = requestAnimationFrame(stepLoop);
  };

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setStickPx({ x: dx, y: dy });
    vecRef.current = { nx: dx / maxR, ny: dy / maxR };
  };

  const latPct = Math.round(((activeDevice.irLateralOffset ?? 0) * (activeDevice.visualRightSign ?? 1)) * 100);
  const hCm = Math.round((activeDevice.irHeightOffset ?? 0) * 100);

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          pointerIdRef.current = e.pointerId;
          setDragging(true);
          updateStickFromPointer(e.clientX, e.clientY);
          lastTsRef.current = performance.now();
          if (rafRef.current === null) {
            rafRef.current = requestAnimationFrame(stepLoop);
          }
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          stopLoop();
        }}
        onPointerCancel={stopLoop}
        title={isAr ? 'اسحب العصا لتوجيه المصباح' : 'Drag joystick to steer IR lamp head'}
        className="relative w-[84px] h-[84px] rounded-full bg-[radial-gradient(circle_at_center,#10141c_35%,#1d2330_85%,#0b0e14_100%)] border-2 border-[#4e596c] shadow-[inset_0_5px_12px_rgba(0,0,0,0.85),0_2px_6px_rgba(0,0,0,0.5)] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
      >
        {/* Gimbal Crosshair & Rubber Boot Rings */}
        <div className="absolute inset-2.5 rounded-full border border-white/10 pointer-events-none" />
        <div className="absolute inset-5 rounded-full border border-rose-400/20 pointer-events-none" />
        <div className="absolute inset-x-3 top-1/2 h-[1px] bg-white/10 pointer-events-none" />
        <div className="absolute inset-y-3 left-1/2 w-[1px] bg-white/10 pointer-events-none" />

        {/* Live Aim Pip showing where the gooseneck is currently pointed */}
        <span
          style={{
            transform: `translate3d(${Math.max(-22, Math.min(22, ((activeDevice.irLateralOffset ?? 0) * (activeDevice.visualRightSign ?? 1)) * 22))}px, ${Math.max(-22, Math.min(22, -(activeDevice.irHeightOffset ?? 0) * 44))}px, 0)`,
          }}
          className="absolute w-2 h-2 rounded-full bg-rose-400/75 shadow-[0_0_6px_#fb7185] pointer-events-none"
        />

        {/* Joystick Shaft Shadow */}
        <div
          style={{
            transform: `translate3d(${stickPx.x * 0.5}px, ${stickPx.y * 0.5}px, 0)`,
          }}
          className="w-5 h-5 rounded-full bg-black/70 pointer-events-none"
        />

        {/* Physical Red-Capped Control Stick */}
        <div
          style={{
            transform: `translate3d(${stickPx.x}px, ${stickPx.y}px, 0)`,
          }}
          className={`absolute w-9 h-9 rounded-full bg-[radial-gradient(circle_at_32%_28%,#fb7185_0%,#e11d48_52%,#881337_100%)] border-2 ${
            dragging ? 'border-white scale-105' : 'border-rose-200/80'
          } shadow-[0_5px_10px_rgba(0,0,0,0.75),inset_0_2px_3px_rgba(255,255,255,0.45)] flex items-center justify-center pointer-events-none transition-transform duration-75`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-white/40 border border-white/60" />
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[9px] font-mono text-slate-300">
        <span className="tabular-nums">
          {latPct >= 0 ? `+${latPct}` : latPct} / {hCm >= 0 ? `+${hCm}` : hCm}cm
        </span>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              ...activeDevice,
              irLateralOffset: 0,
              irHeightOffset: 0,
            })
          }
          title={isAr ? 'توسيط الذراع' : 'Center Arm'}
          className="w-4 h-4 rounded bg-slate-700 hover:bg-slate-600 border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <RotateCcw className="w-2.5 h-2.5" />
        </button>
      </div>
    </div>
  );
};

// Mobile-friendly Linear Fader for IR-250 Lamp Deck (Intensity % & Distance cm)
const IrHardwareFader: React.FC<{
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  accentClass?: string;
  onChange: (nextVal: number) => void;
}> = ({
  label,
  valueText,
  value,
  min,
  max,
  step,
  accentClass = 'bg-rose-500',
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const ratio = Math.max(0, Math.min(1, (value - min) / Math.max(1e-5, max - min)));

  const commitValue = (raw: number) => {
    const snapped = Math.round((raw - min) / step) * step + min;
    const clamped = Math.max(min, Math.min(max, Number(snapped.toFixed(2))));
    if (clamped !== value) onChange(clamped);
  };

  const applyClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    commitValue(min + t * (max - min));
  };

  return (
    <div className="w-full select-none space-y-0.5">
      <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-wide px-0.5">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono font-black text-rose-200 tabular-nums">{valueText}</span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => commitValue(value - step)}
          aria-label={`Decrease ${label}`}
          className="w-7 h-7 rounded-md bg-[#232a36] hover:bg-[#313b4b] border border-white/15 text-xs font-black text-slate-100 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
        >
          −
        </button>

        <div
          ref={trackRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            pointerIdRef.current = e.pointerId;
            applyClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            applyClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            pointerIdRef.current = null;
          }}
          onPointerCancel={() => {
            pointerIdRef.current = null;
          }}
          className="relative flex-1 h-7 rounded-md bg-[#090d12] border border-[#3a4354] shadow-inner touch-none cursor-ew-resize overflow-hidden flex items-center px-1"
        >
          <div className="absolute inset-x-2 flex justify-between pointer-events-none opacity-30">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span key={idx} className="w-[1px] h-2 bg-slate-300" />
            ))}
          </div>
          <div
            style={{ width: `${ratio * 100}%` }}
            className={`absolute inset-y-1 left-0 rounded-r-sm opacity-75 pointer-events-none ${accentClass}`}
          />
          <div
            style={{ left: `calc(${ratio * 100}% - 10px)` }}
            className="relative z-10 w-5 h-5 rounded bg-gradient-to-b from-white via-slate-200 to-slate-400 border border-slate-900 shadow-[0_2px_5px_rgba(0,0,0,0.75)] flex items-center justify-center gap-[2px] pointer-events-none"
          >
            <span className="w-[1px] h-2.5 bg-slate-600" />
            <span className="w-[1px] h-2.5 bg-slate-600" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => commitValue(value + step)}
          aria-label={`Increase ${label}`}
          className="w-7 h-7 rounded-md bg-[#232a36] hover:bg-[#313b4b] border border-white/15 text-xs font-black text-slate-100 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
        >
          +
        </button>
      </div>
    </div>
  );
};

function getProbePromptCopy(
  sprite: SpriteKind,
  probeId: string,
  probeLabel: string,
  hoverZone: { ar: string; en: string } | null,
  isAr: boolean
): string {
  if (hoverZone) {
    const z = isAr ? hoverZone.ar : hoverZone.en;
    switch (sprite) {
      case 'tens_unit':
        return isAr
          ? `تثبيت القطب (${probeLabel}) على: ${z}`
          : `Place pad (${probeLabel}) on: ${z}`;
      case 'emg_biofeedback':
        return probeId === 'emg_ref'
          ? isAr
            ? `تثبيت القطب المرجعي (${probeLabel}) على: ${z}`
            : `Place reference (${probeLabel}) on: ${z}`
          : isAr
            ? `تثبيت مستشعر (${probeLabel}) على: ${z}`
            : `Place sensor (${probeLabel}) on: ${z}`;
      case 'ultrasound_unit':
        return isAr
          ? `وضع رأس الموجات فوق الصوتية على: ${z}`
          : `Place US transducer on: ${z}`;
      case 'laser_hilt':
        return isAr
          ? `توجيه شعاع الليزر نحو: ${z}`
          : `Aim laser wand at: ${z}`;
      case 'shockwave_eswt':
        return isAr
          ? `تثبيت رأس الصدمات على: ${z}`
          : `Position ESWT applicator on: ${z}`;
      case 'cryo_unit':
        return isAr
          ? `لف كمادة التبريد على: ${z}`
          : `Wrap Cryo-Cuff around: ${z}`;
      case 'hydro_sink':
        return isAr
          ? `وضع الكمادة الساخنة على: ${z}`
          : `Place Hot Pack on: ${z}`;
      case 'paraffin_bath':
        return isAr
          ? `تطبيق قفاز الشمع الدافئ على: ${z}`
          : `Apply Paraffin Mitt to: ${z}`;
      case 'swd_unit':
        return isAr
          ? `توجيه قرص التردد الحراري فوق: ${z}`
          : `Position RF drum over: ${z}`;
      case 'pt_toolkit_cart':
        return isAr
          ? `وضع (${probeLabel}) على: ${z}`
          : `Place (${probeLabel}) on: ${z}`;
      default:
        return isAr
          ? `وضع (${probeLabel}) على: ${z}`
          : `Place (${probeLabel}) on: ${z}`;
    }
  }

  switch (sprite) {
    case 'tens_unit':
      return isAr
        ? `اختر الجزء المستهدف على جسم المريض لتثبيت القطب (${probeLabel})`
        : `Choose target muscle/joint to place electrode (${probeLabel})`;
    case 'emg_biofeedback':
      return probeId === 'emg_ref'
        ? isAr
          ? `اختر منطقة عظمية محايدة لوضع القطب المرجعي (${probeLabel})`
          : `Select neutral bony landmark for (${probeLabel})`
        : isAr
          ? `اختر العضلة المستهدفة لوضع مستشعر (${probeLabel})`
          : `Choose target muscle belly for sensor (${probeLabel})`;
    case 'ultrasound_unit':
      return isAr
        ? 'اختر المفصل أو الوتر لوضع رأس الموجات فوق الصوتية'
        : 'Choose target joint or tendon for US transducer';
    case 'laser_hilt':
      return isAr
        ? 'اختر نقطة الألم أو الوتر لتوجيه شعاع الليزر'
        : 'Select pain point or tendon to aim laser wand';
    case 'shockwave_eswt':
      return isAr
        ? 'حدد بؤرة الألم لتثبيت رأس الموجات التصادمية'
        : 'Select focal trigger point for ESWT applicator';
    case 'cryo_unit':
      return isAr
        ? 'اختر المفصل أو الطرف المتورم للف كمادة التبريد'
        : 'Choose swollen joint/limb to wrap Cryo-Cuff';
    case 'hydro_sink':
      return isAr
        ? 'اختر العضلة المتشنجة لوضع الكمادة الساخنة'
        : 'Choose tense muscle to place Hot Pack';
    case 'paraffin_bath':
      return isAr
        ? 'اختر اليد أو المفصل المتيبس لتطبيق قفاز شمع البارافين'
        : 'Select stiff hand or joint to apply warm Paraffin Mitt';
    case 'swd_unit':
      return isAr
        ? 'حدد المنطقة العلاجية لتوجيه قرص التردد الحراري'
        : 'Choose treatment region for RF drum';
    case 'pt_toolkit_cart':
      return isAr
        ? `اختر المفصل أو الطرف لوضع (${probeLabel})`
        : `Choose target joint/limb to place (${probeLabel})`;
    default:
      return isAr
        ? `اختر الجزء المستهدف على المريض لوضع (${probeLabel})`
        : `Choose target body part to place (${probeLabel})`;
  }
}

export const FirstPersonSessionHud: React.FC<FirstPersonSessionHudProps> = React.memo(({
  patient,
  stationSprite,
  stationNameEn,
  posture,
  onChangePosture,
  nearbyDevice = null,
  heldDevice = null,
  activeDevice = null,
  onGrabDevice,
  onPlaceHeldDevice,
  onReturnDevice,
  onUpdateActiveDevice,
  onOpenStationConsole,
  onCloseActiveDevice,
  handshakeReady = false,
  onHandshake,
  hoverBodyZone = null,
  language,
  lightingMode = 'day',
  moveInputRef,
  onPatientSpeak,
  onRecenterCamera,
  onExit,
  onCompleteCase,
}) => {
  const c = patient.clinicalCase;
  const isAr = language === 'ar';
  const isNight = lightingMode === 'night';
  const viewport = useViewportProfile();
  const showPcFppControls = viewport.isDesktopOrTablet && viewport.isKeyboardMouseActive;

  const defaultPrescription = useMemo(() => getRecommendedPrescription(c), [c]);
  const deviceGuidance = useMemo(() => getRecommendedDeviceGuidance(c), [c]);

  const [sessionPhase, setSessionPhase] = useState<SessionPhase>('welcome');
  const [step, setStep] = useState<SessionStep>('history');
  const [panelHidden, setPanelHidden] = useState(true);
  const [chartExpanded, setChartExpanded] = useState(false);
  const [postureOpen, setPostureOpen] = useState(false);
  const postureDockRef = useRef<HTMLDivElement | null>(null);

  const [historyCategory, setHistoryCategory] = useState<HistoryCategory>('hpi');
  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);
  const [askedIds, setAskedIds] = useState<string[]>([]);
  const [speechCaption, setSpeechCaption] = useState<string | null>(null);
  const [revealedTests, setRevealedTests] = useState<string[]>([]);
  const [redFlagChoice, setRedFlagChoice] = useState<'safe' | 'refer' | null>(null);
  const [selectedDiag, setSelectedDiag] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<string | null>(null);
  const [usedDeviceLogs, setUsedDeviceLogs] = useState<DeviceExecutionLog[]>([]);

  // Custom Treatment Prescription Builder state (no auto-preselected giveaways!)
  const [plannedSessions, setPlannedSessions] = useState<number>(6);
  const [frequencyPerWeek, setFrequencyPerWeek] = useState<2 | 3 | 5>(3);
  const [selectedModalities, setSelectedModalities] = useState<ModalityId[]>([]);
  const [homePrecautions, setHomePrecautions] = useState<HomePrecautionId[]>([]);

  const [evaluating, setEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState<
    (ClinicalEvaluationReport & { feedback: string }) | null
  >(null);

  const [screenExpanded, setScreenExpanded] = useState(false);
  const [therapyStarted, setTherapyStarted] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [entryReady, setEntryReady] = useState(false);
  const entryGreetedRef = useRef(false);

  const completeActiveSession = () => {
    if (!evaluationResult) {
      onExit();
      return;
    }
    onCompleteCase({
      patientId: patient.id,
      coinsEarned: evaluationResult.coinsEarned,
      starsEarned: evaluationResult.starsEarned,
      satisfactionDelta: evaluationResult.score >= 80 ? 2 : 0,
      caughtRedFlag: evaluationResult.caughtRedFlag,
    });
  };

  // Reset session state cleanly when switching to a different patient
  useEffect(() => {
    setSessionPhase('welcome');
    setStep('history');
    setPanelHidden(true);
    setTherapyStarted(false);
    setUsedDeviceLogs([]);
    setPlannedSessions(6);
    setFrequencyPerWeek(3);
    setSelectedModalities([]);
    setHomePrecautions([]);
    setEvaluationResult(null);
    setOpenQuestionId(null);
    setAskedIds([]);
    setRevealedTests([]);
    setRedFlagChoice(null);
    setSelectedDiag(null);
    setSelectedTx(null);
  }, [patient.id]);

  // Track every 3D device actually started inside the bay including region and duration
  useEffect(() => {
    if (!activeDevice?.isRunning) return;
    const spr = activeDevice.sprite;
    const reg = activeDevice.region;
    const mins = activeDevice.deviceParams?.timerMin;
    const placedProbes = activeDevice.probeAnchors?.filter((p) => p.placed).length ?? 0;
    setUsedDeviceLogs((prev) => {
      const idx = prev.findIndex((item) => item.sprite === spr);
      const nextEntry: DeviceExecutionLog = {
        sprite: spr,
        region: reg,
        durationMin: typeof mins === 'number' && mins > 0 ? mins : undefined,
        placedProbeCount: placedProbes,
      };
      if (idx >= 0) {
        const cur = prev[idx];
        if (
          cur.region === nextEntry.region &&
          cur.durationMin === nextEntry.durationMin &&
          cur.placedProbeCount === nextEntry.placedProbeCount
        ) {
          return prev;
        }
        const copy = prev.slice();
        copy[idx] = nextEntry;
        return copy;
      }
      return [...prev, nextEntry];
    });
  }, [
    activeDevice?.isRunning,
    activeDevice?.sprite,
    activeDevice?.region,
    activeDevice?.deviceParams?.timerMin,
    activeDevice?.probeAnchors,
  ]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntryReady(true));
    if (!entryGreetedRef.current) {
      entryGreetedRef.current = true;
      onPatientSpeak(patient.id, 2200);
    }
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [patient.id, onPatientSpeak]);

  // Clear floating speech bubble when the Clinical Chart is open so replies never duplicate
  useEffect(() => {
    if (!panelHidden && (openQuestionId !== null || revealedTests.length > 0)) {
      setSpeechCaption(null);
    }
  }, [panelHidden, openQuestionId, revealedTests.length]);

  const activeDeviceIdentity = activeDevice ? `${activeDevice.instanceId ?? activeDevice.catalogId}` : '';
  useEffect(() => {
    if (!activeDevice || activeDevice.placementMode !== 'bed') {
      setScreenExpanded(false);
    } else if (activeDevice.selectedProbeId) {
      setScreenExpanded(false);
    } else if (activeDevice.hasScreen && activeDevice.screenTapped) {
      setScreenExpanded(true);
    } else if (!activeDevice.hasScreen) {
      setScreenExpanded(false);
    }
  }, [
    activeDeviceIdentity,
    activeDevice?.placementMode,
    activeDevice?.screenTapped,
    activeDevice?.hasScreen,
    activeDevice?.selectedProbeId,
  ]);

  const postureRules = useMemo(
    () => getPostureRulesForStation(stationSprite),
    [stationSprite]
  );

  const activePostureRule = useMemo(
    () => postureRules.find((r) => r.id === posture) ?? postureRules[0],
    [postureRules, posture]
  );

  useEffect(() => {
    if (!postureOpen) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (postureDockRef.current?.contains(target)) {
        return;
      }
      setPostureOpen(false);
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [postureOpen]);

  const categorizedHistory = useMemo<HistoryQuestionItem[]>(
    () => buildCategorizedHistory(c),
    [c]
  );

  const activeHistoryQuestions = useMemo(
    () => categorizedHistory.filter((q) => q.category === historyCategory),
    [categorizedHistory, historyCategory]
  );

  const handleToggleQuestion = (item: HistoryQuestionItem) => {
    const isAlreadyOpen = openQuestionId === item.id;
    const answerText = isAr ? item.aAr : item.aEn;
    setOpenQuestionId(isAlreadyOpen ? null : item.id);
    if (!isAlreadyOpen) {
      setAskedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
      // Only show top floating speech caption if the clinical chart is hidden; otherwise show inside chart without duplication
      setSpeechCaption(panelHidden ? answerText : null);
      onPatientSpeak(patient.id, 2400);
    }
  };

  const toggleObjectiveTest = (testId: string) => {
    const test = c.objectiveTests.find((t) => t.id === testId);
    setRevealedTests((prev) => (prev.includes(testId) ? prev : [...prev, testId]));
    // Only show top floating speech caption if the clinical chart is hidden; otherwise show exclusively in the test card
    if (test && panelHidden) {
      setSpeechCaption(`${test.nameEn}: ${isAr ? test.findingAr : test.findingEn}`);
    } else {
      setSpeechCaption(null);
    }
    onPatientSpeak(patient.id, 1500);
  };

  const toggleModality = (modId: ModalityId) => {
    setSelectedModalities((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const togglePrecaution = (precId: HomePrecautionId) => {
    setHomePrecautions((prev) =>
      prev.includes(precId) ? prev.filter((id) => id !== precId) : [...prev, precId]
    );
  };

  const handleSelectRedFlag = (choice: 'safe' | 'refer') => {
    setRedFlagChoice(choice);
    if (choice === 'refer') {
      setPlannedSessions(0);
      setSelectedModalities([]);
      setHomePrecautions(['urgent_ref']);
    } else if (plannedSessions === 0) {
      setPlannedSessions(defaultPrescription.defaultSessions || 6);
      setSelectedModalities(
        defaultPrescription.idealModalities.length > 0
          ? defaultPrescription.idealModalities.slice(0, 2)
          : ['exercise']
      );
      setHomePrecautions(['hep', 'ergonomics']);
    }
  };

  const runFinalEvaluation = async () => {
    if (evaluating) return;
    setEvaluating(true);

    const diagObj = c.diagnosisOptions.find((d) => d.id === selectedDiag);
    const txObj = c.treatmentOptions.find((t) => t.id === selectedTx);
    const correctRedFlag =
      (c.redFlagsPresent && redFlagChoice === 'refer') ||
      (!c.redFlagsPresent && redFlagChoice === 'safe');
    const correctDiag = Boolean(diagObj?.isCorrect);
    const correctTx = Boolean(txObj?.isRecommended);

    const report = evaluateClinicalSubmissionDetailed({
      clinicalCase: c,
      askedIds,
      totalHistoryCount: categorizedHistory.length,
      testedCount: revealedTests.length,
      totalTestCount: c.objectiveTests.length,
      redFlagChoice,
      selectedDiagId: selectedDiag,
      selectedTxId: selectedTx,
      plannedSessions,
      frequencyPerWeek,
      selectedModalities,
      homePrecautions,
      deviceLogs: usedDeviceLogs,
      language,
    });

    const modalityNames = selectedModalities.map(
      (id) => PRESCRIPTION_MODALITIES.find((m) => m.id === id)?.nameEn ?? id
    );
    const precautionNames = homePrecautions.map(
      (id) => HOME_PRECAUTION_OPTIONS.find((p) => p.id === id)?.nameEn ?? id
    );

    let feedbackText = isAr ? c.clinicalPearlAr : c.clinicalPearlEn;

    try {
      const res = await fetch('/api/clinical/evaluate-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinicalCase: c,
          redFlagCorrect: correctRedFlag,
          selectedDiagnosis: diagObj?.labelEn ?? (isAr ? diagObj?.labelAr : diagObj?.labelEn),
          diagnosisCorrect: correctDiag,
          selectedTreatment: isAr ? txObj?.labelAr : txObj?.labelEn,
          treatmentCorrect: correctTx,
          plannedSessions,
          frequencyPerWeek,
          selectedModalities: modalityNames,
          homePrecautions: precautionNames,
          studentNote:
            usedDeviceLogs.length > 0
              ? `Applied: ${usedDeviceLogs
                  .map((l) => `${l.sprite}(${l.region ?? 'auto'},${l.durationMin ?? 'def'}m)`)
                  .join(', ')}`
              : '',
          language,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.feedback) feedbackText = data.feedback;
      }
    } catch {
      // Offline rubric report already populated
    } finally {
      setEvaluating(false);
      setSpeechCaption(null);
      setEvaluationResult({
        ...report,
        feedback: feedbackText,
      });
      setSessionPhase('summary');
      setStep('report');
      setPanelHidden(false);
      onPatientSpeak(patient.id, 1800);
    }
  };

  const handleSubmitPlan = async () => {
    if (!selectedDiag || !selectedTx || evaluating) return;
    if (redFlagChoice === 'refer') {
      await runFinalEvaluation();
      return;
    }
    // Move clearly into the hands-on 3D Treatment stage with guide open so the student knows what to do
    setTherapyStarted(true);
    setSessionPhase('therapy');
    setStep('treat');
    setPanelHidden(false);
    setSpeechCaption(null);
    onPatientSpeak(patient.id, 1500);
  };

  const hasAskedRedFlagQs = askedIds.includes('rf_systemic') || askedIds.includes('rf_neuro');

  const stepDefs = useMemo<
    Array<{
      id: SessionStep;
      num: number;
      tabAr: string;
      tabEn: string;
      labelAr: string;
      labelEn: string;
      Icon: React.FC<{ className?: string }>;
      done: boolean;
      disabled?: boolean;
    }>
  >(
    () => [
      {
        id: 'history',
        num: 1,
        tabAr: 'التاريخ',
        tabEn: 'History',
        labelAr: 'التاريخ المرضي',
        labelEn: 'Patient History',
        Icon: ClipboardList,
        done: askedIds.length >= 2 && hasAskedRedFlagQs,
      },
      {
        id: 'exam',
        num: 2,
        tabAr: 'التقييم',
        tabEn: 'Exam',
        labelAr: 'التقييم والفحص',
        labelEn: 'Assessment & Safety',
        Icon: Stethoscope,
        done: redFlagChoice !== null && revealedTests.length > 0,
      },
      {
        id: 'plan',
        num: 3,
        tabAr: 'الخطة',
        tabEn: 'Plan',
        labelAr: 'التشخيص والخطة',
        labelEn: 'Diagnosis & Plan',
        Icon: FileCheck2,
        done: Boolean(selectedDiag && selectedTx),
        disabled: redFlagChoice === null,
      },
      {
        id: 'treat',
        num: 4,
        tabAr: 'العلاج',
        tabEn: 'Treat',
        labelAr: 'تنفيذ العلاج والأجهزة',
        labelEn: 'Treatment Execution',
        Icon: Activity,
        done: usedDeviceLogs.length > 0 || Boolean(evaluationResult),
        disabled: !selectedDiag || !selectedTx,
      },
      {
        id: 'report',
        num: 5,
        tabAr: 'التقرير',
        tabEn: 'Report',
        labelAr: 'تقرير الجلسة والمبلغ',
        labelEn: 'Report & Payout',
        Icon: Award,
        done: Boolean(evaluationResult),
        disabled: !evaluationResult,
      },
    ],
    [
      askedIds.length,
      hasAskedRedFlagQs,
      redFlagChoice,
      revealedTests.length,
      selectedDiag,
      selectedTx,
      usedDeviceLogs.length,
      evaluationResult,
    ]
  );

  const surfaceCls = isNight
    ? 'bg-slate-950/96 border-slate-700/90 text-slate-100'
    : 'bg-white/98 border-slate-200 text-slate-900';

  const currentStepMeta = stepDefs.find((s) => s.id === step) ?? stepDefs[0];
  const activePostureLabel = isAr
    ? POSTURE_LABELS[posture].ar
    : activePostureRule?.labelEn ?? POSTURE_LABELS[posture].en;

  // PC Keyboard Shortcuts inside First-Person Examination & Therapy Bay
  useEffect(() => {
    const stepOrder: SessionStep[] = ['history', 'exam', 'plan', 'treat', 'report'];
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (exitConfirmOpen) {
          setExitConfirmOpen(false);
          return;
        }
        if (postureOpen) {
          setPostureOpen(false);
          return;
        }
        if (screenExpanded && activeDevice) {
          setScreenExpanded(false);
          onUpdateActiveDevice?.({ ...activeDevice, screenTapped: false });
          return;
        }
        if (activeDevice) {
          onCloseActiveDevice?.();
          return;
        }
        return;
      }

      if (e.repeat || exitConfirmOpen) return;
      const k = e.key.toLowerCase();

      if (k === 'h' && !activeDevice) {
        e.preventDefault();
        setPanelHidden((v) => !v);
        setSpeechCaption(null);
      } else if (k === 'c' && onRecenterCamera) {
        e.preventDefault();
        onRecenterCamera();
      } else if (k === 'p' && !screenExpanded && !activeDevice?.selectedProbeId) {
        e.preventDefault();
        setPostureOpen((v) => !v);
      } else if (!activeDevice && e.key >= '1' && e.key <= '5') {
        const idx = Number(e.key) - 1;
        const targetId = stepOrder[idx];
        const targetDef = stepDefs.find((s) => s.id === targetId);
        if (targetId && targetDef && !targetDef.disabled) {
          e.preventDefault();
          setStep(targetId);
          setPanelHidden(false);
          setSpeechCaption(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    exitConfirmOpen,
    postureOpen,
    screenExpanded,
    activeDevice,
    stepDefs,
    onRecenterCamera,
    onUpdateActiveDevice,
    onCloseActiveDevice,
  ]);

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-2 sm:p-3 transition-all duration-300 ease-out ${
        entryReady ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1.5'
      }`}
    >
      {/* Top Patient Header Bar */}
      <div className="flex flex-col gap-1.5">
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl bg-slate-950/95 border border-white/15 px-3 py-1.5 text-white shadow-lg"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4 text-sky-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap text-xs sm:text-[13px]">
                <span className="font-black truncate max-w-[11rem] sm:max-w-none">
                  {isAr ? c.patientNameAr : c.patientNameEn}
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-sky-300 font-bold tabular-nums shrink-0">
                  {c.age} {isAr ? 'سنة' : 'y'}
                </span>
                <span className="hidden sm:inline text-slate-500" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-slate-300 text-[11px] font-medium truncate">
                  {isAr ? c.occupationAr : c.occupationEn}
                </span>
              </div>
              <div className="hidden md:block text-[10.5px] text-slate-300/85 truncate max-w-[26rem]">
                {isAr ? c.chiefComplaintAr : c.chiefComplaintEn}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              dir="ltr"
              className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-300 pe-1"
            >
              <span>BP {c.vitals?.bp ?? '120/78'}</span>
              <span className="text-slate-600">·</span>
              <span>HR {c.vitals?.hr ?? 74}</span>
              <span className="text-slate-600">·</span>
              <span className="text-rose-400 font-bold">VAS {c.vasPain}/10</span>
            </div>

            {!screenExpanded && !activeDevice?.selectedProbeId && sessionPhase !== 'summary' && (
              <div ref={postureDockRef} className="relative">
                <button
                  type="button"
                  onClick={() => setPostureOpen((v) => !v)}
                  aria-expanded={postureOpen}
                  className={`h-8 px-2.5 rounded-xl border flex items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    postureOpen
                      ? 'bg-sky-500 border-sky-300 text-slate-950'
                      : 'bg-slate-800/90 hover:bg-slate-700 border-white/10 text-slate-200'
                  }`}
                >
                  <PersonStanding className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">
                    {activePostureLabel}
                  </span>
                  {postureOpen ? (
                    <ChevronUp className="w-3 h-3 shrink-0 opacity-80" />
                  ) : (
                    <ChevronDown className="w-3 h-3 shrink-0 opacity-80" />
                  )}
                </button>

                {postureOpen && (
                  <div
                    dir={isAr ? 'rtl' : 'ltr'}
                    className={`absolute ${isAr ? 'left-0' : 'right-0'} top-10 z-50 w-[14.5rem] rounded-2xl bg-slate-950/96 border border-white/15 p-2 shadow-2xl text-white space-y-1.5`}
                  >
                    <div className="px-1 pb-1 border-b border-white/10 text-[10px] font-bold text-sky-400 truncate">
                      {isAr ? 'وضعية المريض' : stationNameEn ?? 'Patient Posture'}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {postureRules.map((rule) => {
                        const isActive = rule.id === posture;
                        const IconCmp =
                          rule.id === 'standing'
                            ? PersonStanding
                            : rule.id === 'sitting'
                              ? Armchair
                              : BedDouble;
                        const ruleLabel = isAr ? POSTURE_LABELS[rule.id].ar : rule.labelEn;
                        return (
                          <button
                            key={rule.id}
                            type="button"
                            disabled={!rule.available}
                            onClick={() => {
                              if (!rule.available) return;
                              onChangePosture(rule.id);
                              setPostureOpen(false);
                            }}
                            title={!rule.available ? rule.reason : ruleLabel}
                            className={`rounded-xl border px-2 py-2 flex items-center justify-between gap-1 text-[11px] font-extrabold ${
                              !rule.available
                                ? 'bg-slate-950/50 border-white/5 text-slate-500 opacity-50 cursor-not-allowed'
                                : isActive
                                  ? 'bg-sky-500 border-sky-300 text-slate-950 shadow-sm cursor-pointer'
                                  : 'bg-slate-900/90 hover:bg-slate-800 border-white/10 text-slate-100 cursor-pointer'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <IconCmp className="w-3.5 h-3.5 shrink-0" />
                              <span className="leading-tight truncate">{ruleLabel}</span>
                            </span>
                            {!rule.available ? (
                              <Lock className="w-3 h-3 shrink-0 text-slate-500" />
                            ) : isActive ? (
                              <Check className="w-3 h-3 shrink-0" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {onRecenterCamera && (
              <button
                type="button"
                onClick={onRecenterCamera}
                aria-label={isAr ? 'توجيه الكاميرا نحو المريض' : 'Center on Patient'}
                title={isAr ? 'التركيز على المريض' : 'Center on Patient'}
                className="h-8 w-8 sm:w-auto sm:px-2.5 rounded-xl bg-slate-800/90 hover:bg-sky-600 border border-white/10 text-slate-200 hover:text-white flex items-center justify-center gap-1 text-[11px] font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">{isAr ? 'التركيز' : 'Center'}</span>
              </button>
            )}

            {sessionPhase !== 'welcome' && (
              <button
                type="button"
                onClick={() => {
                  setPanelHidden((v) => !v);
                  setSpeechCaption(null);
                }}
                aria-label={panelHidden ? (isAr ? 'إظهار الملف السريري' : 'Show Chart') : isAr ? 'المشي والحركة' : 'Walk'}
                className={`h-8 px-2.5 sm:px-3 rounded-xl border flex items-center gap-1.5 text-[11px] font-black transition-colors cursor-pointer ${
                  panelHidden
                    ? 'bg-sky-500 hover:bg-sky-400 border-sky-300 text-slate-950 shadow-md'
                    : 'bg-slate-800/90 hover:bg-slate-700 border-white/10 text-slate-200'
                }`}
              >
                {panelHidden ? <ClipboardList className="w-3.5 h-3.5 shrink-0" /> : <Move className="w-3.5 h-3.5 shrink-0" />}
                <span>
                  {panelHidden
                    ? isAr
                      ? `الملف · ${currentStepMeta.num}/5`
                      : `Chart · ${currentStepMeta.num}/5`
                    : isAr
                      ? 'مشاهدة الغرفة'
                      : 'Room View'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (therapyStarted && !evaluationResult) {
                  setExitConfirmOpen(true);
                } else if (evaluationResult) {
                  completeActiveSession();
                } else {
                  onExit();
                }
              }}
              aria-label={isAr ? 'خروج من الجلسة' : 'Exit Session'}
              title={therapyStarted ? (isAr ? 'إنهاء أو خروج' : 'Finish or Exit') : isAr ? 'خروج' : 'Exit'}
              className="w-8 h-8 rounded-xl bg-slate-800/90 hover:bg-rose-600 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Floating speech caption only when chart is hidden and not in welcome/therapy clutter */}
        {!activeDevice && !heldDevice && !nearbyDevice && speechCaption && panelHidden && sessionPhase !== 'welcome' && (
          <div dir="ltr" className="w-full flex justify-center">
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto max-w-[20rem] rounded-2xl bg-slate-950/92 border border-sky-400/35 text-white px-3 py-2 shadow-xl flex items-start justify-between gap-2"
            >
              <div className="min-w-0 text-xs leading-relaxed">
                <span className="font-extrabold text-sky-300 me-1.5">
                  {isAr ? c.patientNameAr : c.patientNameEn}:
                </span>
                <span className="text-slate-100 font-semibold">{speechCaption}</span>
              </div>
              <button
                type="button"
                onClick={() => setSpeechCaption(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-0.5 rounded-lg text-slate-400 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Contextual Proximity Actions when Clinical Chart is open (keeps top clear of posture dropdown & bottom clear of chart) */}
      {!panelHidden && !heldDevice && !activeDevice && sessionPhase !== 'welcome' && ((nearbyDevice && (nearbyDevice.canDeploy || nearbyDevice.isStationConsole)) || (handshakeReady && onHandshake)) && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onPointerDown={(e) => e.stopPropagation()}
          className="therason-tip-enter pointer-events-auto fixed inset-x-0 top-[3.85rem] z-40 flex flex-wrap items-center justify-center gap-2 px-3"
        >
          {handshakeReady && onHandshake && (
            <button
              type="button"
              onClick={onHandshake}
              className="h-9 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 border border-emerald-300 text-slate-950 shadow-xl flex items-center gap-1.5 text-xs font-black transition-colors cursor-pointer"
            >
              <Handshake className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'مصافحة' : 'Handshake'}</span>
            </button>
          )}
          {nearbyDevice && nearbyDevice.canDeploy && (
            <button
              type="button"
              onClick={() => onGrabDevice?.(nearbyDevice.instanceId || nearbyDevice.catalogId)}
              className="h-9 px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 border border-sky-300 text-slate-950 shadow-xl flex items-center gap-1.5 text-xs font-black transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{isAr ? 'استخدام' : 'Use'}</span>
              <span dir="ltr" className="text-[11px] font-bold opacity-85 whitespace-nowrap">
                {nearbyDevice.nameEn}
              </span>
            </button>
          )}
          {nearbyDevice && nearbyDevice.isStationConsole && (
            <button
              type="button"
              onClick={() => onOpenStationConsole?.(nearbyDevice.instanceId || nearbyDevice.catalogId)}
              className="h-9 px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 border border-cyan-300 text-slate-950 shadow-xl flex items-center gap-1.5 text-xs font-black transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'لوحة التحكم' : 'Control Panel'}</span>
              <span dir="ltr" className="text-[11px] font-bold opacity-85 whitespace-nowrap">
                {nearbyDevice.nameEn}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Fullscreen Physical Device Screen Overlay */}
      {!heldDevice && activeDevice && activeDevice.placementMode === 'bed' && activeDevice.hasScreen && screenExpanded && (
        <PhysicalDeviceController
          device={activeDevice}
          language={language}
          onUpdate={(next) => onUpdateActiveDevice?.(next)}
          onSelectProbeToPlace={(probeId) => {
            setScreenExpanded(false);
            onUpdateActiveDevice?.({
              ...activeDevice,
              screenTapped: false,
              selectedProbeId: probeId,
            });
          }}
          onPickUp={() => {
            setScreenExpanded(false);
            onGrabDevice?.(activeDevice.instanceId || activeDevice.catalogId);
          }}
          onReturn={() => {
            setScreenExpanded(false);
            onReturnDevice?.(activeDevice.instanceId || activeDevice.catalogId);
          }}
          onClose={() => {
            setScreenExpanded(false);
            onUpdateActiveDevice?.({
              ...activeDevice,
              screenTapped: false,
            });
          }}
        />
      )}

      {/* UNIFIED BOTTOM ACTION DOCK — single flex stack so FPP buttons NEVER overlap each other or the Virtual Joystick */}
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className={`pointer-events-none fixed inset-x-0 bottom-3 sm:bottom-4 z-40 flex flex-col gap-2 px-3 ${
          !showPcFppControls && panelHidden && sessionPhase !== 'welcome' && !activeDevice
            ? 'items-stretch pr-[8.5rem] sm:items-center sm:pr-[10rem]'
            : 'items-center'
        }`}
      >
        {/* Direct 3D Electrode / Probe Placement Guide Bar */}
        {!heldDevice &&
          activeDevice &&
          activeDevice.placementMode === 'bed' &&
          !screenExpanded &&
          activeDevice.selectedProbeId && (() => {
            const probes =
              activeDevice.probeAnchors && activeDevice.probeAnchors.length > 0
                ? activeDevice.probeAnchors
                : getDefaultProbeAnchors(activeDevice.sprite);
            const curProbe = probes.find((p) => p.id === activeDevice.selectedProbeId);
            const multiProbe = probes.length > 1;
            return (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto w-fit max-w-full rounded-2xl bg-slate-950/95 border border-emerald-400/70 px-3 py-2 text-white shadow-2xl flex flex-wrap items-center justify-center gap-2"
              >
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-black text-emerald-300">
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {getProbePromptCopy(
                    activeDevice.sprite,
                    activeDevice.selectedProbeId,
                    curProbe?.label ?? (isAr ? 'القطب' : 'Pad'),
                    hoverBodyZone,
                    isAr
                  )}
                </span>
              </div>

              {multiProbe && (
                <div dir="ltr" className="flex items-center gap-1">
                  {probes.map((p) => {
                    const isSel = activeDevice.selectedProbeId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onUpdateActiveDevice?.({
                            ...activeDevice,
                            screenTapped: false,
                            selectedProbeId: p.id,
                          })
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-black border cursor-pointer ${
                          isSel
                            ? 'bg-emerald-400 border-emerald-200 text-slate-950'
                            : p.placed
                              ? 'bg-sky-600/80 border-sky-400 text-white'
                              : 'bg-slate-800 border-white/15 text-slate-200'
                        }`}
                      >
                        {p.placed ? `✓ ${p.label}` : p.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeDevice.hasScreen ? (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateActiveDevice?.({
                      ...activeDevice,
                      selectedProbeId: null,
                      screenTapped: true,
                    });
                    setScreenExpanded(true);
                  }}
                  className="h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-black cursor-pointer"
                >
                  {isAr ? 'فتح الجهاز' : 'Machine'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateActiveDevice?.({
                      ...activeDevice,
                      selectedProbeId: null,
                    })
                  }
                  className="h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black cursor-pointer"
                >
                  {isAr ? 'تم ✓' : 'Done ✓'}
                </button>
              )}
            </div>
          );
        })()}

      {/* Proximity Actions Row (free-walk mode — cleanly stacked ABOVE the therapy card) */}
      {panelHidden && !heldDevice && !activeDevice && sessionPhase !== 'welcome' && ((nearbyDevice && (nearbyDevice.canDeploy || nearbyDevice.isStationConsole)) || (handshakeReady && onHandshake)) && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="therason-tip-enter pointer-events-auto flex flex-wrap items-center justify-center gap-2 max-w-full"
        >
          {handshakeReady && onHandshake && (
            <button
              type="button"
              onClick={onHandshake}
              className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 border border-emerald-300 text-slate-950 shadow-2xl flex items-center gap-1.5 text-xs font-black transition-colors cursor-pointer"
            >
              <Handshake className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'مصافحة' : 'Handshake'}</span>
              {showPcFppControls && (
                <kbd className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-mono">E</kbd>
              )}
            </button>
          )}
          {nearbyDevice && nearbyDevice.canDeploy && (
            <button
              type="button"
              onClick={() => onGrabDevice?.(nearbyDevice.instanceId || nearbyDevice.catalogId)}
              className="h-10 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 border border-sky-300 text-slate-950 shadow-2xl flex items-center gap-2 text-xs font-black transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{isAr ? 'استخدام' : 'Use'}</span>
              <span dir="ltr" className="text-[11px] font-bold opacity-85 whitespace-nowrap">
                {nearbyDevice.nameEn}
              </span>
              {showPcFppControls && (
                <kbd className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-mono">E</kbd>
              )}
            </button>
          )}
          {nearbyDevice && nearbyDevice.isStationConsole && (
            <button
              type="button"
              onClick={() => onOpenStationConsole?.(nearbyDevice.instanceId || nearbyDevice.catalogId)}
              className="h-10 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 border border-cyan-300 text-slate-950 shadow-2xl flex items-center gap-2 text-xs font-black transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'لوحة التحكم' : 'Control Panel'}</span>
              <span dir="ltr" className="text-[11px] font-bold opacity-85 whitespace-nowrap">
                {nearbyDevice.nameEn}
              </span>
              {showPcFppControls && (
                <kbd className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-mono">E</kbd>
              )}
            </button>
          )}
        </div>
      )}

      {/* Held Device Action Card */}
      {heldDevice && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="therason-tip-enter pointer-events-auto w-full max-w-[26rem] rounded-2xl bg-slate-950/95 border border-sky-400/40 px-3.5 py-2.5 text-white shadow-2xl flex flex-col gap-2"
        >
          <div className="text-[11.5px] font-bold text-slate-200 flex items-center justify-center gap-1.5 text-center flex-wrap">
            <span dir="ltr" className="text-sky-300 font-black">
              {heldDevice.nameEn}
            </span>
            <span className="text-slate-500">·</span>
            {heldDevice.nearBedPostureBlocked ? (
              <span className="text-amber-300">
                {isAr ? 'السرير لا يدعم وضعية الجهاز' : 'Bed posture unsupported'}
              </span>
            ) : heldDevice.nearBed ? (
              <span className="text-emerald-300">
                {isAr ? 'بجانب المريض · اضغط وضع' : 'Beside patient · Tap Place'}
              </span>
            ) : (
              <span className="text-slate-300">
                {isAr ? 'اقترب من السرير ثم اضغط وضع' : 'Walk to bed & tap Place'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPlaceHeldDevice?.()}
              className={`flex-1 h-10 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-lg border transition-colors cursor-pointer ${
                heldDevice.nearBed
                  ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-300 text-slate-950'
                  : 'bg-sky-500 hover:bg-sky-400 border-sky-300 text-slate-950'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {heldDevice.nearBed
                  ? isAr
                    ? 'وضع عند المريض'
                    : 'Place at Patient'
                  : isAr
                    ? 'وضع الجهاز'
                    : 'Place Device'}
              </span>
              {showPcFppControls && (
                <kbd className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-mono">E</kbd>
              )}
            </button>

            <button
              type="button"
              onClick={() => onReturnDevice?.(heldDevice.instanceId || heldDevice.catalogId)}
              title={isAr ? 'إرجاع لمكانه' : 'Return to standby'}
              className="h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-rose-600 border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 shadow transition-colors cursor-pointer shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'إرجاع' : 'Return'}</span>
            </button>
          </div>
        </div>
      )}

      {!heldDevice && activeDevice && activeDevice.placementMode === 'bed' && activeDevice.sprite === 'infrared_lamp' && !activeDevice.selectedProbeId && (
        <div
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-[min(95vw,25.5rem)] rounded-[18px] bg-gradient-to-b from-[#2f3642] via-[#202630] to-[#141820] border-2 border-[#545f72] shadow-[0_14px_34px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.18)] p-2 text-white space-y-1.5"
        >
          {/* Steel Column Chassis Top Plate */}
          <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-white/10">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full border border-black/60 shrink-0 ${
                  activeDevice.isRunning
                    ? 'bg-rose-500 shadow-[0_0_10px_#f43f5e]'
                    : 'bg-slate-600'
                }`}
              />
              <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="text-[11px] font-black tracking-wide text-slate-100 truncate">
                {isAr ? 'IR-250' : 'IR-250'}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* Hardware 7-Segment Timer Readout */}
              <div className="inline-flex items-center gap-1 rounded-md bg-[#090d12] border border-[#3a4354] px-1.5 py-0.5 font-mono text-[11px] shadow-inner">
                <button
                  type="button"
                  onClick={() => {
                    const m = Math.max(1, (activeDevice.deviceParams?.timerMin ?? 15) - 1);
                    onUpdateActiveDevice?.({
                      ...activeDevice,
                      deviceParams: {
                        ...(activeDevice.deviceParams ?? {}),
                        timerMin: m,
                        timerRemainingSec: m * 60,
                      },
                    });
                  }}
                  className="w-4 h-4 rounded bg-[#1d2430] hover:bg-[#2c3546] flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-2.5 h-2.5" />
                </button>
                <span className="font-black text-rose-400 tabular-nums px-0.5">
                  {formatTimerMmSs(activeDevice.deviceParams, 15)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const m = Math.min(45, (activeDevice.deviceParams?.timerMin ?? 15) + 1);
                    onUpdateActiveDevice?.({
                      ...activeDevice,
                      deviceParams: {
                        ...(activeDevice.deviceParams ?? {}),
                        timerMin: m,
                        timerRemainingSec: m * 60,
                      },
                    });
                  }}
                  className="w-4 h-4 rounded bg-[#1d2430] hover:bg-[#2c3546] flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              </div>

              {/* Illuminated Red Power Rocker */}
              <button
                type="button"
                onClick={() =>
                  onUpdateActiveDevice?.({
                    ...activeDevice,
                    isRunning: !activeDevice.isRunning,
                  })
                }
                className={`h-7 px-2 rounded-md text-[10px] font-black border-2 flex items-center gap-1 cursor-pointer shadow ${
                  activeDevice.isRunning
                    ? 'bg-rose-600 hover:bg-rose-500 border-rose-300 text-white shadow-[0_0_10px_rgba(244,63,94,0.45)]'
                    : 'bg-[#323a48] hover:bg-[#3f495a] border-[#5b677d] text-slate-100'
                }`}
              >
                {activeDevice.isRunning ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                <span>{activeDevice.isRunning ? (isAr ? 'إيقاف' : 'OFF') : isAr ? 'تشغيل' : 'ON'}</span>
              </button>

              <button
                type="button"
                onClick={() => onGrabDevice?.(activeDevice.instanceId || activeDevice.catalogId)}
                title={isAr ? 'نقل الجهاز' : 'Move'}
                className="h-7 w-7 rounded-md bg-[#252c38] hover:bg-sky-500 hover:text-slate-950 border border-white/15 flex items-center justify-center cursor-pointer"
              >
                <Hand className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => onReturnDevice?.(activeDevice.instanceId || activeDevice.catalogId)}
                title={isAr ? 'إرجاع لمكانه' : 'Return'}
                className="h-7 w-7 rounded-md bg-rose-700 hover:bg-rose-600 border border-rose-400/50 text-white flex items-center justify-center cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => onCloseActiveDevice?.()}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="h-7 w-7 rounded-md bg-[#2a313d] hover:bg-[#384152] border border-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Control Box Deck: Motorized Gimbal Joystick + Intensity & Distance Faders */}
          {(() => {
            const distCm = Math.round((activeDevice.irDistance ?? 0.52) * 100);
            const irPct = Math.round((activeDevice.irIntensity ?? 0.85) * 100);
            const zoneBadge =
              distCm < 42
                ? isAr
                  ? '⚠ قريب جداً (حرارة عالية)'
                  : '⚠ TOO CLOSE (<42cm)'
                : distCm <= 60
                  ? isAr
                    ? '● مسافة علاجية آمنة'
                    : '● OPTIMAL 45–60 cm'
                  : isAr
                    ? '○ بعيد (جرعة خفيفة)'
                    : '○ FAR (>60cm)';
            const zoneColor =
              distCm < 42 ? 'text-amber-400' : distCm <= 60 ? 'text-emerald-400' : 'text-sky-300';
            return (
              <>
                <div className="rounded-xl bg-[#161a22] border border-[#3a4354] px-2.5 py-1.5 flex items-center justify-between gap-2.5 shadow-inner">
                  <div className="flex flex-col items-center gap-0.5 shrink-0">
                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-300">
                      {isAr ? 'التوجيه' : 'AIM'}
                    </span>
                    <IrAimJoystick
                      activeDevice={activeDevice}
                      isAr={isAr}
                      onUpdate={(next) => onUpdateActiveDevice?.(next)}
                    />
                  </div>

                  <div className="h-16 w-[1px] bg-white/10 shrink-0" />

                  <div className="flex flex-col justify-center gap-1.5 flex-1 min-w-0">
                    <IrHardwareFader
                      label={isAr ? 'الشدة' : 'INTENSITY'}
                      valueText={`${irPct}%`}
                      value={irPct}
                      min={15}
                      max={100}
                      step={5}
                      accentClass="bg-rose-500"
                      onChange={(valPct) =>
                        onUpdateActiveDevice?.({
                          ...activeDevice,
                          irIntensity: Number((valPct / 100).toFixed(2)),
                        })
                      }
                    />

                    <IrHardwareFader
                      label={isAr ? 'المسافة' : 'DISTANCE'}
                      valueText={`${distCm} cm`}
                      value={distCm}
                      min={36}
                      max={102}
                      step={4}
                      accentClass="bg-amber-500"
                      onChange={(cm) => {
                        const nextD = Number((cm / 100).toFixed(2));
                        onUpdateActiveDevice?.({
                          ...activeDevice,
                          irDistance: nextD,
                          closeRange: nextD <= 0.6,
                        });
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[9px] font-bold px-1">
                  <span className={zoneColor}>{zoneBadge}</span>
                  <span className="text-slate-400">
                    {hoverBodyZone
                      ? isAr
                        ? `توجيه الأشعة نحو: ${hoverBodyZone.ar}`
                        : `Aim beam at: ${hoverBodyZone.en}`
                      : isAr
                        ? 'حدد العضلة أو المفصل لتوجيه الأشعة'
                        : 'Select muscle/joint to aim IR beam'}
                  </span>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* Room-placed device bar (too far from bed — no patient treatment options until moved closer) */}
      {!heldDevice && activeDevice && activeDevice.placementMode === 'room' && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-fit max-w-full rounded-2xl bg-slate-950/95 border border-sky-400/35 px-3 py-2 text-white shadow-2xl flex flex-wrap items-center justify-center gap-2"
        >
          <div className="flex items-center gap-2 text-[11px] font-bold px-1">
            <span dir="ltr" className="font-black text-sky-300 whitespace-nowrap">
              {activeDevice.nameEn}
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="text-amber-300 whitespace-nowrap">
              {isAr
                ? 'بعيد عن سرير المريض — قرّبه أولاً'
                : 'Far from patient bed — move closer first'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onGrabDevice?.(activeDevice.instanceId || activeDevice.catalogId)}
              className="h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-black flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Hand className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'حمل وتقريب' : 'Move Closer'}</span>
            </button>

            <button
              type="button"
              onClick={() => onReturnDevice?.(activeDevice.instanceId || activeDevice.catalogId)}
              title={isAr ? 'إرجاع لمكانه' : 'Return'}
              className="h-8 px-2.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'إرجاع' : 'Return'}</span>
            </button>

            <button
              type="button"
              onClick={() => onCloseActiveDevice?.()}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="h-8 w-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {!heldDevice && activeDevice && activeDevice.placementMode === 'bed' && activeDevice.sprite !== 'infrared_lamp' && !activeDevice.selectedProbeId && !(activeDevice.hasScreen && screenExpanded) && (
        <div
          dir="ltr"
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-fit max-w-full rounded-2xl bg-slate-950/95 border border-sky-400/40 px-3 py-2 text-white shadow-2xl flex flex-wrap items-center justify-center gap-1.5"
        >
          <span className="text-[11px] font-black text-sky-300 px-1 flex items-center gap-1.5 whitespace-nowrap">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                activeDevice.isRunning ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{activeDevice.nameEn}</span>
            {activeDevice.hasScreen && (
              <span className="font-mono text-emerald-300 text-[10px] px-1 rounded bg-slate-900 border border-white/10">
                {formatTimerMmSs(activeDevice.deviceParams, 15)}
              </span>
            )}
            {isContinuousHandheldDevice(activeDevice.sprite) &&
              activeDevice.probeAnchors?.some((p) => p.placed) && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 px-1.5 py-0.5 text-[9px] font-black text-emerald-300">
                  <Hand className="w-2.5 h-2.5 shrink-0" />
                  <span>{isAr ? 'ممسك بالرأس' : 'Holding'}</span>
                </span>
              )}
          </span>

          {activeDevice.hasScreen && (
            <button
              type="button"
              onClick={() => {
                onUpdateActiveDevice?.({
                  ...activeDevice,
                  selectedProbeId: null,
                  screenTapped: true,
                });
                setScreenExpanded(true);
              }}
              className="h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 border border-sky-300 text-slate-950 text-[11px] font-black flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'الجهاز' : 'Machine'}</span>
            </button>
          )}

          {activeDevice.supportsProbes && (
            <button
              type="button"
              onClick={() => {
                const probes =
                  activeDevice.probeAnchors && activeDevice.probeAnchors.length > 0
                    ? activeDevice.probeAnchors
                    : getDefaultProbeAnchors(activeDevice.sprite);
                const nextId =
                  activeDevice.selectedProbeId
                    ? null
                    : probes.find((p) => !p.placed)?.id ?? probes[0]?.id ?? null;
                onUpdateActiveDevice?.({
                  ...activeDevice,
                  selectedProbeId: nextId,
                });
              }}
              className="h-8 px-3 rounded-lg border bg-slate-900 hover:bg-emerald-600 border-emerald-400/50 text-emerald-300 hover:text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isContinuousHandheldDevice(activeDevice.sprite)
                  ? activeDevice.probeAnchors?.some((p) => p.placed)
                    ? isAr
                      ? 'تغيير الموضع'
                      : 'Re-aim'
                    : isAr
                      ? 'الموضع'
                      : 'Aim'
                  : isAr
                    ? 'الأقطاب'
                    : 'Probes'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateActiveDevice?.({
                ...activeDevice,
                isRunning: !activeDevice.isRunning,
              })
            }
            className={`h-8 px-3 rounded-lg text-[11px] font-black border flex items-center gap-1 transition-colors cursor-pointer ${
              activeDevice.isRunning
                ? 'bg-amber-500 hover:bg-amber-400 border-amber-300 text-slate-950'
                : 'bg-emerald-500 hover:bg-emerald-400 border-emerald-300 text-slate-950'
            }`}
          >
            {activeDevice.isRunning ? (
              <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            )}
            <span>
              {activeDevice.isRunning
                ? isAr
                  ? 'إيقاف'
                  : 'Stop'
                : activeDevice.sprite === 'pt_toolkit_cart'
                  ? isAr
                    ? 'قياس'
                    : 'Measure'
                  : isAr
                    ? 'تشغيل'
                    : 'Start'}
            </span>
          </button>

          {(activeDevice.sprite === 'hand_rehab_table' ||
            activeDevice.sprite === 'pt_toolkit_cart' ||
            activeDevice.sprite === 'ball_rack') && (() => {
            const tools =
              activeDevice.sprite === 'hand_rehab_table'
                ? ['PEGBOARD', 'PUTTY', 'DYNAMOMETER']
                : activeDevice.sprite === 'pt_toolkit_cart'
                  ? ['GONIOMETER', 'REFLEX', 'IASTM', 'TAPE']
                  : ['CORE STABILITY', 'PELVIC TILT', 'SCAPULAR'];
            const curTool =
              activeDevice.deviceParams?.tool ?? getDefaultDeviceParams(activeDevice.sprite).tool ?? tools[0];
            return tools.map((tl) => (
              <button
                key={tl}
                type="button"
                onClick={() =>
                  onUpdateActiveDevice?.({
                    ...activeDevice,
                    isRunning: true,
                    deviceParams: { ...(activeDevice.deviceParams ?? {}), tool: tl },
                  })
                }
                className={`h-8 px-2.5 rounded-lg text-[10.5px] font-extrabold border cursor-pointer ${
                  curTool === tl
                    ? 'bg-sky-500 border-sky-300 text-slate-950'
                    : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-200'
                }`}
              >
                {tl}
              </button>
            ));
          })()}

          {activeDevice.sprite !== 'magnetotherapy' &&
            activeDevice.sprite !== 'tilt_table' &&
            activeDevice.sprite !== 'traction_table' &&
            activeDevice.sprite !== 'exercise_bike' &&
            activeDevice.sprite !== 'treadmill' &&
            activeDevice.sprite !== 'parallel_bars' &&
            activeDevice.sprite !== 'wall_bars' &&
            activeDevice.sprite !== 'multi_gym_pulley' && (
            <>
              <button
                type="button"
                onClick={() => onGrabDevice?.(activeDevice.instanceId || activeDevice.catalogId)}
                title={isAr ? 'نقل الجهاز' : 'Move'}
                className="h-8 w-8 rounded-lg bg-slate-800 hover:bg-sky-500 hover:text-slate-950 border border-white/15 text-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onReturnDevice?.(activeDevice.instanceId || activeDevice.catalogId)}
                title={isAr ? 'إرجاع لمكانه' : 'Return'}
                className="h-8 w-8 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => onCloseActiveDevice?.()}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="h-8 w-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Welcome Entry Card with Clear 5-Step Clinical Loop */}
      {sessionPhase === 'welcome' && panelHidden && !activeDevice && !heldDevice && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[31rem] rounded-2xl bg-slate-950/96 border border-sky-400/40 px-4 py-3.5 text-white shadow-2xl flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-black text-sky-300">
                <Stethoscope className="w-4 h-4 shrink-0" />
                <span className="truncate">{isAr ? c.patientNameAr : c.patientNameEn}</span>
                <span className="text-slate-500">·</span>
                <span className="tabular-nums text-slate-200 font-bold shrink-0">
                  {c.age} {isAr ? 'سنة' : 'y'}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] leading-snug text-slate-100 font-semibold">
                {isAr ? c.chiefComplaintAr : c.chiefComplaintEn}
              </p>
            </div>
            <span
              dir="ltr"
              className="text-[11px] font-mono font-black text-rose-300 tabular-nums shrink-0 pt-0.5"
            >
              VAS {c.vasPain}/10
            </span>
          </div>

          {/* Crystal-Clear 5-Step Roadmap */}
          <div className="grid grid-cols-5 gap-1 pt-2 border-t border-white/10">
            {stepDefs.map((s) => {
              const StepIcon = s.Icon;
              return (
                <div
                  key={s.id}
                  className="flex flex-col items-center gap-1 text-center text-slate-300"
                >
                  <div className="w-8 h-8 rounded-xl bg-slate-900 border border-white/12 flex items-center justify-center text-sky-300">
                    <StepIcon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-bold leading-tight truncate max-w-full">
                    {isAr ? s.tabAr : s.tabEn}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {handshakeReady && onHandshake && (
              <button
                type="button"
                onClick={onHandshake}
                className="h-11 px-3.5 rounded-xl bg-slate-800 hover:bg-emerald-600 border border-white/15 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <Handshake className="w-4 h-4 shrink-0" />
                <span>{isAr ? 'مصافحة' : 'Greet'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSessionPhase('assess');
                setStep('history');
                setPanelHidden(false);
                setSpeechCaption(null);
              }}
              className="flex-1 h-11 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-colors"
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>{isAr ? 'ابدأ الجلسة وأخذ التاريخ' : 'Start Session & History'}</span>
              {isAr ? (
                <ArrowLeft className="w-4 h-4 shrink-0" />
              ) : (
                <ArrowRight className="w-4 h-4 shrink-0" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Clean Active 3D Therapy Guide Bar (when walking freely inside the room) */}
      {sessionPhase === 'therapy' && panelHidden && !activeDevice && !heldDevice && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[31rem] rounded-2xl bg-slate-950/96 border border-emerald-400/50 px-3.5 py-2.5 text-white shadow-2xl flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <span className="flex items-center gap-1.5 text-emerald-300 font-black min-w-0 truncate">
              <Activity className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {usedDeviceLogs.length > 0
                  ? isAr
                    ? `تم تطبيق ${usedDeviceLogs.length} جهاز — جاهز لإنهاء الجلسة`
                    : `${usedDeviceLogs.length} device(s) applied — ready to finish`
                  : isAr
                    ? `الهدف: ${deviceGuidance.regionLabelAr} · ${deviceGuidance.idealDurationMin}–${deviceGuidance.idealDurationMax} د`
                    : `Target: ${deviceGuidance.regionLabelEn} · ${deviceGuidance.idealDurationMin}–${deviceGuidance.idealDurationMax} min`}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPanelHidden(false);
                setStep('treat');
              }}
              className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-100 text-[11px] font-extrabold cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <ClipboardList className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'دليل العلاج' : 'Guide'}</span>
            </button>
            <button
              type="button"
              disabled={evaluating}
              onClick={runFinalEvaluation}
              className="flex-1 h-10 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow cursor-pointer"
            >
              <Award className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {evaluating
                  ? isAr
                    ? 'جارٍ إعداد التقرير...'
                    : 'Building Report...'
                  : isAr
                    ? 'إكمال الجلسة وعرض التقرير'
                    : 'Finish & View Report'}
              </span>
            </button>
          </div>
        </div>
      )}
      </div>

      {/* Corner Virtual Joystick (touch only) OR PC Controls Hint + Spacious 5-Step Clinical Chart */}
      {!activeDevice && (
        <div dir="ltr" className="relative w-full h-0">
          {!showPcFppControls ? (
            <div
              className={`fixed right-3 bottom-3 sm:right-5 sm:bottom-5 z-30 transition-all ${
                panelHidden && sessionPhase !== 'welcome' ? 'block' : 'hidden'
              }`}
            >
              <VirtualJoystick isAr={isAr} isNight={isNight} moveInputRef={moveInputRef} />
            </div>
          ) : sessionPhase === 'therapy' || (sessionPhase === 'assess' && !panelHidden) ? (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto fixed left-4 bottom-4 z-30 hidden xl:flex flex-col gap-1.5 max-w-[24rem] rounded-2xl bg-slate-950/94 border border-white/15 px-3.5 py-2.5 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 text-[11px] font-black text-sky-300">
                <span className="flex items-center gap-1.5">
                  <Crosshair className="w-3.5 h-3.5" />
                  {isAr ? 'تحكم الحاسوب' : 'PC First-Person Controls'}
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  {isAr ? 'F أو كليك يمين: الماوس' : 'F / Right-Click: Mouse Look'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] font-bold text-slate-200">
                <span className="inline-flex items-center gap-1"><kbd dir="ltr" className="font-mono text-cyan-300">WASD</kbd> {isAr ? 'مشي' : 'Walk'}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1"><kbd dir="ltr" className="font-mono text-cyan-300">E</kbd> {isAr ? 'تفاعل' : 'Interact'}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1"><kbd dir="ltr" className="font-mono text-cyan-300">1-5</kbd> {isAr ? 'الخطوات' : 'Steps'}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1"><kbd dir="ltr" className="font-mono text-cyan-300">H</kbd> {isAr ? 'الملف' : 'Chart'}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1"><kbd dir="ltr" className="font-mono text-cyan-300">P</kbd> {isAr ? 'الوضعية' : 'Posture'}</span>
              </div>
            </div>
          ) : null}

          {/* Unified Clinical Chart Drawer */}
          {!panelHidden && (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              onPointerDown={(e) => e.stopPropagation()}
              className={`pointer-events-auto fixed bottom-2 inset-x-2 sm:inset-x-auto sm:right-4 sm:bottom-4 z-35 rounded-2xl border shadow-2xl overflow-hidden flex flex-col transition-[max-height,width] duration-200 ${
                chartExpanded
                  ? 'sm:w-[min(calc(100vw-8.5rem),42rem)] lg:w-[min(46vw,43rem)] max-h-[82vh] sm:max-h-[88vh] lg:max-h-[calc(100vh-5.5rem)]'
                  : 'sm:w-[min(calc(100vw-8.5rem),37rem)] lg:w-[min(42vw,38rem)] max-h-[66vh] sm:max-h-[72vh] lg:max-h-[78vh]'
              } ${surfaceCls}`}
            >
              {/* Crisp Chart Header */}
              <div
                className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${
                  isNight ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-500 flex items-center justify-center shrink-0">
                    <currentStepMeta.Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-black leading-tight truncate">
                      {isAr ? currentStepMeta.labelAr : currentStepMeta.labelEn}
                    </div>
                    <div className="text-[10.5px] font-semibold opacity-65 tabular-nums truncate">
                      {isAr
                        ? `الخطوة ${currentStepMeta.num} من 5`
                        : `Step ${currentStepMeta.num} of 5`}
                      {' · '}
                      <span dir="ltr">VAS {c.vasPain}/10</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setChartExpanded((v) => !v)}
                    aria-label={chartExpanded ? (isAr ? 'حجم عادي' : 'Compact') : isAr ? 'توسيع النافذة' : 'Expand'}
                    className={`h-9 px-2.5 rounded-xl border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                      isNight
                        ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    {chartExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">
                      {chartExpanded ? (isAr ? 'تصغير' : 'Compact') : isAr ? 'توسيع' : 'Expand'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanelHidden(true)}
                    aria-label={isAr ? 'مشاهدة الغرفة' : 'Room View'}
                    className={`h-9 px-2.5 rounded-xl border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                      isNight
                        ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-sky-300'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-sky-700'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{isAr ? 'الغرفة' : 'Walk'}</span>
                  </button>
                </div>
              </div>

              {/* Crisp 5-Step Icon + Label Navigation Bar */}
              <div
                className={`px-2.5 py-2 border-b shrink-0 grid grid-cols-5 gap-1.5 ${
                  isNight ? 'border-slate-800 bg-slate-900/70' : 'border-slate-200 bg-slate-100'
                }`}
              >
                {stepDefs.map((s) => {
                  const active = step === s.id;
                  const StepIcon = s.Icon;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={s.disabled}
                      onClick={() => {
                        setStep(s.id);
                        setSpeechCaption(null);
                      }}
                      className={`py-1.5 px-1 rounded-xl border transition-colors flex flex-col items-center justify-center gap-1 min-h-[3.1rem] ${
                        active
                          ? 'bg-sky-500 border-sky-400 text-slate-950 shadow-sm cursor-pointer'
                          : s.disabled
                            ? isNight
                              ? 'bg-slate-950/40 border-slate-800/70 text-slate-600 cursor-not-allowed'
                              : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            : s.done
                              ? isNight
                                ? 'bg-emerald-950/45 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/50 cursor-pointer'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                              : isNight
                                ? 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800 cursor-pointer'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <span className="relative flex items-center justify-center">
                        {s.done && !active ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : s.disabled ? (
                          <Lock className="w-3.5 h-3.5 opacity-70" />
                        ) : (
                          <StepIcon className="w-4 h-4" />
                        )}
                      </span>
                      <span className="text-[10.5px] font-black leading-none whitespace-nowrap">
                        {isAr ? s.tabAr : s.tabEn}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Step Body */}
              <div className="p-3 sm:p-4 overflow-y-auto custom-scroll space-y-3 flex-1">
                {/* STEP 1: HISTORY TAKING */}
                {step === 'history' && (
                  <div className="space-y-3">
                    <div
                      className={`rounded-xl border px-3 py-2.5 flex items-start justify-between gap-2 text-xs ${
                        isNight ? 'bg-sky-950/35 border-sky-800/60 text-sky-100' : 'bg-sky-50 border-sky-200 text-sky-950'
                      }`}
                    >
                      <div className="leading-relaxed font-semibold">
                        {isAr
                          ? 'اختر القسم أدناه واضغط على أي سؤال لتتحدث مع المريض وتسمع رده مباشرة.'
                          : 'Pick a section below and tap any question to interview the patient.'}
                      </div>
                      <span dir="ltr" className="font-mono font-black text-sky-500 tabular-nums shrink-0">
                        {askedIds.length}/{categorizedHistory.length}
                      </span>
                    </div>

                    {/* 4 Clear History Category Tabs */}
                    <div
                      className={`grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl border ${
                        isNight ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
                      }`}
                    >
                      {HISTORY_CATEGORIES.map((cat) => {
                        const catQs = categorizedHistory.filter((q) => q.category === cat.id);
                        const catAsked = catQs.filter((q) => askedIds.includes(q.id)).length;
                        const activeCat = historyCategory === cat.id;
                        const allAsked = catAsked === catQs.length && catQs.length > 0;
                        const isRfCat = cat.id === 'redflags';
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setHistoryCategory(cat.id)}
                            className={`px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between gap-1.5 cursor-pointer min-h-[2.6rem] ${
                              activeCat
                                ? 'bg-sky-500 text-slate-950 shadow-sm'
                                : isNight
                                  ? 'text-slate-200 hover:bg-slate-800'
                                  : 'text-slate-800 hover:bg-white'
                            }`}
                          >
                            <div className="min-w-0 text-start">
                              <div className="text-[11px] font-black leading-tight flex items-center gap-1">
                                {isRfCat && !activeCat && (
                                  <ShieldAlert className="w-3 h-3 text-amber-500 shrink-0" />
                                )}
                                <span className="truncate">{isAr ? cat.labelAr : cat.shortEn}</span>
                              </div>
                            </div>
                            <span
                              dir="ltr"
                              className={`text-[10.5px] font-mono font-black tabular-nums shrink-0 ${
                                activeCat
                                  ? 'text-slate-950/80'
                                  : allAsked
                                    ? 'text-emerald-500'
                                    : 'opacity-65'
                              }`}
                            >
                              {catAsked}/{catQs.length}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {activeHistoryQuestions.map((item) => {
                      const isOpen = openQuestionId === item.id;
                      const wasAsked = askedIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border transition-colors overflow-hidden ${
                            isOpen
                              ? isNight
                                ? 'border-sky-500/80 bg-sky-950/40'
                                : 'border-sky-400 bg-sky-50'
                              : isNight
                                ? 'border-slate-800 bg-slate-900/85'
                                : 'border-slate-200 bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleQuestion(item)}
                            className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-start cursor-pointer"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[12.5px] sm:text-[13px] font-extrabold leading-snug">
                                {isAr ? item.qAr : item.qEn}
                              </div>
                              <div
                                dir="ltr"
                                className="text-[10px] font-mono font-bold uppercase tracking-wide opacity-55 text-start"
                              >
                                {item.tagEn}
                              </div>
                            </div>
                            <span className="shrink-0 flex items-center gap-1.5">
                              {wasAsked && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                              )}
                              {isOpen ? (
                                <ChevronUp className="w-4 h-4 text-sky-500" />
                              ) : (
                                <ChevronDown className="w-4 h-4 opacity-60" />
                              )}
                            </span>
                          </button>
                          {isOpen && (
                            <div
                              className={`px-3.5 pb-3 pt-2.5 text-xs sm:text-[12.5px] font-semibold leading-relaxed border-t ${
                                isNight
                                  ? 'border-sky-800/60 text-slate-100 bg-slate-950/60'
                                  : 'border-sky-200 text-slate-800 bg-white'
                              }`}
                            >
                              <div className="text-[10.5px] font-black text-sky-500 mb-0.5">
                                {isAr ? `رد ${c.patientNameAr}:` : `${c.patientNameEn}'s reply:`}
                              </div>
                              {isAr ? item.aAr : item.aEn}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {!hasAskedRedFlagQs && askedIds.length >= 1 && (
                      <button
                        type="button"
                        onClick={() => setHistoryCategory('redflags')}
                        className={`w-full rounded-xl border px-3 py-2.5 text-xs font-extrabold flex items-center justify-between gap-2 cursor-pointer ${
                          isNight
                            ? 'bg-amber-950/40 border-amber-700/70 text-amber-200 hover:bg-amber-950/60'
                            : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>
                            {isAr
                              ? 'مهم: لا تنسَ سؤال المريض عن علامات الخطر'
                              : 'Tip: Don’t skip Red Flag screening questions'}
                          </span>
                        </span>
                        <span className="underline shrink-0">{isAr ? 'انتقل للقسم' : 'Ask'}</span>
                      </button>
                    )}
                  </div>
                )}

                {/* STEP 2: PHYSICAL EXAM & SAFETY SCREENING */}
                {step === 'exam' && (
                  <div className="space-y-3">
                    {/* Vitals Strip (unboxed tabular numerals) */}
                    <div
                      dir="ltr"
                      className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono font-bold tabular-nums ${
                        isNight ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <span>BP {c.vitals?.bp ?? '120/78'}</span>
                      <span className="opacity-35">·</span>
                      <span>HR {c.vitals?.hr ?? 74}</span>
                      <span className="opacity-35">·</span>
                      <span>SpO2 {c.vitals?.spo2 ?? 98}%</span>
                      <span className="opacity-35">·</span>
                      <span>{c.vitals?.temp ?? '36.7°C'}</span>
                      <span className="opacity-35">·</span>
                      <span className="text-rose-500 font-black">VAS {c.vasPain}/10</span>
                    </div>

                    {/* Objective Tests Section */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-extrabold px-0.5">
                        <span className="flex items-center gap-1.5 text-sky-500">
                          <Stethoscope className="w-4 h-4" />
                          <span>
                            {isAr ? 'أ. الاختبارات السريرية والفحص الحركي' : 'A. Physical & Special Tests'}
                          </span>
                        </span>
                        <span dir="ltr" className="font-mono tabular-nums opacity-70">
                          {revealedTests.length}/{c.objectiveTests.length}
                        </span>
                      </div>

                      {c.objectiveTests.map((test) => {
                        const revealed = revealedTests.includes(test.id);
                        const catLabel = OBJECTIVE_CATEGORY_EN[test.category] ?? 'TEST';
                        return (
                          <div
                            key={test.id}
                            className={`rounded-xl border overflow-hidden ${
                              isNight ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleObjectiveTest(test.id)}
                              className="w-full p-3 flex items-center justify-between gap-2.5 text-start cursor-pointer"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <Activity className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                                <div className="min-w-0 space-y-0.5">
                                  <div className="text-xs sm:text-[13px] font-black leading-snug">
                                    {isAr ? test.nameAr : test.nameEn}
                                  </div>
                                  <div
                                    dir="ltr"
                                    className="text-[10px] font-mono font-bold uppercase opacity-55 text-start"
                                  >
                                    {test.nameEn} · {catLabel}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`text-[10.5px] font-black px-2.5 py-1 rounded-lg border shrink-0 flex items-center gap-1 ${
                                  revealed
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                                    : 'border-sky-500/40 bg-sky-500/10 text-sky-500'
                                }`}
                              >
                                {revealed ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    {isAr ? 'تم' : 'Done'}
                                  </>
                                ) : (
                                  isAr ? 'تنفيذ' : 'Run'
                                )}
                              </span>
                            </button>
                            {revealed && (
                              <div
                                className={`px-3.5 py-2.5 text-xs font-semibold leading-relaxed border-t space-y-1 ${
                                  test.isPositive
                                    ? isNight
                                      ? 'bg-amber-950/45 text-amber-100 border-amber-800/70'
                                      : 'bg-amber-50 text-amber-950 border-amber-200'
                                    : isNight
                                      ? 'bg-emerald-950/45 text-emerald-100 border-emerald-800/70'
                                      : 'bg-emerald-50 text-emerald-950 border-emerald-200'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 text-[11px] font-black">
                                  {test.isPositive ? (
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                  )}
                                  <span>
                                    {test.isPositive
                                      ? isAr
                                        ? 'نتيجة إيجابية (علامة مهمة)'
                                        : 'Positive Finding'
                                      : isAr
                                        ? 'نتيجة سلبية (طبيعي)'
                                        : 'Negative / Intact'}
                                  </span>
                                </div>
                                <div>{isAr ? test.findingAr : test.findingEn}</div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Safety / Red Flag Decision */}
                    <div
                      className={`rounded-xl border p-3 space-y-2.5 ${
                        isNight ? 'bg-slate-900/90 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-black text-amber-500">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <span>
                            {isAr ? 'ب. قرار السلامة وفرز علامات الخطر' : 'B. Safety & Red Flag Decision'}
                          </span>
                        </div>
                        {!hasAskedRedFlagQs && (
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryCategory('redflags');
                              setStep('history');
                            }}
                            className="text-[11px] font-black text-amber-500 underline cursor-pointer shrink-0"
                          >
                            {isAr ? 'اسأل عن الخطر' : 'Ask History'}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectRedFlag('safe')}
                          className={`p-3 rounded-xl border-2 text-start flex items-start gap-2.5 transition-colors cursor-pointer ${
                            redFlagChoice === 'safe'
                              ? 'border-emerald-500 bg-emerald-500/15'
                              : isNight
                                ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs sm:text-[13px] font-black">
                              {isAr ? 'آمن للعلاج الطبيعي' : 'Cleared for PT'}
                            </div>
                            <div className="text-[11px] opacity-75 leading-snug">
                              {isAr ? 'لا توجد مؤشرات خطرة' : 'No red flags found'}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSelectRedFlag('refer')}
                          className={`p-3 rounded-xl border-2 text-start flex items-start gap-2.5 transition-colors cursor-pointer ${
                            redFlagChoice === 'refer'
                              ? 'border-rose-500 bg-rose-500/15'
                              : isNight
                                ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs sm:text-[13px] font-black">
                              {isAr ? 'إحالة طبية عاجلة' : 'Urgent Referral'}
                            </div>
                            <div className="text-[11px] opacity-75 leading-snug">
                              {isAr ? 'اشتباه علامات خطر' : 'Hold PT & refer'}
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 3: DIAGNOSIS & TREATMENT PLAN */}
                {step === 'plan' && (
                  <div className="space-y-3.5">
                    {/* A. Primary Diagnosis */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-black text-sky-500 px-0.5">
                        <span className="flex items-center gap-1.5">
                          <FileCheck2 className="w-4 h-4" />
                          <span>
                            {isAr ? 'أ. اختر التشخيص السريري الأنسب:' : 'A. Select Primary Diagnosis:'}
                          </span>
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {c.diagnosisOptions.map((d) => {
                          const isPicked = selectedDiag === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => setSelectedDiag(d.id)}
                              className={`w-full text-start p-3 rounded-xl border-2 transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                                isPicked
                                  ? 'border-sky-500 bg-sky-500/15'
                                  : isNight
                                    ? 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs sm:text-[13px] font-black leading-snug">
                                  {isAr ? d.labelAr : d.labelEn}
                                </div>
                                {isAr && (
                                  <div dir="ltr" className="text-[10.5px] font-mono opacity-60 text-start">
                                    {d.labelEn}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                  isPicked
                                    ? 'border-sky-500 bg-sky-500 text-slate-950'
                                    : isNight
                                      ? 'border-slate-700'
                                      : 'border-slate-300'
                                }`}
                              >
                                {isPicked && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* B. Primary Treatment Strategy */}
                    <div className="space-y-2">
                      <div className="text-xs font-black text-emerald-500 px-0.5">
                        {isAr ? 'ب. الاستراتيجية العلاجية:' : 'B. Primary Treatment Strategy:'}
                      </div>
                      <div className="space-y-1.5">
                        {c.treatmentOptions.map((t) => {
                          const picked = selectedTx === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setSelectedTx(t.id)}
                              className={`w-full text-start p-3 rounded-xl border-2 flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                                picked
                                  ? 'border-emerald-500 bg-emerald-500/15'
                                  : isNight
                                    ? 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs sm:text-[13px] font-black leading-snug">
                                  {isAr ? t.labelAr : t.labelEn}
                                </div>
                                {isAr && (
                                  <div dir="ltr" className="text-[10.5px] font-mono opacity-60 text-start">
                                    {t.labelEn}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                                  picked
                                    ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                                    : isNight
                                      ? 'border-slate-700'
                                      : 'border-slate-300'
                                }`}
                              >
                                {picked && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* C. Sessions, Modalities & Home Program */}
                    <div
                      className={`rounded-xl border p-3 space-y-3 ${
                        isNight ? 'bg-slate-900/90 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-black text-sky-500">
                          <SlidersHorizontal className="w-4 h-4" />
                          <span>
                            {isAr ? 'ج. الجلسات والأجهزة والبرنامج المنزلي' : 'C. Sessions, Modalities & Home Plan'}
                          </span>
                        </div>
                        <span dir="ltr" className="text-[11px] font-mono font-bold opacity-75 tabular-nums">
                          {plannedSessions}× · {frequencyPerWeek}/wk
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div
                          className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                            isNight ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'
                          }`}
                        >
                          <span className="text-[11.5px] font-extrabold">
                            {isAr ? 'عدد الجلسات' : 'Sessions'}
                          </span>
                          <div dir="ltr" className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPlannedSessions((v) => Math.max(0, v - 1))}
                              aria-label="Decrease sessions"
                              className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                                isNight ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-100'
                              }`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-mono font-black tabular-nums">
                              {plannedSessions}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPlannedSessions((v) => Math.min(20, v + 1))}
                              aria-label="Increase sessions"
                              className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                                isNight ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-100'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div
                          className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-1.5 ${
                            isNight ? 'bg-slate-950/70 border-slate-800' : 'bg-white border-slate-200'
                          }`}
                        >
                          <span className="text-[11.5px] font-extrabold">
                            {isAr ? 'أسبوعياً' : 'Freq/wk'}
                          </span>
                          <div dir="ltr" className="flex items-center gap-1">
                            {([2, 3, 5] as const).map((fq) => (
                              <button
                                key={fq}
                                type="button"
                                onClick={() => setFrequencyPerWeek(fq)}
                                className={`h-8 px-2.5 rounded-lg text-[11px] font-mono font-black border cursor-pointer tabular-nums ${
                                  frequencyPerWeek === fq
                                    ? 'bg-sky-500 border-sky-400 text-slate-950'
                                    : isNight
                                      ? 'border-slate-700 bg-slate-800 text-slate-300'
                                      : 'border-slate-200 bg-slate-100 text-slate-700'
                                }`}
                              >
                                {fq}x
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {PRESCRIPTION_MODALITIES.map((mod) => {
                          const active = selectedModalities.includes(mod.id);
                          return (
                            <button
                              key={mod.id}
                              type="button"
                              onClick={() => toggleModality(mod.id)}
                              className={`rounded-xl border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                                active
                                  ? 'border-emerald-500 bg-emerald-500/15'
                                  : isNight
                                    ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-black leading-tight">
                                  {isAr ? mod.subAr : mod.nameEn}
                                </span>
                                {active && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                              </div>
                              <div dir="ltr" className="text-[10px] font-mono opacity-60 leading-snug mt-0.5 text-start">
                                {isAr ? mod.nameEn : mod.subEn}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                        {HOME_PRECAUTION_OPTIONS.map((prec) => {
                          const active = homePrecautions.includes(prec.id);
                          return (
                            <button
                              key={prec.id}
                              type="button"
                              onClick={() => togglePrecaution(prec.id)}
                              className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-1.5 text-start cursor-pointer ${
                                active
                                  ? 'border-sky-500 bg-sky-500/15 text-sky-500'
                                  : isNight
                                    ? 'border-slate-800 bg-slate-950/50 text-slate-200'
                                    : 'border-slate-200 bg-white text-slate-800'
                              }`}
                            >
                              <span className="text-xs font-bold leading-tight">
                                {isAr ? prec.labelAr : prec.nameEn}
                              </span>
                              {active && <Check className="w-4 h-4 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 4: HANDS-ON TREATMENT EXECUTION GUIDE */}
                {step === 'treat' && (
                  <div className="space-y-3">
                    <div
                      className={`rounded-xl border p-3 space-y-2 ${
                        isNight ? 'bg-emerald-950/35 border-emerald-700/60' : 'bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs sm:text-[13px] font-black text-emerald-500">
                        <Activity className="w-4 h-4 shrink-0" />
                        <span>
                          {isAr ? 'دليل تنفيذ الجلسة العملية' : 'Hands-On Treatment Checklist'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold leading-relaxed opacity-90">
                        {isAr ? deviceGuidance.setupTipAr : deviceGuidance.setupTipEn}
                      </p>
                    </div>

                    {/* Clear Target Guidance Row */}
                    <div className="grid grid-cols-2 gap-2">
                      <div
                        className={`rounded-xl border p-3 space-y-1 ${
                          isNight ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold opacity-70">
                          <MapPin className="w-3.5 h-3.5 text-sky-500" />
                          <span>{isAr ? 'موضع التطبيق' : 'Target Region'}</span>
                        </div>
                        <div className="text-xs sm:text-[13px] font-black">
                          {isAr ? deviceGuidance.regionLabelAr : deviceGuidance.regionLabelEn}
                        </div>
                      </div>

                      <div
                        className={`rounded-xl border p-3 space-y-1 ${
                          isNight ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold opacity-70">
                          <Clock className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{isAr ? 'الزمن الموصى به' : 'Recommended Time'}</span>
                        </div>
                        <div className="text-xs sm:text-[13px] font-black tabular-nums">
                          {deviceGuidance.contraindicated
                            ? isAr
                              ? '0 د (إيقاف)'
                              : '0 min (Hold)'
                            : `${deviceGuidance.idealDurationMin}–${deviceGuidance.idealDurationMax} ${isAr ? 'دقيقة' : 'min'}`}
                        </div>
                      </div>
                    </div>

                    {/* Recorded Execution Log */}
                    <div
                      className={`rounded-xl border p-3 space-y-2 ${
                        isNight ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-black">
                        <span>{isAr ? 'الأجهزة المطبّقة في الغرفة:' : 'Recorded Device Runs:'}</span>
                        <span className="font-mono tabular-nums text-sky-500">{usedDeviceLogs.length}</span>
                      </div>
                      {usedDeviceLogs.length === 0 ? (
                        <div className="text-xs opacity-75 leading-relaxed">
                          {isAr
                            ? 'لم يتم تشغيل جهاز بعد. اضغط «الانتقال للغرفة وتطبيق الجهاز» ثم اقترب من الجهاز واضغط «استخدام».'
                            : 'No device started yet. Tap "Go to Room & Apply Device", walk to a unit, and tap Use.'}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {usedDeviceLogs.map((lg) => {
                            const regMeta = lg.region ? REGION_LABEL_MAP[lg.region] : null;
                            return (
                              <div
                                key={lg.sprite}
                                className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold ${
                                  isNight ? 'bg-slate-950/70 border-emerald-700/50' : 'bg-white border-emerald-300'
                                }`}
                              >
                                <span className="flex items-center gap-1.5 text-emerald-500">
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                  <span dir="ltr" className="font-mono font-black">{lg.sprite}</span>
                                </span>
                                <span className="text-[11px] opacity-80 tabular-nums">
                                  {regMeta ? (isAr ? regMeta.ar : regMeta.en) : '—'}
                                  {' · '}
                                  {lg.durationMin ? `${lg.durationMin} ${isAr ? 'د' : 'm'}` : isAr ? 'افتراضي' : 'def'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSessionPhase('therapy');
                        setPanelHidden(true);
                      }}
                      className="w-full h-11 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Move className="w-4 h-4 shrink-0" />
                      <span>
                        {isAr ? 'الانتقال للغرفة وتطبيق الجهاز على المريض' : 'Go to Room & Apply Device'}
                      </span>
                    </button>
                  </div>
                )}

                {/* STEP 5: DETAILED CLINICAL FEEDBACK REPORT & PAYOUT */}
                {step === 'report' && evaluationResult && (
                  <div className="space-y-3">
                    {/* Top Verdict & Payout Summary */}
                    <div
                      className={`rounded-2xl border p-3.5 space-y-3 ${
                        evaluationResult.verdictLevel === 'excellent'
                          ? isNight
                            ? 'bg-emerald-950/45 border-emerald-600/60'
                            : 'bg-emerald-50 border-emerald-300'
                          : evaluationResult.verdictLevel === 'good'
                            ? isNight
                              ? 'bg-sky-950/45 border-sky-600/60'
                              : 'bg-sky-50 border-sky-300'
                            : isNight
                              ? 'bg-amber-950/45 border-amber-600/60'
                              : 'bg-amber-50 border-amber-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-slate-950/15 flex items-center justify-center shrink-0">
                            <Award
                              className={`w-6 h-6 ${
                                evaluationResult.verdictLevel === 'excellent'
                                  ? 'text-emerald-500'
                                  : evaluationResult.verdictLevel === 'good'
                                    ? 'text-sky-500'
                                    : 'text-amber-500'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-black leading-tight">
                              {isAr ? evaluationResult.verdictAr : evaluationResult.verdictEn}
                            </div>
                            <div className="text-[11px] font-bold opacity-75 tabular-nums">
                              {isAr ? `الدرجة النهائية: ${evaluationResult.score}%` : `Final Score: ${evaluationResult.score}%`}
                            </div>
                          </div>
                        </div>

                        <div className="text-end shrink-0">
                          <div className="flex items-center justify-end gap-1 text-sm font-black text-amber-500 tabular-nums">
                            <Coins className="w-4 h-4" />
                            <span>+{evaluationResult.coinsEarned}</span>
                          </div>
                          <div className="flex items-center justify-end gap-1 text-[11px] font-bold opacity-80 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            <span>+{evaluationResult.starsEarned}</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] font-bold pt-2 border-t border-current/10">
                        <div className="flex items-center justify-between gap-1">
                          <span className="opacity-75">{isAr ? 'التشخيص والخطة' : 'Clinical Reasoning'}</span>
                          <span className="font-mono font-black tabular-nums">{evaluationResult.reasoningScore}%</span>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="opacity-75">{isAr ? 'التنفيذ العملي' : 'Hands-On Therapy'}</span>
                          <span className="font-mono font-black tabular-nums">{evaluationResult.practicalScore}%</span>
                        </div>
                      </div>
                    </div>

                    {/* Item-by-Item Feedback Breakdown (Dual-Coded Icon + Label) */}
                    <div className="space-y-2">
                      <div className="text-xs font-black px-0.5 flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 text-sky-500" />
                        <span>{isAr ? 'مراجعة كل خطوة بالتفصيل' : 'Step-by-Step Review'}</span>
                      </div>

                      {evaluationResult.items.map((item) => {
                        const StatusIcon =
                          item.status === 'correct'
                            ? CheckCircle2
                            : item.status === 'partial'
                              ? AlertTriangle
                              : XCircle;
                        const statusLabel =
                          item.status === 'correct'
                            ? isAr
                              ? 'صحيح'
                              : 'Correct'
                            : item.status === 'partial'
                              ? isAr
                                ? 'جزئي'
                                : 'Partial'
                              : isAr
                                ? 'خطأ'
                                : 'Wrong';
                        const statusTone =
                          item.status === 'correct'
                            ? 'text-emerald-500'
                            : item.status === 'partial'
                              ? 'text-amber-500'
                              : 'text-rose-500';
                        const cardBorder =
                          item.status === 'correct'
                            ? isNight
                              ? 'border-emerald-800/70 bg-slate-900'
                              : 'border-emerald-200 bg-white'
                            : item.status === 'partial'
                              ? isNight
                                ? 'border-amber-800/70 bg-slate-900'
                                : 'border-amber-200 bg-white'
                              : isNight
                                ? 'border-rose-800/70 bg-slate-900'
                                : 'border-rose-200 bg-white';
                        return (
                          <div key={item.id} className={`rounded-xl border p-3 space-y-1.5 ${cardBorder}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black flex items-center gap-1.5 min-w-0">
                                <StatusIcon className={`w-4 h-4 shrink-0 ${statusTone}`} />
                                <span className="truncate">{isAr ? item.titleAr : item.titleEn}</span>
                              </span>
                              <span className={`text-[11px] font-black tabular-nums shrink-0 ${statusTone}`}>
                                {statusLabel} · {item.points}/{item.maxPoints}
                              </span>
                            </div>
                            <div className="text-[11.5px] font-semibold leading-snug opacity-90">
                              <span className="opacity-65">{isAr ? 'اختيارك: ' : 'Your step: '}</span>
                              {isAr ? item.userSummaryAr : item.userSummaryEn}
                            </div>
                            {item.status !== 'correct' && (
                              <div className="text-[11.5px] font-bold leading-snug text-emerald-600 dark:text-emerald-400">
                                <span>{isAr ? 'الصواب المرجعي: ' : 'Reference: '}</span>
                                {isAr ? item.expectedAr : item.expectedEn}
                              </div>
                            )}
                            <p className="text-[11px] leading-relaxed opacity-75">
                              {isAr ? item.rationaleAr : item.rationaleEn}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Key Clinical Pearl */}
                    <div
                      className={`rounded-xl border p-3 text-start text-xs space-y-1 ${
                        isNight ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-black text-sky-500">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isAr ? 'الخلاصة السريرية:' : 'Clinical Takeaway:'}</span>
                      </div>
                      <p className="leading-relaxed opacity-90">{evaluationResult.feedback}</p>
                    </div>

                    {/* Reference Protocol Source Note */}
                    <div className="flex items-center gap-1.5 text-[10.5px] font-semibold opacity-60 px-1">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isAr ? evaluationResult.referenceSourceAr : evaluationResult.referenceSourceEn}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Clean Footer Stage Navigation (>= 42px touch targets) */}
              <div
                className={`p-3 border-t flex items-center gap-2 shrink-0 ${
                  isNight ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-slate-50'
                }`}
              >
                {step === 'history' && (
                  <button
                    type="button"
                    onClick={() => setStep('exam')}
                    className="w-full h-11 rounded-xl game-btn-blue text-white text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{isAr ? 'التالي: التقييم والفحص' : 'Next: Assessment & Exam'}</span>
                    {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                  </button>
                )}

                {step === 'exam' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStep('history')}
                      className={`h-11 px-4 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        isNight ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {isAr ? 'السابق' : 'Back'}
                    </button>
                    <button
                      type="button"
                      disabled={!redFlagChoice}
                      onClick={() => setStep('plan')}
                      className="flex-1 h-11 rounded-xl game-btn-blue disabled:opacity-45 text-white text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{isAr ? 'التالي: التشخيص والخطة' : 'Next: Diagnosis & Plan'}</span>
                      {isAr ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                    </button>
                  </>
                )}

                {step === 'plan' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStep('exam')}
                      className={`h-11 px-4 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        isNight ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {isAr ? 'السابق' : 'Back'}
                    </button>
                    <button
                      type="button"
                      disabled={!selectedDiag || !selectedTx || evaluating}
                      onClick={handleSubmitPlan}
                      className="flex-1 h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-45 text-white text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>
                        {evaluating
                          ? isAr
                            ? 'جارٍ إعداد التقرير...'
                            : 'Scoring...'
                          : redFlagChoice === 'refer'
                            ? isAr
                              ? 'إكمال التحويل وعرض التقرير'
                              : 'Confirm Referral & Report'
                            : isAr
                              ? 'التالي: تنفيذ العلاج بالأجهزة'
                              : 'Next: Apply Treatment'}
                      </span>
                      {!evaluating && (isAr ? <ArrowLeft className="w-4 h-4 shrink-0" /> : <ArrowRight className="w-4 h-4 shrink-0" />)}
                    </button>
                  </>
                )}

                {step === 'treat' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStep('plan')}
                      className={`h-11 px-4 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        isNight ? 'border-slate-700 bg-slate-800 text-slate-200' : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {isAr ? 'الخطة' : 'Plan'}
                    </button>
                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={runFinalEvaluation}
                      className="flex-1 h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-45 text-white text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Award className="w-4 h-4 shrink-0" />
                      <span>
                        {evaluating
                          ? isAr
                            ? 'جارٍ احتساب التقرير...'
                            : 'Generating Report...'
                          : isAr
                            ? 'إكمال الجلسة وعرض التقرير'
                            : 'Complete & Show Report'}
                      </span>
                    </button>
                  </>
                )}

                {step === 'report' && evaluationResult && (
                  <button
                    type="button"
                    onClick={completeActiveSession}
                    className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Coins className="w-4 h-4 shrink-0" />
                    <span>
                      {isAr
                        ? `استلام +${evaluationResult.coinsEarned} عملة وإنهاء الجلسة`
                        : `Collect +${evaluationResult.coinsEarned} Coins & Finish`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Session Completion Confirmation Prompt on Exit after Starting Therapy */}
      {exitConfirmOpen && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
        >
          <div
            className={`w-full max-w-sm rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-3.5 ${surfaceCls}`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-500 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm sm:text-base font-black leading-snug">
                  {isAr ? 'هل أكملت الجلسة العلاجية؟' : 'Did you complete the therapy session?'}
                </h3>
                <p className="text-xs opacity-80 leading-relaxed">
                  {isAr
                    ? 'اختر "نعم، أكملت الجلسة" لإنهاء الحالة واحتساب النقاط، أو تابع لتجربة الأجهزة.'
                    : 'Choose "Yes, Complete Session" to finish and score the case, or continue using devices.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setExitConfirmOpen(false);
                  if (evaluationResult) {
                    completeActiveSession();
                  } else {
                    void runFinalEvaluation();
                  }
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-[13px] font-black flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{isAr ? 'نعم، أكملت الجلسة ✓' : 'Yes, Complete Session ✓'}</span>
              </button>

              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className={`w-full py-2.5 px-4 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                  isNight
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
                    : 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
              >
                {isAr ? 'لا، متابعة الجلسة وتجربة الأجهزة' : 'No, Continue Session'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setExitConfirmOpen(false);
                  onExit();
                }}
                className="w-full py-1.5 text-[11px] font-bold opacity-65 hover:opacity-100 hover:text-rose-500 cursor-pointer transition-opacity"
              >
                {isAr ? 'خروج دون إكمال الحالة' : 'Exit without completing'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
