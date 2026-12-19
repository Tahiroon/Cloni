import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BellRing,
  Clock,
  Stethoscope,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { SPECIALTY_META } from '../data/catalog';
import { Language, LightingMode, PatientEntity } from '../types/clinic';

interface WaitingQueueModalProps {
  open: boolean;
  patients: PatientEntity[];
  freeStationsCount: number;
  totalStationsCount: number;
  language: Language;
  lightingMode?: LightingMode;
  onClose: () => void;
  onCallPatient: (patientId: string) => void;
  onAssignTreatmentPatient?: (patientId: string) => void;
  onInspectActivePatient?: (patientId: string) => void;
}

const formatWaitSeconds = (ms: number, isAr: boolean): string => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec < 60) {
    return isAr ? `${sec} ث` : `${sec}s`;
  }
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
};

const getVasBadgeStyle = (vas: number): string => {
  if (vas >= 7) return 'bg-rose-500/20 text-rose-200 border border-rose-400/50';
  if (vas >= 4) return 'bg-amber-500/20 text-amber-200 border border-amber-400/50';
  return 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45';
};

export const WaitingQueueModal: React.FC<WaitingQueueModalProps> = ({
  open,
  patients,
  freeStationsCount,
  totalStationsCount,
  language,
  onClose,
  onCallPatient,
  onAssignTreatmentPatient,
  onInspectActivePatient,
}) => {
  const isAr = language === 'ar';

  const { readyQueue, receptionCheckingIn, inTreatmentWing } = useMemo(() => {
    const waiting: PatientEntity[] = [];
    const checkin: PatientEntity[] = [];
    const active: PatientEntity[] = [];

    for (const p of patients) {
      if (p.state === 'treated_leaving') continue;
      if (
        p.state === 'waiting_checkin' ||
        p.state === 'walking_to_wait' ||
        p.state === 'walking_to_water' ||
        p.state === 'drinking_water'
      ) {
        waiting.push(p);
      } else if (p.state === 'arriving' || p.state === 'checkin_at_desk') {
        checkin.push(p);
      } else if (
        p.state === 'walking_to_treatment_wait' ||
        p.state === 'waiting_in_treatment' ||
        p.state === 'walking_to_station' ||
        p.state === 'ready_for_exam' ||
        p.state === 'in_exam' ||
        p.state === 'in_treatment'
      ) {
        active.push(p);
      }
    }

    // Clinical triage priority: suspected red-flag cases first, then highest pain, then longest waiting
    waiting.sort((a, b) => {
      const aUrgent = a.clinicalCase.redFlagsPresent ? 1 : 0;
      const bUrgent = b.clinicalCase.redFlagsPresent ? 1 : 0;
      if (aUrgent !== bUrgent) return bUrgent - aUrgent;
      const painDiff = (b.clinicalCase.vasPain || 0) - (a.clinicalCase.vasPain || 0);
      if (painDiff !== 0) return painDiff;
      return (b.waitTimer || 0) - (a.waitTimer || 0);
    });

    return {
      readyQueue: waiting,
      receptionCheckingIn: checkin,
      inTreatmentWing: active,
    };
  }, [patients]);

  if (!open) return null;

  const hasFreeBed = freeStationsCount > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-[#040f24]/75 pointer-events-auto"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg md:max-w-2xl max-h-[85vh] flex flex-col rounded-3xl border-2 border-[#f5c04f]/65 shadow-[0_24px_60px_rgba(2,10,28,0.65)] overflow-hidden bg-[#0c2345] text-white"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-[#071833] via-[#103263] to-[#0b4b8a] border-b border-[#f5c04f]/25">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black truncate">
                {isAr ? 'فرز وانتظار المرضى' : 'Patient Triage & Queue'}
              </h2>
              <p className="text-xs mt-0.5 tabular-nums text-sky-200">
                {isAr
                  ? `في الانتظار: ${readyQueue.length} · الأسرّة المتاحة: ${freeStationsCount} من ${totalStationsCount}`
                  : `Waiting: ${readyQueue.length} · Open Bays: ${freeStationsCount} / ${totalStationsCount}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors shrink-0 cursor-pointer active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 custom-scroll">
          {/* No free bed helper notice */}
          {!hasFreeBed && readyQueue.length > 0 && (
            <div className="rounded-2xl px-3.5 py-2.5 text-xs font-bold border border-amber-400/45 bg-amber-950/55 text-amber-100">
              {isAr
                ? 'جميع الأسرّة ممتلئة حالياً. أنهِ جلسة مريض حالي لاستدعاء التالي.'
                : 'All treatment beds are currently occupied. Finish an active session to call the next patient.'}
            </div>
          )}

          {/* Waiting Patients Ready to Call */}
          <section>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-black tracking-wide flex items-center gap-1.5 text-sky-200">
                <Users className="w-4 h-4 text-amber-300" />
                <span>{isAr ? 'المرضى المنتظرون (العاجل والأكثر ألماً أولاً)' : 'Waiting Queue (Urgent & High Pain First)'}</span>
              </h3>
              <span className="text-xs font-black tabular-nums px-2 py-0.5 rounded-lg bg-white/10 text-sky-100">
                {readyQueue.length}
              </span>
            </div>

            {readyQueue.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/20 px-4 py-6 text-center text-xs text-sky-100/75 bg-[#081b38]/65">
                {receptionCheckingIn.length > 0
                  ? isAr
                    ? 'جاري استقبال المريض وتجهيز ملفه في مكتب الاستقبال.'
                    : 'Reception is currently preparing incoming patient files.'
                  : isAr
                    ? 'قاعة الانتظار فارغة حالياً. سيصل مرضى جدد قريباً.'
                    : 'Waiting lounge is currently clear. New patients will arrive shortly.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {readyQueue.map((p, idx) => {
                  const c = p.clinicalCase;
                  const specMeta = SPECIALTY_META[c.specialty];
                  const hasRedFlag = Boolean(c.redFlagsPresent);
                  const vas = Math.round(c.vasPain || 0);
                  const seatStatus =
                    p.state === 'drinking_water' || p.state === 'walking_to_water'
                      ? isAr
                        ? 'عند مبرد المياه'
                        : 'At water dispenser'
                      : p.state === 'walking_to_wait'
                        ? isAr
                          ? 'متجه للانتظار'
                          : 'Heading to lounge'
                        : p.isSeatedWait === false
                          ? isAr
                            ? 'واقف بالاستقبال'
                            : 'Standing in reception'
                          : isAr
                            ? 'جالس بالانتظار'
                            : 'Seated in lounge';

                  const waitStr = formatWaitSeconds(p.waitTimer || 0, isAr);

                  return (
                    <div
                      key={p.id}
                      className={`rounded-2xl border p-3.5 flex flex-col gap-2.5 transition-colors ${
                        hasRedFlag
                          ? 'bg-[#2a1523] border-rose-400/70'
                          : 'bg-[#081b38]/92 border-white/15'
                      }`}
                    >
                      {/* Top row: Rank/Warning + Identity + VAS badge */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black tabular-nums shrink-0 ${
                              hasRedFlag
                                ? 'bg-rose-500 text-white'
                                : idx === 0
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-white/12 text-sky-100'
                            }`}
                          >
                            {hasRedFlag ? <AlertTriangle className="w-4 h-4" /> : idx + 1}
                          </div>

                          <div className="min-w-0">
                            <div className="text-sm font-black truncate text-white leading-snug">
                              {isAr ? c.patientNameAr : c.patientNameEn}
                            </div>
                            <div className="text-[11px] mt-0.5 text-sky-200/90">
                              {c.age} {isAr ? 'سنة' : 'y'} ·{' '}
                              {isAr ? specMeta?.nameAr || c.specialty : specMeta?.nameEn || c.specialty}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black tabular-nums shrink-0 ${getVasBadgeStyle(vas)}`}
                        >
                          {isAr ? `ألم ${vas}/10` : `VAS ${vas}/10`}
                        </span>
                      </div>

                      {/* Chief complaint preview */}
                      <div className="rounded-xl px-2.5 py-2 bg-white/[0.06] border border-white/10">
                        <div className="text-[10px] font-bold text-sky-300/90 mb-0.5">
                          {isAr ? 'الشكوى الرئيسية' : 'Chief Complaint'}
                        </div>
                        <p className="text-xs leading-relaxed text-slate-100 line-clamp-2">
                          {isAr ? c.chiefComplaintAr : c.chiefComplaintEn}
                        </p>
                      </div>

                      {hasRedFlag && (
                        <div className="rounded-xl px-2.5 py-1.5 text-[11px] font-black text-rose-100 bg-rose-500/20 border border-rose-400/40 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                          <span>{isAr ? 'فرز عاجل: يُنصح بالفحص أولاً' : 'Urgent Triage: Assess first'}</span>
                        </div>
                      )}

                      {/* Footer: location/wait + call button */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="text-[11px] flex items-center gap-1.5 flex-wrap tabular-nums text-sky-100/75 min-w-0">
                          <Clock className="w-3 h-3 shrink-0 text-sky-300" />
                          <span className="truncate">{seatStatus}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{waitStr}</span>
                        </div>

                        <button
                          type="button"
                          disabled={!hasFreeBed}
                          onClick={() => onCallPatient(p.id)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-black whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all active:scale-95 ${
                            hasFreeBed
                              ? hasRedFlag
                                ? 'bg-rose-500 hover:bg-rose-400 text-white shadow cursor-pointer'
                                : 'game-btn-gold text-slate-950 border border-amber-200 shadow cursor-pointer'
                              : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <BellRing className="w-3.5 h-3.5 shrink-0" />
                          <span>{isAr ? 'استدعاء' : 'Call In'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Reception Check-In In Progress */}
          {receptionCheckingIn.length > 0 && (
            <section>
              <h3 className="text-xs font-black tracking-wide mb-2 flex items-center gap-1.5 text-sky-200">
                <UserCheck className="w-4 h-4 text-teal-300" />
                <span>{isAr ? 'في مكتب الاستقبال (تجهيز الملف)' : 'At Reception Desk (File Check-In)'}</span>
              </h3>
              <div className="space-y-2">
                {receptionCheckingIn.map((p) => {
                  const c = p.clinicalCase;
                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-white/12 px-3.5 py-2.5 flex items-center justify-between gap-3 bg-[#081b38]/75"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black truncate text-white">
                          {isAr ? c.patientNameAr : c.patientNameEn}
                        </div>
                        <div className="text-[11px] truncate text-sky-100/70">
                          {p.state === 'arriving'
                            ? isAr
                              ? 'قادم إلى مكتب الاستقبال'
                              : 'Walking to reception desk'
                            : isAr
                              ? 'الموظفة تحضّر ملفه الطبي الآن'
                              : 'Receptionist is retrieving chart'}
                        </div>
                      </div>
                      <span className="text-[11px] font-black shrink-0 text-teal-300">
                        {isAr ? 'تسجيل' : 'Check-in'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Patients Currently in Treatment Rooms */}
          {inTreatmentWing.length > 0 && (
            <section>
              <h3 className="text-xs font-black tracking-wide mb-2.5 flex items-center gap-1.5 text-sky-200">
                <Stethoscope className="w-4 h-4 text-emerald-300" />
                <span>{isAr ? 'داخل قسم العلاج' : 'Inside Treatment Rooms'}</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {inTreatmentWing.map((p) => {
                  const c = p.clinicalCase;
                  const specMeta = SPECIALTY_META[c.specialty];
                  const vas = Math.round(c.vasPain || 0);
                  const awaitingAssign =
                    p.state === 'walking_to_treatment_wait' || p.state === 'waiting_in_treatment';
                  const statusLabel =
                    p.state === 'walking_to_treatment_wait'
                      ? isAr
                        ? 'متجه إلى صالة العلاج'
                        : 'Entering treatment hall'
                      : p.state === 'waiting_in_treatment'
                        ? p.isSeatedWait !== false
                          ? isAr
                            ? 'جالس بالصالة — بانتظار تعيين جهاز'
                            : 'Seated — assign station'
                          : isAr
                            ? 'واقف بالصالة — بانتظار تعيين جهاز'
                            : 'Standing — assign station'
                        : p.state === 'walking_to_station'
                          ? isAr
                            ? 'متجه إلى الجهاز المحدد'
                            : 'Walking to station'
                          : p.state === 'in_treatment'
                            ? isAr
                              ? 'جلسة علاج نشطة'
                              : 'Therapy active'
                            : isAr
                              ? 'جاهز على الجهاز لبدء الجلسة'
                              : 'Ready at station';
                  const canInspect = p.state === 'ready_for_exam' || p.state === 'in_exam';

                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-white/14 p-3 flex flex-col gap-2 bg-[#081b38]/85"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-black truncate text-white">
                            {isAr ? c.patientNameAr : c.patientNameEn}
                          </div>
                          <div className="text-[11px] text-sky-200/80 mt-0.5 truncate">
                            {c.age} {isAr ? 'سنة' : 'y'} ·{' '}
                            {isAr ? specMeta?.nameAr || c.specialty : specMeta?.nameEn || c.specialty}
                          </div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded-lg text-[10px] font-black tabular-nums shrink-0 ${getVasBadgeStyle(vas)}`}
                        >
                          {isAr ? `ألم ${vas}` : `VAS ${vas}`}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-200/90 line-clamp-1">
                        {isAr ? c.chiefComplaintAr : c.chiefComplaintEn}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] truncate text-emerald-200/85">
                          {statusLabel}
                        </span>
                        {awaitingAssign && onAssignTreatmentPatient && (
                          <button
                            type="button"
                            onClick={() => onAssignTreatmentPatient(p.id)}
                            className="min-h-[34px] px-3 py-1 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-black shrink-0 cursor-pointer active:scale-95"
                          >
                            {isAr ? 'اختر الجهاز' : 'Pick Station'}
                          </button>
                        )}
                        {canInspect && onInspectActivePatient && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onInspectActivePatient(p.id);
                            }}
                            className="min-h-[34px] px-3 py-1 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-black shrink-0 cursor-pointer active:scale-95"
                          >
                            {p.state === 'in_exam'
                              ? isAr
                                ? 'استكمال'
                                : 'Resume'
                              : isAr
                                ? 'ابدأ الجلسة'
                                : 'Start'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
