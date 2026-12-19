import React, { useState } from 'react';
import {
  Cloud,
  Gauge,
  Globe,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Language, LightingMode } from '../types/clinic';

export type GraphicsQualityMode = 'eco' | 'balanced' | 'high';

interface SettingsModalProps {
  open: boolean;
  language: Language;
  soundEnabled: boolean;
  lightingMode: LightingMode;
  graphicsQuality?: GraphicsQualityMode;
  showPlayerInClinic?: boolean;
  studentId: string;
  clinicSignTitle?: string;
  lastSyncedAt: string | null;
  onClose: () => void;
  onToggleLanguage: (lang: Language) => void;
  onToggleSound: () => void;
  onChangeLightingMode: (mode: LightingMode) => void;
  onChangeGraphicsQuality?: (mode: GraphicsQualityMode) => void;
  onToggleShowPlayer?: () => void;
  onOpenProfile?: () => void;
  onManualSync: () => void;
  onClearCacheAndReload?: () => void;
  onResetClinic: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  language,
  soundEnabled,
  lightingMode,
  graphicsQuality = 'balanced',
  showPlayerInClinic = true,
  studentId,
  clinicSignTitle,
  lastSyncedAt,
  onClose,
  onToggleLanguage,
  onToggleSound,
  onChangeLightingMode,
  onChangeGraphicsQuality,
  onToggleShowPlayer,
  onOpenProfile,
  onManualSync,
  onClearCacheAndReload,
  onResetClinic,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;
  const isAr = language === 'ar';
  const isNight = lightingMode === 'night';

  const cardClass = isNight
    ? 'bg-slate-800/90 border-slate-700 text-slate-100'
    : 'bg-slate-50 border-slate-200 text-slate-800';

