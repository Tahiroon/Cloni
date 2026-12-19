import React, { useMemo } from 'react';
import { Award, CheckCircle2, ClipboardList, Coins, Star, X } from 'lucide-react';
import { Language, LightingMode, Mission } from '../types/clinic';

interface MissionsModalProps {
  open: boolean;
  missions: Mission[];
  patientsTreatedTotal: number;
  redFlagsCaughtTotal: number;
  language: Language;
  lightingMode?: LightingMode;
  onClose: () => void;
  onClaimMission: (missionId: string) => void;
}

export const MissionsModal: React.FC<MissionsModalProps> = ({
  open,
  missions,
  patientsTreatedTotal,
  redFlagsCaughtTotal,
  language,
  onClose,
  onClaimMission,
}) => {
  const sortedMissions = useMemo(() => {
    return [...missions].sort((a, b) => {
      const aReady = a.progress >= a.target && !a.claimed ? 0 : a.claimed ? 2 : 1;
      const bReady = b.progress >= b.target && !b.claimed ? 0 : b.claimed ? 2 : 1;
      return aReady - bReady;
    });
  }, [missions]);

  const completedCount = missions.filter((m) => m.claimed).length;
  const readyCount = missions.filter((m) => m.progress >= m.target && !m.claimed).length;
  const overallPct = missions.length ? Math.round((completedCount / missions.length) * 100) : 0;

  if (!open) return null;
  const isAr = language === 'ar';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#040f24]/75"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md md:max-w-2xl rounded-3xl shadow-[0_24px_60px_rgba(2,10,28,0.65)] border-2 border-[#f5c04f]/70 overflow-hidden flex flex-col max-h-[86vh] bg-[#0d274d] text-white"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#071833] via-[#103263] to-[#0b4b8a] border-b border-[#f5c04f]/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5 text-amber-300" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-black truncate">
                {isAr ? 'المهام السريرية والإنجازات' : 'Clinical Missions & Achievements'}
              </h2>
              <p className="text-[11px] font-bold text-sky-200 tabular-nums">
                {isAr
                  ? `مكتمل ${completedCount} من ${missions.length}${readyCount > 0 ? ` · ${readyCount} جاهزة للاستلام` : ''}`
                  : `${completedCount} / ${missions.length} claimed${readyCount > 0 ? ` · ${readyCount} ready` : ''}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0 active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Career Summary Strip + Overall Progress */}
        <div className="px-4 py-3.5 bg-[#081b38] border-b border-white/10 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl p-2.5 border border-sky-400/25 bg-[#0d274d] text-center">
              <div className="text-xl font-black tabular-nums text-sky-300 leading-none">
                {patientsTreatedTotal}
              </div>
              <div className="text-[11px] font-bold text-sky-100/80 mt-1">
                {isAr ? 'حالات تم علاجها' : 'Patients Treated'}
              </div>
            </div>
            <div className="rounded-2xl p-2.5 border border-amber-400/25 bg-[#0d274d] text-center">
              <div className="text-xl font-black tabular-nums text-amber-300 leading-none">
                {redFlagsCaughtTotal}
              </div>
              <div className="text-[11px] font-bold text-amber-100/80 mt-1">
                {isAr ? 'علامات تحذيرية مكتشفة' : 'Red Flags Caught'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-300 transition-all duration-300"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <span className="text-[11px] font-black text-amber-200 tabular-nums shrink-0">
              {overallPct}%
            </span>
          </div>
        </div>

        {/* Missions Grid */}
        <div className="p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5 overflow-y-auto custom-scroll">
          {sortedMissions.map((m) => {
            const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            const ready = m.progress >= m.target && !m.claimed;

            return (
              <div
                key={m.id}
                className={`rounded-2xl p-3.5 border-2 space-y-2.5 transition-colors ${
                  ready
                    ? 'bg-[#153a6e] border-[#f5c04f] shadow-[0_6px_18px_rgba(245,192,79,0.18)]'
                    : m.claimed
                      ? 'bg-[#081b38]/75 border-emerald-500/35'
                      : 'bg-[#081b38]/90 border-white/12'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-white leading-snug">
                      {isAr ? m.titleAr : m.titleEn}
                    </h3>
                    <p className="text-xs mt-0.5 text-sky-100/75 leading-snug">
                      {isAr ? m.descAr : m.descEn}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-black tabular-nums">
                    <span className="flex items-center gap-0.5 text-amber-300">
                      <Coins className="w-3.5 h-3.5" />+{m.rewardCoins}
                    </span>
                    <span className="flex items-center gap-0.5 text-sky-300">
                      <Star className="w-3.5 h-3.5 fill-sky-300 text-sky-300" />+{m.rewardStars}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2.5 rounded-full overflow-hidden bg-white/10">
                    <div
                      className={`h-full transition-all duration-300 ${
                        m.claimed
                          ? 'bg-emerald-400'
                          : ready
                            ? 'bg-gradient-to-r from-amber-300 to-amber-500'
                            : 'bg-sky-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-black tabular-nums text-sky-100">
                    {Math.min(m.progress, m.target)}/{m.target}
                  </span>
                </div>

                {m.claimed ? (
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{isAr ? 'تم استلام المكافأة' : 'Reward Claimed'}</span>
                  </div>
                ) : ready ? (
                  <button
                    type="button"
                    onClick={() => onClaimMission(m.id)}
                    className="w-full min-h-[42px] py-2 rounded-xl game-btn-gold text-slate-950 border border-amber-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 hover:brightness-105"
                  >
                    <Award className="w-4 h-4" />
                    <span>{isAr ? 'استلام المكافأة الآن' : 'Claim Reward'}</span>
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
