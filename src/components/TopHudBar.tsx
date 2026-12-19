import React from 'react';
import { BellRing, Coins, Moon, Plus, Settings, Star, Sun, Users } from 'lucide-react';
import {
  normalizePlayerProfile,
  PLAYER_DEFAULT_SKIN,
  resolvePlayerOutfitMeta,
} from '../data/catalog';
import { Language, LightingMode, PlayerCharacterConfig } from '../types/clinic';

interface TopHudBarProps {
  coins: number;
  stars: number;
  level?: number;
  xp?: number;
  waitingCount?: number;
  onlineFriends: number;
  satisfaction: number;
  language: Language;
  lightingMode?: LightingMode;
  playerProfile?: PlayerCharacterConfig;
  visitingFriendName: string | null;
  onOpenBonus: () => void;
  onOpenWaitingQueue?: () => void;
  onOpenFriends: () => void;
  onOpenSettings: () => void;
  onOpenPlayerProfile?: () => void;
  onToggleLightingMode?: () => void;
  onExitFriendVisit: () => void;
}

export const TopHudBar: React.FC<TopHudBarProps> = React.memo(({
  coins,
  stars,
  level = 1,
  xp = 0,
  waitingCount = 0,
  onlineFriends,
  satisfaction,
  language,
  lightingMode = 'day',
  playerProfile,
  visitingFriendName,
  onOpenBonus,
  onOpenWaitingQueue,
  onOpenFriends,
  onOpenSettings,
  onOpenPlayerProfile,
  onToggleLightingMode,
  onExitFriendVisit,
}) => {
  const isAr = language === 'ar';
  const isNight = lightingMode === 'night';
  const profile = normalizePlayerProfile(playerProfile);
  const outfit = resolvePlayerOutfitMeta(profile.outfitId);
  const isFemale = profile.gender === 'female';
  const effectiveTarha = isFemale ? (outfit.forceTarha ? true : profile.hasTarha) : false;
  const hasNiqab = Boolean(isFemale && outfit.hasNiqab);
  const levelProgress = Math.min(100, Math.round(((xp % 300) / 300) * 100));

  // Cohesive deep royal-navy surface matching the reference art (no backdrop-filter over WebGL)
  const plaqueSurface = isNight
    ? 'bg-[#071833]/96 border-[#38bdf8]/35 shadow-[0_6px_18px_rgba(2,8,23,0.62)]'
    : 'bg-[#0d274d]/95 border-[#f5c04f]/45 shadow-[0_6px_18px_rgba(7,24,51,0.42)]';

  const tarhaFill =
    outfit.outfitStyle === 'abaya'
      ? '#141418'
      : outfit.outfitStyle === 'abaya_open'
        ? '#cbbba6'
        : '#e2e8f0';
  const coatOrShirtFill =
    outfit.medicalWear === 'lab_coat'
      ? '#f8fafc'
      : outfit.outfitStyle === 'abaya'
        ? '#141418'
        : outfit.shirtColor;

  const formattedCoins = coins >= 900000 ? '∞' : coins.toLocaleString('en-US');

  return (
    <div className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex flex-col gap-2 px-2.5 pt-2.5 sm:px-3.5 sm:pt-3 md:px-4 md:pt-3">
      <header
        dir="ltr"
        className="flex items-start justify-between gap-2 w-full max-w-full"
      >
        {/* Top-Left Resource Plaques (Coins + Stars + Waiting Queue + Satisfaction) */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {/* Coins Plaque with Emerald + Quiz Trigger */}
          <button
            type="button"
            onClick={onOpenBonus}
            aria-label={isAr ? 'تحدي لربح عملات إضافية' : 'Earn bonus coins quiz'}
            title={isAr ? 'تحدي سريري سريع لربح العملات والنجوم' : 'Quick Clinical Quiz for Bonus Coins'}
            className={`pointer-events-auto h-10 sm:h-11 rounded-2xl border-2 pl-1.5 pr-1 flex items-center gap-1.5 sm:gap-2 text-white transition-transform active:scale-95 hover:brightness-110 cursor-pointer ${plaqueSurface}`}
          >
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 border border-amber-100/90 flex items-center justify-center shadow-inner shrink-0">
              <Coins className="w-4 h-4 text-amber-950 stroke-[2.4]" />
            </span>
            <span className="text-xs sm:text-sm md:text-base font-black tracking-tight tabular-nums leading-none">
              {formattedCoins}
            </span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 border border-emerald-200/80 text-emerald-950 flex items-center justify-center shadow active:brightness-95 shrink-0">
              <Plus className="w-4 h-4 stroke-[3]" />
            </span>
          </button>

          {/* Stars / Reputation Plaque */}
          <button
            type="button"
            onClick={onOpenBonus}
            aria-label={isAr ? 'النجوم ورضا المرضى' : 'Stars and patient satisfaction'}
            title={
              isAr
                ? `النجوم: ${stars} · رضا المرضى: ${satisfaction}%`
                : `Stars: ${stars} · Satisfaction: ${satisfaction}%`
            }
            className={`pointer-events-auto h-10 sm:h-11 rounded-2xl border-2 pl-1.5 pr-2.5 sm:pr-3 flex items-center gap-1.5 text-white transition-transform active:scale-95 hover:brightness-110 cursor-pointer ${plaqueSurface}`}
          >
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-cyan-200 via-sky-400 to-blue-600 border border-cyan-100/90 flex items-center justify-center shadow-inner shrink-0">
              <Star className="w-4 h-4 fill-white text-white" />
            </span>
            <span className="text-xs sm:text-sm md:text-base font-black tabular-nums leading-none">
              {stars}
            </span>
            <span className="hidden sm:inline-flex items-center text-[11px] font-extrabold text-emerald-300 tabular-nums pl-1 border-l border-white/15">
              {satisfaction}%
            </span>
          </button>

          {/* Waiting Queue Alert Button (compact & prominent when patients wait) */}
          {!visitingFriendName && onOpenWaitingQueue && (
            <button
              type="button"
              onClick={onOpenWaitingQueue}
              aria-label={isAr ? 'قائمة انتظار المرضى' : 'Waiting Queue'}
              title={isAr ? 'قائمة انتظار المرضى (Tab)' : 'Waiting Queue (Tab)'}
              className={`pointer-events-auto h-10 sm:h-11 px-2.5 sm:px-3 rounded-2xl border-2 flex items-center gap-1.5 text-white transition-all active:scale-95 hover:brightness-110 cursor-pointer ${
                waitingCount > 0
                  ? 'bg-gradient-to-b from-[#0b4b8a] to-[#082d57] border-[#fbbf24] shadow-[0_6px_18px_rgba(245,192,79,0.28)]'
                  : plaqueSurface
              }`}
            >
              <BellRing
                className={`w-4 h-4 shrink-0 ${
                  waitingCount > 0 ? 'text-amber-300' : 'text-sky-300'
                }`}
              />
              <span className="text-xs sm:text-sm font-black tabular-nums leading-none">
                {waitingCount}
              </span>
              <span className="hidden md:inline text-[11px] font-extrabold text-sky-100">
                {isAr ? 'الانتظار' : 'Queue'}
              </span>
            </button>
          )}
        </div>

        {/* Top-Right Cluster: Day/Night + Colleagues (desktop/tablet) + Settings + Student Avatar */}
        <div className="flex items-start gap-1.5 sm:gap-2 shrink-0">
          {onToggleLightingMode && (
            <button
              type="button"
              onClick={onToggleLightingMode}
              aria-label={isAr ? 'تبديل الليل والنهار' : 'Toggle Day / Night'}
              title={isAr ? 'تبديل إضاءة الليل / النهار (L)' : 'Toggle Day / Night (L)'}
              className={`pointer-events-auto md:hidden w-10 h-10 rounded-2xl border-2 flex items-center justify-center text-white active:scale-95 transition-transform cursor-pointer ${plaqueSurface}`}
            >
              {isNight ? (
                <Moon className="w-4 h-4 text-indigo-300" />
              ) : (
                <Sun className="w-4 h-4 text-amber-300" />
              )}
            </button>
          )}

          {/* Desktop Colleagues shortcut */}
          <button
            type="button"
            onClick={onOpenFriends}
            aria-label={isAr ? 'زملاء العيادة' : 'Colleague Clinics'}
            title={isAr ? 'عيادات الزملاء (K)' : 'Colleague Clinics (K)'}
            className={`pointer-events-auto hidden md:flex h-11 px-3 rounded-2xl border-2 items-center gap-1.5 text-white active:scale-95 hover:brightness-110 transition-transform cursor-pointer ${plaqueSurface}`}
          >
            <Users className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="text-xs font-black tabular-nums">{onlineFriends}</span>
          </button>

          {/* Settings Gear */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={isAr ? 'الإعدادات' : 'Settings'}
            title={isAr ? 'الإعدادات' : 'Settings'}
            className={`pointer-events-auto w-10 h-10 sm:w-11 sm:h-11 rounded-2xl border-2 flex items-center justify-center text-sky-100 hover:brightness-110 active:scale-95 transition-transform cursor-pointer ${plaqueSurface}`}
          >
            <Settings className="w-5 h-5" />
          </button>

          {/* Player Avatar Badge with Level Plaque (matches reference art top-right) */}
          <button
            type="button"
            onClick={onOpenPlayerProfile}
            aria-label={isAr ? 'شخصيتي' : 'My Character'}
            title={isAr ? 'شخصيتي في العيادة (U)' : 'My Clinic Character (U)'}
            className="pointer-events-auto relative flex flex-col items-center shrink-0 active:scale-95 transition-transform cursor-pointer group"
          >
            <div className="relative w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-gradient-to-br from-sky-300 via-blue-500 to-[#0d274d] border-2 border-[#f5c04f] shadow-[0_6px_18px_rgba(7,24,51,0.55)] flex items-center justify-center overflow-hidden group-hover:brightness-110">
              <svg viewBox="0 0 36 36" className="w-9 h-9 sm:w-10 sm:h-10" aria-hidden="true">
                {isFemale && effectiveTarha && (
                  <path d="M10 14c0-5 3.6-9 8-9s8 4 8 9v6H10v-6z" fill={tarhaFill} />
                )}
                {isFemale && !effectiveTarha && (
                  <path d="M10 14c0-5 3.6-8.5 8-8.5s8 3.5 8 8.5v7H10v-7z" fill="#18100c" />
                )}
                <circle cx="18" cy="13" r="5.5" fill={PLAYER_DEFAULT_SKIN} />
                {!isFemale && (
                  <path
                    d="M12.5 11.5c0-3.5 2.5-5.5 5.5-5.5s5.5 2 5.5 5.5c-1.4-1.5-3.2-2-5.5-2s-4.1.5-5.5 2z"
                    fill="#18100c"
                  />
                )}
                {hasNiqab && (
                  <>
                    <path d="M12.7 10.6c1.5-2.1 9.1-2.1 10.6 0v1.2H12.7z" fill="#111216" />
                    <path
                      d="M12.4 13.8h11.2c-.3 3.4-2.5 5.5-5.6 5.5s-5.3-2.1-5.6-5.5z"
                      fill="#111216"
                    />
                    <rect x="17.3" y="11.6" width="1.4" height="2.4" fill="#111216" />
                  </>
                )}
                <path d="M8 31c1-6 4.5-9 10-9s9 3 10 9z" fill={coatOrShirtFill} />
                {outfit.medicalWear === 'lab_coat' && (
                  <path d="M15 22l3 4 3-4" fill="#0284c7" />
                )}
              </svg>
            </div>
            <div className="-mt-2.5 px-2 py-0.5 rounded-lg bg-[#0d274d] border border-[#f5c04f] text-[10px] font-black text-white leading-none tabular-nums shadow">
              LV {level}
            </div>
            <div className="mt-0.5 w-11 h-1 rounded-full bg-[#071833]/90 border border-white/15 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                style={{ width: `${Math.max(12, levelProgress)}%` }}
              />
            </div>
          </button>
        </div>
      </header>

      {/* Visiting Colleague Banner */}
      {visitingFriendName && (
        <div className="flex justify-center">
          <div className="pointer-events-auto flex items-center gap-2.5 bg-[#0d274d] text-white px-4 py-2 rounded-2xl border-2 border-[#f5c04f] shadow-xl">
            <span className="text-xs font-extrabold whitespace-nowrap">
              {isAr ? `زيارة عيادة: ${visitingFriendName}` : `Visiting: ${visitingFriendName}`}
            </span>
            <button
              type="button"
              onClick={onExitFriendVisit}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 text-xs font-black whitespace-nowrap active:scale-95 cursor-pointer"
            >
              {isAr ? 'عودة لعيادتي' : 'Back Home'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