  const qualityOptions: Array<{ id: GraphicsQualityMode; labelAr: string; labelEn: string }> = [
    { id: 'eco', labelAr: 'خفيف', labelEn: 'Eco' },
    { id: 'balanced', labelAr: 'متوازن', labelEn: 'Balanced' },
    { id: 'high', labelAr: 'فائق', labelEn: 'High' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80"
      onClick={() => {
        setConfirmReset(false);
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm md:max-w-md rounded-3xl shadow-2xl border overflow-hidden transition-colors flex flex-col max-h-[90vh] ${
          isNight ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-5 py-4 text-white flex items-center justify-between shrink-0 ${
            isNight
              ? 'bg-gradient-to-r from-[#061124] to-[#0c2d57] border-b border-slate-700/80'
              : 'bg-gradient-to-r from-[#0f294a] to-[#0284c7]'
          }`}
        >
          <div>
            <h2 className="text-base font-extrabold">
              {isAr ? 'إعدادات العيادة والحساب' : 'Clinic & Account Settings'}
            </h2>
            {clinicSignTitle && (
              <p className="text-[11px] text-sky-100/80 mt-0.5">{clinicSignTitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmReset(false);
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto custom-scroll">
          {/* Quick Profile / Signboard Name Shortcut */}
          {onOpenProfile && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile();
              }}
              className={`w-full flex items-center justify-between p-3 rounded-2xl border text-start transition-colors cursor-pointer ${
                isNight
                  ? 'bg-emerald-950/35 border-emerald-700/60 hover:bg-emerald-950/55'
                  : 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <UserRound className="w-4 h-4 text-emerald-500" />
                <div>
                  <div className="text-sm font-extrabold">
                    {isAr ? 'الملف الشخصي واللافتة' : 'Profile & Signboard Name'}
                  </div>
                  <div className={`text-[11px] ${isNight ? 'text-emerald-200/80' : 'text-emerald-700'}`}>
                    {isAr ? 'تغيير الاسم أو المظهر وتخصيص الشخصية' : 'Edit name, signboard & avatar'}
                  </div>
                </div>
              </div>
              <span className="text-xs font-black text-emerald-500">
                {isAr ? 'فتح' : 'Open'}
              </span>
            </button>
          )}

          {/* Language */}
          <div className={`flex items-center justify-between p-3 rounded-2xl border ${cardClass}`}>
            <div className="flex items-center gap-2.5">
              <Globe className={`w-4 h-4 ${isNight ? 'text-sky-400' : 'text-sky-600'}`} />
              <span className="text-sm font-bold">
                {isAr ? 'لغة الواجهة' : 'Language'}
              </span>
            </div>
            <div className={`flex items-center gap-1 p-1 rounded-xl ${isNight ? 'bg-slate-950' : 'bg-slate-200'}`}>
              <button
                type="button"
                onClick={() => onToggleLanguage('ar')}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                  isAr
                    ? isNight
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-white text-sky-700 shadow-sm'
                    : isNight
                      ? 'text-slate-400'
                      : 'text-slate-600'
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => onToggleLanguage('en')}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                  !isAr
                    ? isNight
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-white text-sky-700 shadow-sm'
                    : isNight
                      ? 'text-slate-400'
                      : 'text-slate-600'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {/* Sound FX */}
          <div className={`flex items-center justify-between p-3 rounded-2xl border ${cardClass}`}>
            <div className="flex items-center gap-2.5">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span className="text-sm font-bold">
                {isAr ? 'المؤثرات الصوتية' : 'Sound Effects'}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-500 text-white'
                  : isNight
                    ? 'bg-slate-700 text-slate-300'
                    : 'bg-slate-200 text-slate-600'
              }`}
            >
              {soundEnabled ? (isAr ? 'مفعل' : 'On') : isAr ? 'صامت' : 'Muted'}
            </button>
          </div>

          {/* Day / Night Mode */}
          <div className={`flex items-center justify-between p-3 rounded-2xl border ${cardClass}`}>
            <div className="flex items-center gap-2.5">
              {isNight ? (
                <Moon className="w-4 h-4 text-indigo-400" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
              <span className="text-sm font-bold">
                {isAr ? 'وضع الإضاءة' : 'Time & Lighting'}
              </span>
            </div>
            <div className={`flex items-center gap-1 p-1 rounded-xl ${isNight ? 'bg-slate-950' : 'bg-slate-200'}`}>
              <button
                type="button"
                onClick={() => onChangeLightingMode('day')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  !isNight
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>{isAr ? 'النهار' : 'Day'}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeLightingMode('night')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  isNight
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>{isAr ? 'الليل' : 'Night'}</span>
              </button>
            </div>
          </div>

          {/* Graphics / Mobile Performance Mode */}
          {onChangeGraphicsQuality && (
            <div className={`p-3 rounded-2xl border space-y-2 ${cardClass}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-cyan-500" />
                  <span className="text-sm font-bold">
                    {isAr ? 'جودة الرسوم والأداء' : 'Graphics & Performance'}
                  </span>
                </div>
              </div>
              <div className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${isNight ? 'bg-slate-950' : 'bg-slate-200'}`}>
                {qualityOptions.map((opt) => {
                  const active = graphicsQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeGraphicsQuality(opt.id)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white shadow-sm'
                          : isNight
                            ? 'text-slate-400 hover:text-slate-200'
                            : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {isAr ? opt.labelAr : opt.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Show / Hide Player Character in Clinic */}
          {onToggleShowPlayer && (
            <div className={`flex items-center justify-between p-3 rounded-2xl border ${cardClass}`}>
              <div className="flex items-center gap-2.5">
                <UserRound className="w-4 h-4 text-sky-500" />
                <span className="text-sm font-bold">
                  {isAr ? 'إظهار شخصيتي بالعيادة' : 'Show My Character'}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleShowPlayer}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                  showPlayerInClinic
                    ? 'bg-emerald-500 text-white'
                    : isNight
                      ? 'bg-slate-700 text-slate-300'
                      : 'bg-slate-200 text-slate-600'
                }`}
              >
                {showPlayerInClinic ? (isAr ? 'ظاهرة' : 'Visible') : isAr ? 'مخفية' : 'Hidden'}
              </button>
            </div>
          )}

          {/* Offline-First + Cloud Sync */}
          <div
            className={`p-3 rounded-2xl border space-y-2 ${
              isNight ? 'bg-sky-950/60 border-sky-800/70' : 'bg-sky-50 border-sky-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cloud className={`w-4 h-4 ${isNight ? 'text-sky-400' : 'text-sky-600'}`} />
                <span className={`text-xs font-extrabold ${isNight ? 'text-sky-200' : 'text-sky-900'}`}>
                  {isAr ? 'الحفظ والمزامنة' : 'Cloud & Local Save'}
                </span>
              </div>
              <button
                type="button"
                onClick={onManualSync}
                className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-bold hover:bg-sky-500 cursor-pointer"
              >
                {isAr ? 'مزامنة الآن' : 'Sync Now'}
              </button>
            </div>
            <div className={`text-[11px] font-mono ${isNight ? 'text-slate-300' : 'text-slate-600'}`}>
              ID: {studentId}
            </div>
            <div className={`text-[11px] ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
              {lastSyncedAt
                ? `${isAr ? 'آخر مزامنة:' : 'Last synced:'} ${new Date(lastSyncedAt).toLocaleTimeString()}`
                : isAr
                  ? 'محفوظ محلياً وجاهز للمزامنة'
                  : 'Saved locally — ready to sync'}
            </div>
          </div>

          {/* Check Updates / Clear Asset Cache */}
          {onClearCacheAndReload && (
            <button
              type="button"
              onClick={onClearCacheAndReload}
              className={`w-full py-2.5 rounded-2xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                isNight
                  ? 'border-sky-800/80 text-sky-300 hover:bg-sky-950/60'
                  : 'border-sky-200 text-sky-700 hover:bg-sky-50'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isAr ? 'تحديث النسخة وتنظيف الكاش القديم' : 'Check Updates & Clear Cache'}</span>
            </button>
          )}

          {/* Reset Clinic with Safe Inline 2-Step Confirmation */}
          {confirmReset ? (
            <div
              className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                isNight
                  ? 'bg-rose-950/50 border-rose-700/80'
                  : 'bg-rose-50 border-rose-200'
              }`}
            >
              <span className="text-xs font-extrabold text-rose-500">
                {isAr ? 'هل أنت متأكد من إعادة الضبط؟' : 'Confirm clinic reset?'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded-lg bg-slate-500/20 text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'تراجع' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetClinic();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-black cursor-pointer hover:bg-rose-500"
                >
                  {isAr ? 'تأكيد' : 'Reset'}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className={`w-full py-2.5 rounded-2xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                isNight
                  ? 'border-rose-800/80 text-rose-400 hover:bg-rose-950/60'
                  : 'border-rose-200 text-rose-600 hover:bg-rose-50'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? 'إعادة ضبط العيادة للوضع الابتدائي' : 'Reset Clinic to Starter Layout'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
