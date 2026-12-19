import React, { useState } from 'react';
import { Building2, Check, Coins, LockOpen, X } from 'lucide-react';
import { SPECIALTY_META } from '../data/catalog';
import { ClinicRoom, Language, LightingMode, RoomSpecialty } from '../types/clinic';

interface RoomUnlockModalProps {
  room: ClinicRoom | null;
  coins: number;
  language: Language;
  lightingMode?: LightingMode;
  onClose: () => void;
  onConfirmUnlock: (room: ClinicRoom, specialty: RoomSpecialty) => void;
}

const CHOICES: RoomSpecialty[] = [
  'kinesiotherapy',
  'orthopedics',
  'electrotherapy',
  'neurorehab',
  'hydrotherapy',
];

export const RoomUnlockModal: React.FC<RoomUnlockModalProps> = ({
  room,
  coins,
  language,
  onClose,
  onConfirmUnlock,
}) => {
  const [selected, setSelected] = useState<RoomSpecialty>('kinesiotherapy');

  if (!room) return null;
  const isAr = language === 'ar';
  const canAfford = coins >= room.unlockCost;
  const shortfall = Math.max(0, room.unlockCost - coins);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#040f24]/75"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md md:max-w-xl rounded-3xl shadow-[0_24px_60px_rgba(2,10,28,0.65)] overflow-hidden border-2 border-[#f5c04f]/70 bg-[#0d274d] text-white"
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#071833] via-[#103263] to-[#0b4b8a] border-b border-[#f5c04f]/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-amber-300" />
            </span>
            <h3 className="text-base font-black truncate">
              {isAr ? 'فتح جناح جديد واختيار التخصص' : 'Unlock Wing & Choose Specialty'}
            </h3>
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

        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
            {isAr
              ? `اختر التخصص الطبي لجناح "${room.nameAr}" لاستقبال حالات سريرية متخصصة ورفع دخل العيادة:`
              : `Choose the clinical specialty for "${room.nameEn}" to receive specialized cases and boost clinic revenue:`}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[50vh] overflow-y-auto custom-scroll pr-0.5">
            {CHOICES.map((spec) => {
              const meta = SPECIALTY_META[spec];
              const active = selected === spec;
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() => setSelected(spec)}
                  className={`w-full text-start p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] ${
                    active
                      ? 'border-[#f5c04f] bg-[#173f78] shadow-[0_6px_18px_rgba(245,192,79,0.2)]'
                      : 'border-white/15 hover:border-sky-300/50 bg-[#081b38]/85'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black" style={{ color: active ? '#fde68a' : '#ffffff' }}>
                      {isAr ? meta.nameAr : meta.nameEn}
                    </div>
                    <div className="text-xs mt-1 text-sky-100/75 leading-snug">
                      {isAr ? meta.descAr : meta.descEn}
                    </div>
                  </div>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                      active
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-100 text-slate-950'
                        : 'bg-white/10 border-white/15 text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-3 flex items-center justify-between gap-3 border-t border-white/15">
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 text-base font-black text-amber-300 tabular-nums">
                <Coins className="w-5 h-5" />
                <span>{room.unlockCost.toLocaleString('en-US')}</span>
              </div>
              {!canAfford && (
                <span className="text-[11px] font-bold text-rose-300 tabular-nums">
                  {isAr ? `ينقصك ${shortfall} عملة` : `Need ${shortfall} more coins`}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={!canAfford}
              onClick={() => onConfirmUnlock(room, selected)}
              className={`min-h-[46px] px-5 py-2.5 rounded-2xl text-sm font-black flex items-center gap-2 transition-all ${
                canAfford
                  ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-105 text-slate-950 border-2 border-emerald-200 shadow-lg cursor-pointer active:scale-95'
                  : 'bg-slate-800 text-slate-400 border border-white/10 cursor-not-allowed'
              }`}
            >
              <LockOpen className="w-4 h-4 stroke-[2.5]" />
              <span>{isAr ? 'تأكيد الفتح والبناء' : 'Unlock & Build'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
