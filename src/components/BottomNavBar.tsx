import React from 'react';
import {
  BellRing,
  Check,
  ClipboardList,
  Moon,
  Move,
  Navigation,
  ShoppingCart,
  Sun,
  Users,
} from 'lucide-react';
import { Language, LightingMode, NavTab } from '../types/clinic';

interface BottomNavBarProps {
  activeTab: NavTab | null;
  editMode: boolean;
  language: Language;
  lightingMode?: LightingMode;
  storeAlert: boolean;
  disabled?: boolean;
  waitingCount?: number;
  missionsReadyCount?: number;
  onlineFriends?: number;
  onSelectTab: (tab: NavTab) => void;
  onToggleEditMode: () => void;
  onOpenWaitingQueue?: () => void;
  onOpenFriends?: () => void;
  onToggleLightingMode?: () => void;
  onRecenterCamera?: () => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = React.memo(({
  activeTab,
  editMode,
  language,
  lightingMode = 'day',
  storeAlert,
  disabled = false,
  waitingCount = 0,
  missionsReadyCount = 0,
  onlineFriends = 0,
  onSelectTab,
  onToggleEditMode,
  onOpenWaitingQueue,
  onOpenFriends,
  onToggleLightingMode,
  onRecenterCamera,
}) => {
  const isAr = language === 'ar';
  const isNight = lightingMode === 'night';

  const navyCard = isNight
    ? 'bg-[#071833]/96 border-[#38bdf8]/40 text-white shadow-[0_8px_24px_rgba(2,8,23,0.72)]'
    : 'bg-[#0d274d]/95 border-[#f5c04f]/45 text-white shadow-[0_8px_22px_rgba(7,24,51,0.48)]';

  const dockSurface = isNight
    ? 'bg-[#071833]/95 border-[#38bdf8]/35 shadow-[0_14px_34px_rgba(2,8,23,0.76)] text-slate-100'
    : 'bg-[#0d274d]/95 border-[#f5c04f]/45 shadow-[0_14px_34px_rgba(7,24,51,0.52)] text-white';

  return (
    <>
      {/* Mobile Right-Side Floating Action Rail (matching reference art layout) */}
      <aside
        aria-label={isAr ? 'أزرار العيادة السريعة' : 'Quick Clinic Actions'}
        dir="ltr"
        className="md:hidden fixed right-2.5 top-[88px] z-20 flex flex-col gap-2 pointer-events-none"
      >
        {/* Store Button */}
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.currentTarget.blur();
            onSelectTab('store');
          }}
          className={`pointer-events-auto relative w-[58px] min-h-[58px] py-1.5 px-1 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition-transform ${navyCard} ${
            activeTab === 'store' ? 'ring-2 ring-[#f5c04f] scale-[1.03]' : ''
          } ${disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-95 hover:brightness-110'}`}
        >
          <ShoppingCart className="w-5 h-5 text-white stroke-[2.2]" />
          <span className="text-[10px] font-black leading-tight text-sky-100">
            {isAr ? 'المتجر' : 'Store'}
          </span>
          {storeAlert && (
            <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border-2 border-white shadow">
              !
            </span>
          )}
        </button>

        {/* Colleagues / Friends Button */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenFriends?.();
          }}
          className={`pointer-events-auto relative w-[58px] min-h-[58px] py-1.5 px-1 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 hover:brightness-110 ${navyCard}`}
        >
          <Users className="w-5 h-5 text-sky-200 stroke-[2.2]" />
          <span className="text-[10px] font-black leading-tight text-sky-100">
            {isAr ? 'الأصدقاء' : 'Friends'}
          </span>
          {onlineFriends > 0 && (
            <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center border-2 border-[#0d274d] tabular-nums shadow">
              {onlineFriends}
            </span>
          )}
        </button>

        {/* Missions Button */}
        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.currentTarget.blur();
            onSelectTab('missions');
          }}
          className={`pointer-events-auto relative w-[58px] min-h-[58px] py-1.5 px-1 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition-transform ${navyCard} ${
            activeTab === 'missions' ? 'ring-2 ring-[#f5c04f] scale-[1.03]' : ''
          } ${disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-95 hover:brightness-110'}`}
        >
          <ClipboardList className="w-5 h-5 text-amber-300 stroke-[2.2]" />
          <span className="text-[10px] font-black leading-tight text-sky-100">
            {isAr ? 'المهام' : 'Missions'}
          </span>
          {missionsReadyCount > 0 && (
            <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center border-2 border-[#0d274d] tabular-nums shadow">
              {missionsReadyCount}
            </span>
          )}
        </button>
      </aside>

      {/* Mobile Bottom Controls (< 768px): Iconic Bottom-Left Recenter Arrow + Bottom-Right Rearrange Toggle */}
      <nav
        aria-label="Mobile Clinic Navigation"
        dir="ltr"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-3 pt-2 pb-[max(0.85rem,env(safe-area-inset-bottom))] pointer-events-none"
      >
        <div className="max-w-5xl mx-auto flex items-end justify-between gap-3">
          {/* Bottom-Left: Signature Royal-Navy Camera Recenter Arrow Button */}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRecenterCamera?.();
            }}
            aria-label={isAr ? 'إعادة تمركز الكاميرا' : 'Recenter Camera'}
            title={isAr ? 'العودة لوسط العيادة' : 'Recenter Clinic View'}
            className={`pointer-events-auto w-14 h-14 rounded-2xl border-2 flex items-center justify-center transition-transform active:scale-95 hover:brightness-110 cursor-pointer ${navyCard}`}
          >
            <Navigation className="w-6 h-6 text-white fill-white rotate-12" />
          </button>

          {/* Bottom-Right: Warm Gold Rearrange / Done Toggle Button */}
          <button
            type="button"
            disabled={disabled}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.code === 'Space') {
                e.preventDefault();
              }
            }}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleEditMode();
            }}
            className={`pointer-events-auto min-w-[144px] h-12 px-5 rounded-2xl flex items-center justify-center gap-2 border-2 shadow-[0_8px_20px_rgba(7,24,51,0.45)] transition-all whitespace-nowrap shrink-0 ${
              editMode
                ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 border-emerald-200 ring-2 ring-white font-black'
                : 'game-btn-gold text-slate-950 border-amber-200 font-black'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-95 hover:brightness-105'}`}
          >
            {editMode ? (
              <Check className="w-5 h-5 stroke-[2.6] shrink-0" />
            ) : (
              <Move className="w-4 h-4 stroke-[2.4] shrink-0" />
            )}
            <span className="text-sm">
              {editMode
                ? isAr
                  ? 'إنهاء الترتيب'
                  : 'Done Editing'
                : isAr
                  ? 'ترتيب العيادة'
                  : 'Rearrange'}
            </span>
          </button>
        </div>
      </nav>

      {/* Desktop / Laptop / Tablet Centered Command Dock (>= 768px) */}
      <nav
        aria-label="PC Clinic Command Dock"
        dir="ltr"
        onPointerDown={(e) => e.stopPropagation()}
        className="hidden md:flex fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex-col items-center gap-1.5 pointer-events-none max-w-[96vw]"
      >
        <div
          className={`pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-2xl border-2 ${dockSurface}`}
        >
          {/* Camera Recenter */}
          {onRecenterCamera && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRecenterCamera();
              }}
              title={isAr ? 'العودة لوسط العيادة (Home / Space)' : 'Recenter View (Home / Space)'}
              aria-label={isAr ? 'إعادة تمركز الكاميرا' : 'Recenter Camera'}
              className="h-10 w-10 rounded-xl flex items-center justify-center bg-[#153a6e] hover:bg-[#1d4e92] border border-sky-300/25 text-white transition-all cursor-pointer active:scale-95"
            >
              <Navigation className="w-4 h-4 fill-white rotate-12" />
            </button>
          )}

          {/* Store [B] */}
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectTab('store');
            }}
            title={isAr ? 'متجر العيادة (B)' : 'Clinic Store (B)'}
            className={`relative h-10 px-4 rounded-xl flex items-center gap-2 text-white border transition-all whitespace-nowrap cursor-pointer ${
              isNight
                ? 'border-sky-400/50 bg-gradient-to-b from-sky-600 to-slate-900'
                : 'border-sky-300/50 bg-gradient-to-b from-sky-500 to-blue-800'
            } ${
              activeTab === 'store' ? 'ring-2 ring-[#f5c04f] -translate-y-0.5' : ''
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:brightness-110 active:scale-95'}`}
          >
            <ShoppingCart className="w-4 h-4 stroke-[2.2] shrink-0" />
            <span className="text-xs font-black">{isAr ? 'المتجر' : 'Store'}</span>
            <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-black/30 text-[10px] font-mono text-sky-200">
              B
            </kbd>
            {storeAlert && (
              <span className="absolute -top-1.5 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center border border-white shadow">
                !
              </span>
            )}
          </button>

          {/* Missions [M] */}
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectTab('missions');
            }}
            title={isAr ? 'المهام السريرية (M)' : 'Clinical Missions (M)'}
            className={`relative h-10 px-3 rounded-xl flex items-center gap-1.5 border text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'missions'
                ? 'bg-sky-500 border-sky-300 text-slate-950'
                : 'bg-[#153a6e]/90 hover:bg-[#1d4e92] border-white/15 text-slate-100'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}
          >
            <ClipboardList className="w-4 h-4 shrink-0 text-amber-300" />
            <span>{isAr ? 'المهام' : 'Missions'}</span>
            <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-black/30 text-[10px] font-mono text-slate-200">
              M
            </kbd>
            {missionsReadyCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black tabular-nums leading-none">
                {missionsReadyCount}
              </span>
            )}
          </button>

          {/* Waiting Queue [Tab] */}
          {onOpenWaitingQueue && (
            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenWaitingQueue();
              }}
              title={isAr ? 'قائمة الانتظار (Tab)' : 'Waiting Queue (Tab)'}
              className={`relative h-10 px-3 rounded-xl flex items-center gap-1.5 border text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                waitingCount > 0
                  ? 'bg-sky-700 hover:bg-sky-600 border-amber-300/70 text-white'
                  : 'bg-[#153a6e]/90 hover:bg-[#1d4e92] border-white/15 text-slate-100'
              } ${disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}
            >
              <BellRing className={`w-4 h-4 shrink-0 ${waitingCount > 0 ? 'text-amber-300' : 'text-sky-300'}`} />
              <span>{isAr ? 'الانتظار' : 'Queue'}</span>
              {waitingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black tabular-nums leading-none">
                  {waitingCount}
                </span>
              )}
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-black/30 text-[10px] font-mono text-slate-200">
                Tab
              </kbd>
            </button>
          )}

          {/* Colleagues [K] */}
          {onOpenFriends && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenFriends();
              }}
              title={isAr ? 'زملاء العيادة (K)' : 'Colleagues (K)'}
              className="h-10 px-3 rounded-xl flex items-center gap-1.5 bg-[#153a6e]/90 hover:bg-[#1d4e92] border border-white/15 text-slate-100 text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer active:scale-95"
            >
              <Users className="w-4 h-4 shrink-0 text-sky-300" />
              <span className="hidden lg:inline">{isAr ? 'الزملاء' : 'Clinics'}</span>
              <span className="text-[11px] font-mono text-emerald-300 tabular-nums">{onlineFriends}</span>
            </button>
          )}

          {/* Quick Day/Night Toggle [L] */}
          {onToggleLightingMode && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleLightingMode();
              }}
              title={isAr ? 'تبديل الليل / النهار (L)' : 'Toggle Day / Night (L)'}
              className="h-10 px-2.5 rounded-xl flex items-center gap-1.5 bg-[#153a6e]/90 hover:bg-[#1d4e92] border border-white/15 text-slate-100 text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer active:scale-95"
            >
              {isNight ? (
                <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
              ) : (
                <Sun className="w-4 h-4 text-amber-300 shrink-0" />
              )}
              <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-black/30 text-[10px] font-mono text-slate-200">
                L
              </kbd>
            </button>
          )}

          {/* Rearrange [V] */}
          <button
            type="button"
            disabled={disabled}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.code === 'Space') {
                e.preventDefault();
              }
            }}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleEditMode();
            }}
            title={isAr ? 'وضع ترتيب العيادة (V)' : 'Rearrange Clinic Mode (V)'}
            className={`h-10 px-4 rounded-xl flex items-center gap-2 border transition-all whitespace-nowrap cursor-pointer ${
              editMode
                ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 border-emerald-200 ring-2 ring-white font-black'
                : 'game-btn-gold text-slate-950 border-amber-200 font-black'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:brightness-105 active:scale-95'}`}
          >
            {editMode ? (
              <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
            ) : (
              <Move className="w-4 h-4 stroke-[2.3] shrink-0" />
            )}
            <span className="text-xs">
              {editMode
                ? isAr
                  ? 'إنهاء الترتيب'
                  : 'Done Editing'
                : isAr
                  ? 'ترتيب العيادة'
                  : 'Rearrange'}
            </span>
            <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-black/15 text-[10px] font-mono text-slate-900">
              V
            </kbd>
          </button>
        </div>

        {/* Subtle Desktop Control Hint Footer */}
        <div className="hidden lg:flex items-center gap-2.5 px-3 py-0.5 rounded-full bg-[#071833]/85 border border-white/15 text-[10px] font-bold text-sky-100/90">
          <span><kbd className="text-amber-300 font-mono">WASD</kbd> {isAr ? 'تحريك' : 'Pan'}</span>
          <span className="text-slate-500">·</span>
          <span><kbd className="text-amber-300 font-mono">Right-Drag</kbd> {isAr ? 'سحب' : 'Drag Map'}</span>
          <span className="text-slate-500">·</span>
          <span><kbd className="text-amber-300 font-mono">Q/E</kbd> {isAr ? 'تدوير' : 'Orbit'}</span>
          <span className="text-slate-500">·</span>
          <span><kbd className="text-amber-300 font-mono">Scroll</kbd> {isAr ? 'تقريب' : 'Zoom'}</span>
          <span className="text-slate-500">·</span>
          <span><kbd className="text-amber-300 font-mono">Space</kbd> {isAr ? 'توسيط' : 'Center'}</span>
        </div>
      </nav>
    </>
  );
});
