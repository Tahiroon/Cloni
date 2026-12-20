import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Edit3,
  Glasses,
  HeartPulse,
  Palette,
  Save,
  Shirt,
  Sparkles,
  Star,
  Stethoscope,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import {
  CLINICAL_RANKS,
  formatClinicSignTitle,
  getClinicalRank,
  PLAYER_DEFAULT_SKIN,
  PLAYER_EYEWEAR_COLORS,
  PLAYER_OUTFITS,
  PLAYER_SCRUB_COLORS,
  PLAYER_SKIN_TONES,
  PlayerOutfitDef,
  resolvePlayerOutfitMeta,
} from '../data/catalog';
import { usePlayerOutfitThumb } from '../engine3d/thumbRenderer';
import {
  EyewearStyle,
  Language,
  LightingMode,
  PlayerCharacterConfig,
  PlayerGender,
  PlayerOutfitId,
} from '../types/clinic';

interface PlayerCharacterModalProps {
  open: boolean;
  profile: PlayerCharacterConfig;
  language: Language;
  lightingMode?: LightingMode;
  clinicName?: string;
  studentId?: string;
  level?: number;
  xp?: number;
  patientsTreatedTotal?: number;
  redFlagsCaughtTotal?: number;
  satisfaction?: number;
  stars?: number;
  onClose: () => void;
  onChange: (next: PlayerCharacterConfig) => void;
}

const FEMALE_OUTFIT_ORDER: PlayerOutfitId[] = [
  'scrubs',
  'lab_coat',
  'shirt_pants',
  'female_abaya_closed',
  'female_abaya_light',
  'female_abaya_niqab',
];

const MALE_OUTFIT_ORDER: PlayerOutfitId[] = [
  'lab_coat',
  'scrubs',
  'shirt_pants',
];

const EYEWEAR_OPTIONS: Array<{ id: EyewearStyle; labelAr: string; labelEn: string }> = [
  { id: 'none', labelAr: 'بدون', labelEn: 'None' },
  { id: 'round', labelAr: 'دائرية', labelEn: 'Round' },
  { id: 'square', labelAr: 'مربعة', labelEn: 'Square' },
  { id: 'half_rim', labelAr: 'نصف إطار', labelEn: 'Half-Rim' },
  { id: 'sunglasses', labelAr: 'شمسية', labelEn: 'Sunglasses' },
];

const OutfitCardThumb: React.FC<{
  gender: PlayerGender;
  outfit: PlayerOutfitDef;
  hasTarha: boolean;
  skinTone?: string;
  isNight: boolean;
}> = ({ gender, outfit, hasTarha, skinTone, isNight }) => {
  const thumbUrl = usePlayerOutfitThumb(gender, outfit.id, hasTarha, {
    skinTone,
  });

  return (
    <div
      className={`w-full h-44 rounded-xl border flex items-center justify-center relative overflow-hidden ${
        isNight
          ? 'bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 border-slate-800'
          : 'bg-gradient-to-b from-sky-100/75 via-white to-emerald-50/70 border-slate-200/80'
      }`}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={outfit.nameEn}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-1 drop-shadow-md transition-transform duration-200 group-hover:scale-105"
        />
      ) : (
        <div className="w-7 h-7 rounded-full border-2 border-sky-400/40 border-t-sky-500 animate-spin" />
      )}

      {outfit.hasStethoscope && (
        <span
          className={`absolute top-1.5 end-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-0.5 ${
            isNight ? 'bg-sky-900/90 text-sky-200' : 'bg-sky-100 text-sky-700'
          }`}
        >
          <Stethoscope className="w-3 h-3" />
        </span>
      )}
    </div>
  );
};

function isSameProfile(a: PlayerCharacterConfig, b: PlayerCharacterConfig): boolean {
  return (
    a.gender === b.gender &&
    a.outfitId === b.outfitId &&
    a.hasTarha === b.hasTarha &&
    (a.displayName || '') === (b.displayName || '') &&
    (a.skinTone || PLAYER_DEFAULT_SKIN) === (b.skinTone || PLAYER_DEFAULT_SKIN) &&
    (a.eyewearStyle || 'none') === (b.eyewearStyle || 'none') &&
    (a.eyewearColor || '#1e293b') === (b.eyewearColor || '#1e293b') &&
    (a.scrubColorOverride || '') === (b.scrubColorOverride || '') &&
    (a.showStethoscope !== false) === (b.showStethoscope !== false)
  );
}

export const PlayerCharacterModal: React.FC<PlayerCharacterModalProps> = ({
  open,
  profile,
  language,
  lightingMode = 'day',
  clinicName,
  studentId,
  level = 1,
  xp = 0,
  patientsTreatedTotal = 0,
  redFlagsCaughtTotal = 0,
  satisfaction = 98,
  stars = 0,
  onClose,
  onChange,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'customize'>('profile');
  const [editingName, setEditingName] = useState(false);
  // Keep changes in draft state so nothing rebuilds or saves until the student taps "Save"
  const [draft, setDraft] = useState<PlayerCharacterConfig>(profile);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraft(profile);
      setEditingName(false);
    }
    wasOpenRef.current = open;
  }, [open, profile]);

  const isAr = language === 'ar';
  const isNight = lightingMode === 'night';
  const isFemale = draft.gender === 'female';
  const effectiveSkin = draft.skinTone || PLAYER_DEFAULT_SKIN;
  const effectiveEyewear = draft.eyewearStyle || 'none';
  const effectiveEyewearColor = draft.eyewearColor || '#1e293b';
  const effectiveScrubOverride = draft.scrubColorOverride || '';
  const effectiveShowSteth = draft.showStethoscope !== false;

  const isDirty = useMemo(() => !isSameProfile(draft, profile), [draft, profile]);
  const signPreviewTitle = useMemo(
    () => formatClinicSignTitle(draft.displayName),
    [draft.displayName]
  );

  const rank = useMemo(() => getClinicalRank(level), [level]);
  const xpInLevel = xp % 300;
  const xpPct = Math.min(100, Math.round((xpInLevel / 300) * 100));

  const previewUrl = usePlayerOutfitThumb(draft.gender, draft.outfitId, draft.hasTarha, {
    skinTone: effectiveSkin,
    scrubColorOverride: effectiveScrubOverride,
    eyewearStyle: effectiveEyewear,
    eyewearColor: effectiveEyewearColor,
    showStethoscope: effectiveShowSteth,
  });

  const currentOutfit = useMemo(
    () => resolvePlayerOutfitMeta(draft.outfitId),
    [draft.outfitId]
  );

  // Gender is automatically classified from the student account (never shown as a toggle)
  const availableOutfits = useMemo(() => {
    const order = isFemale ? FEMALE_OUTFIT_ORDER : MALE_OUTFIT_ORDER;
    return order
      .map((id) => PLAYER_OUTFITS.find((o) => o.id === id))
      .filter((o): o is PlayerOutfitDef => Boolean(o && o.genders.includes(draft.gender)));
  }, [isFemale, draft.gender]);

  if (!open) return null;

  const defaultDisplayName = 'demo';
  const shownName = draft.displayName?.trim() || defaultDisplayName;

  const getOutfitLabel = (o: PlayerOutfitDef) => {
    if (isFemale) {
      return isAr ? o.femaleNameAr || o.nameAr : o.femaleNameEn || o.nameEn;
    }
    return isAr ? o.nameAr : o.nameEn;
  };

  const getOutfitDesc = (o: PlayerOutfitDef) => {
    if (isFemale) {
      return isAr ? o.femaleDescAr || o.descAr : o.femaleDescEn || o.descEn;
    }
    return isAr ? o.descAr : o.descEn;
  };

  const handleSave = () => {
    const cleanedName = (draft.displayName || '').trim().slice(0, 32);
    onChange({
      ...draft,
      displayName: cleanedName || undefined,
    });
    setEditingName(false);
    onClose();
  };

  const handleDiscard = () => {
    setDraft(profile);
    setEditingName(false);
    onClose();
  };

  const cardSurface = isNight
    ? 'bg-slate-900 border-slate-700/90'
    : 'bg-white border-slate-200/90 shadow-sm';

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/80"
      onClick={handleDiscard}
    >
      <div
        className={`w-full max-w-3xl lg:max-w-4xl rounded-t-3xl sm:rounded-3xl shadow-2xl border flex flex-col max-h-[92vh] animate-in slide-in-from-bottom duration-200 overflow-hidden transition-colors ${
          isNight
            ? 'bg-slate-950 border-slate-700/90 text-slate-100'
            : 'bg-[#f4f7f5] border-white/80 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-4 pt-3 pb-3 text-white border-b shrink-0 ${
            isNight
              ? 'bg-gradient-to-r from-[#07162e] via-[#0c264a] to-[#082f49] border-sky-500/30'
              : 'bg-gradient-to-r from-[#0f3668] via-[#164b8a] to-[#0e4d7a] border-sky-300/30'
          }`}
        >
          <div className="w-10 h-1 bg-white/35 rounded-full mx-auto mb-2.5 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-300 to-emerald-400 text-slate-950 flex items-center justify-center shadow-md shrink-0">
                <UserRound className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-black leading-tight truncate">
                  {isAr ? 'الملف الشخصي' : 'Student Profile'}
                </h2>
                <p className="text-xs text-sky-100/85 truncate">
                  {signPreviewTitle || clinicName || 'عيادة د. demo'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDiscard}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 2-Tab Navigation: Profile / Customize */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/35 border border-white/15">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white text-[#0f3668] shadow'
                  : 'text-sky-100/90 hover:bg-white/10'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>{isAr ? 'الملف المهني' : 'Profile'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('customize')}
              className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'customize'
                  ? 'bg-emerald-400 text-slate-950 shadow'
                  : 'text-sky-100/90 hover:bg-white/10'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>{isAr ? 'تخصيص' : 'Customize'}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto custom-scroll space-y-4 flex-1">
          {activeTab === 'profile' ? (
            <>
              {/* Hero Card: Avatar + Editable Name + Live Outdoor Signboard Badge + Rank + Level/XP */}
              <div className={`rounded-2xl p-4 border flex flex-col sm:flex-row items-center gap-4 ${cardSurface}`}>
                <div
                  className={`w-36 h-52 rounded-2xl border flex items-center justify-center shrink-0 overflow-hidden shadow-inner relative ${
                    isNight
                      ? 'bg-gradient-to-b from-slate-800 via-slate-950 to-slate-900 border-slate-700'
                      : 'bg-gradient-to-b from-sky-100/80 via-white to-emerald-50/75 border-sky-200/80'
                  }`}
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={shownName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-1 drop-shadow-lg"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full border-2 border-sky-400/40 border-t-sky-500 animate-spin" />
                  )}
                </div>

                <div className="flex-1 w-full space-y-3">
                  {/* Name + Edit + Clinical Rank Badge */}
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex-1 min-w-[160px]">
                      {editingName ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={32}
                            autoFocus
                            value={draft.displayName ?? ''}
                            placeholder={isAr ? 'اكتب اسمك (مثال: أحمد)' : 'Enter your name'}
                            onChange={(e) =>
                              setDraft((prev) => ({ ...prev, displayName: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') setEditingName(false);
                            }}
                            className={`flex-1 px-2.5 py-1.5 rounded-lg text-sm font-black border outline-none ${
                              isNight
                                ? 'bg-slate-950 border-sky-500 text-white'
                                : 'bg-sky-50/60 border-sky-400 text-slate-900'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setEditingName(false)}
                            className="p-1.5 rounded-lg bg-emerald-500 text-white cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg sm:text-xl font-black leading-tight truncate">
                            {isAr ? `د. ${shownName}` : `Dr. ${shownName}`}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setEditingName(true)}
                            aria-label={isAr ? 'تعديل الاسم' : 'Edit name'}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                              isNight
                                ? 'border-slate-700 text-sky-300 hover:bg-slate-800'
                                : 'border-slate-200 text-sky-700 hover:bg-sky-50'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>{isAr ? 'تعديل' : 'Edit'}</span>
                          </button>
                        </div>
                      )}

                      {/* Live Preview of Outdoor Signboard Title */}
                      <div
                        className={`mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold max-w-full ${
                          isNight
                            ? 'bg-sky-950/60 border-sky-600/60 text-sky-200'
                            : 'bg-sky-50 border-sky-300 text-sky-900'
                        }`}
                      >
                        <span className="shrink-0">{isAr ? 'على اللافتة الخارجية:' : 'Outdoor Sign:'}</span>
                        <span className="font-black truncate">{signPreviewTitle}</span>
                      </div>

                      {studentId && (
                        <p className={`text-[11px] font-mono mt-1 ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                          ID: {studentId}
                        </p>
                      )}
                    </div>

                    {/* Clinical Rank Badge */}
                    <span
                      className={`px-3 py-1.5 rounded-xl bg-gradient-to-r ${rank.colorClass} text-white text-xs font-black shadow-sm shrink-0 flex items-center gap-1`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>{isAr ? rank.titleAr : rank.titleEn}</span>
                    </span>
                  </div>

                  {/* Level & XP Progress Bar */}
                  <div
                    className={`rounded-xl p-2.5 border ${
                      isNight ? 'bg-slate-950/75 border-slate-800' : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold mb-1.5">
                      <span className={isNight ? 'text-sky-300' : 'text-sky-700'}>
                        {isAr ? `المستوى ${level}` : `Level ${level}`}
                      </span>
                      <span className="tabular-nums opacity-85">
                        {xpInLevel} / 300 XP
                      </span>
                    </div>
                    <div className={`w-full h-2.5 rounded-full overflow-hidden ${isNight ? 'bg-slate-800' : 'bg-slate-200'}`}>
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${rank.colorClass} transition-all duration-300`}
                        style={{ width: `${Math.max(6, xpPct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Quick Customize Button */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className={`text-xs font-bold flex items-center gap-1.5 ${isNight ? 'text-slate-300' : 'text-slate-600'}`}>
                      <Shirt className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{getOutfitLabel(currentOutfit)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('customize')}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:brightness-110 active:scale-97 text-white text-xs sm:text-sm font-black shadow-md flex items-center gap-1.5 cursor-pointer transition-all"
                    >
                      <Palette className="w-4 h-4" />
                      <span>{isAr ? 'تخصيص الشخصية والملابس' : 'Customize Look'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Career Statistics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className={`rounded-2xl p-3 border ${cardSurface}`}>
                  <div className="flex items-center justify-between mb-1">
                    <Users className="w-4 h-4 text-sky-500" />
                    <span className="text-[10px] font-bold opacity-60">{isAr ? 'الإجمالي' : 'Total'}</span>
                  </div>
                  <div className="text-xl font-black tabular-nums">{patientsTreatedTotal}</div>
                  <div className={`text-[11px] font-bold ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isAr ? 'المرضى المعالجون' : 'Patients Treated'}
                  </div>
                </div>

                <div className={`rounded-2xl p-3 border ${cardSurface}`}>
                  <div className="flex items-center justify-between mb-1">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <span className="text-[10px] font-bold opacity-60">{isAr ? 'السلامة' : 'Safety'}</span>
                  </div>
                  <div className="text-xl font-black tabular-nums">{redFlagsCaughtTotal}</div>
                  <div className={`text-[11px] font-bold ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isAr ? 'علامات خطرة مكتشفة' : 'Red Flags Caught'}
                  </div>
                </div>

                <div className={`rounded-2xl p-3 border ${cardSurface}`}>
                  <div className="flex items-center justify-between mb-1">
                    <HeartPulse className="w-4 h-4 text-emerald-500" />
                    <span className="text-[10px] font-bold opacity-60">{isAr ? 'العيادة' : 'Clinic'}</span>
                  </div>
                  <div className="text-xl font-black tabular-nums">{satisfaction}%</div>
                  <div className={`text-[11px] font-bold ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isAr ? 'رضا المرضى' : 'Satisfaction'}
                  </div>
                </div>

                <div className={`rounded-2xl p-3 border ${cardSurface}`}>
                  <div className="flex items-center justify-between mb-1">
                    <Star className="w-4 h-4 text-cyan-400 fill-cyan-400" />
                    <span className="text-[10px] font-bold opacity-60">{isAr ? 'السمعة' : 'Rating'}</span>
                  </div>
                  <div className="text-xl font-black tabular-nums">{stars}</div>
                  <div className={`text-[11px] font-bold ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isAr ? 'نجوم التميز' : 'Stars Earned'}
                  </div>
                </div>
              </div>

              {/* Clinical Career Ladder */}
              <div className={`rounded-2xl p-3.5 border space-y-2.5 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-500" />
                    <span>{isAr ? 'سلم الترقيات المهنية في العلاج الطبيعي' : 'Clinical Career Ladder'}</span>
                  </h4>
                  <span className={`text-[11px] font-bold ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isAr ? `المرحلة الحالية: ${rank.titleAr}` : `Current: ${rank.titleEn}`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {CLINICAL_RANKS.map((tier) => {
                    const isCurrent = tier.id === rank.id;
                    const isUnlocked = level >= tier.minLevel;
                    return (
                      <div
                        key={tier.id}
                        className={`rounded-xl p-2.5 border transition-all ${
                          isCurrent
                            ? isNight
                              ? 'bg-sky-950/70 border-sky-400 ring-2 ring-sky-400/25'
                              : 'bg-sky-50 border-sky-500 ring-2 ring-sky-500/20'
                            : isUnlocked
                              ? isNight
                                ? 'bg-emerald-950/35 border-emerald-700/60'
                                : 'bg-emerald-50/70 border-emerald-200'
                              : isNight
                                ? 'bg-slate-950/60 border-slate-800 opacity-65'
                                : 'bg-slate-50 border-slate-200 opacity-70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black text-white bg-gradient-to-r ${tier.colorClass}`}
                          >
                            {tier.maxLevel ? `LV ${tier.minLevel}–${tier.maxLevel}` : `LV ${tier.minLevel}+`}
                          </span>
                          {isCurrent ? (
                            <span className="text-[10px] font-black text-emerald-500">
                              {isAr ? 'حالي' : 'Active'}
                            </span>
                          ) : isUnlocked ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : null}
                        </div>
                        <div className="text-xs font-black leading-snug">
                          {isAr ? tier.titleAr : tier.titleEn}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Live Draft Studio Portrait + Quick Toggles */}
              <div className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row items-center gap-4 ${cardSurface}`}>
                <div
                  className={`w-40 h-56 rounded-2xl border flex items-center justify-center shrink-0 overflow-hidden shadow-inner ${
                    isNight
                      ? 'bg-gradient-to-b from-slate-800 via-slate-950 to-slate-900 border-slate-700'
                      : 'bg-gradient-to-b from-sky-100/80 via-white to-emerald-50/75 border-sky-200/80'
                  }`}
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={getOutfitLabel(currentOutfit)}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-1 drop-shadow-lg"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full border-2 border-sky-400/40 border-t-sky-500 animate-spin" />
                  )}
                </div>

                <div className="flex-1 w-full space-y-3">
                  {/* Skin Tone Picker */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-extrabold ${isNight ? 'text-slate-300' : 'text-slate-700'}`}>
                        {isAr ? 'لون البشرة' : 'Skin Tone'}
                      </span>
                      <span className="text-[11px] font-bold opacity-70">
                        {isAr
                          ? PLAYER_SKIN_TONES.find((s) => s.hex.toLowerCase() === effectiveSkin.toLowerCase())?.labelAr || 'طبيعي'
                          : PLAYER_SKIN_TONES.find((s) => s.hex.toLowerCase() === effectiveSkin.toLowerCase())?.labelEn || 'Natural'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {PLAYER_SKIN_TONES.map((tone) => {
                        const selected = effectiveSkin.toLowerCase() === tone.hex.toLowerCase();
                        return (
                          <button
                            key={tone.hex}
                            type="button"
                            onClick={() => setDraft((prev) => ({ ...prev, skinTone: tone.hex }))}
                            title={isAr ? tone.labelAr : tone.labelEn}
                            aria-label={isAr ? tone.labelAr : tone.labelEn}
                            className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer hover:scale-105 ${
                              selected
                                ? 'border-emerald-400 ring-2 ring-emerald-400/40 scale-110'
                                : isNight
                                  ? 'border-slate-600'
                                  : 'border-white shadow'
                            }`}
                            style={{ backgroundColor: tone.hex }}
                          >
                            {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scrub / Coat Accent Color */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-extrabold ${isNight ? 'text-slate-300' : 'text-slate-700'}`}>
                        {isAr ? 'لون الملابس الطبية' : 'Outfit Accent Color'}
                      </span>
                      <span className="text-[11px] font-bold opacity-70">
                        {isAr
                          ? PLAYER_SCRUB_COLORS.find((c) => c.hex === effectiveScrubOverride)?.labelAr || 'مخصص'
                          : PLAYER_SCRUB_COLORS.find((c) => c.hex === effectiveScrubOverride)?.labelEn || 'Custom'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PLAYER_SCRUB_COLORS.map((col) => {
                        const selected = effectiveScrubOverride === col.hex;
                        return (
                          <button
                            key={col.hex || 'default'}
                            type="button"
                            onClick={() => setDraft((prev) => ({ ...prev, scrubColorOverride: col.hex }))}
                            title={isAr ? col.labelAr : col.labelEn}
                            className={`h-7 px-2.5 rounded-lg border text-[11px] font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                              selected
                                ? 'border-emerald-400 ring-2 ring-emerald-400/35'
                                : isNight
                                  ? 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                                  : 'border-slate-200 bg-slate-50 hover:border-sky-300'
                            }`}
                          >
                            {col.hex ? (
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                                style={{ backgroundColor: col.hex }}
                              />
                            ) : (
                              <Sparkles className="w-3 h-3 text-sky-400 shrink-0" />
                            )}
                            <span>{isAr ? col.labelAr : col.labelEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Accessories Row */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {currentOutfit.hasStethoscope && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, showStethoscope: !effectiveShowSteth }))
                        }
                        className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                          effectiveShowSteth
                            ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                            : isNight
                              ? 'bg-slate-950 text-slate-400 border-slate-700'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        <Stethoscope className="w-3.5 h-3.5" />
                        <span>
                          {isAr
                            ? effectiveShowSteth
                              ? 'السماعة الطبية: ظاهرة'
                              : 'السماعة الطبية: مخفية'
                            : effectiveShowSteth
                              ? 'Stethoscope: On'
                              : 'Stethoscope: Off'}
                        </span>
                      </button>
                    )}

                    {isFemale && currentOutfit.allowsTarhaToggle && (
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, hasTarha: !prev.hasTarha }))}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                          draft.hasTarha
                            ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                            : isNight
                              ? 'bg-slate-950 text-slate-400 border-slate-700'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        <span>
                          {isAr
                            ? draft.hasTarha
                              ? 'الطرحة: مفعّلة'
                              : 'الطرحة: بدون'
                            : draft.hasTarha
                              ? 'Tarha: On'
                              : 'Tarha: Off'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Eyewear Selector */}
              <div className={`rounded-2xl p-3.5 border space-y-2.5 ${cardSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                    <Glasses className="w-4 h-4 text-sky-500" />
                    <span>{isAr ? 'النظارة والإضافات' : 'Eyewear & Additions'}</span>
                  </h4>
                  {effectiveEyewear !== 'none' && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold opacity-70">
                        {isAr ? 'لون الإطار:' : 'Frame:'}
                      </span>
                      {PLAYER_EYEWEAR_COLORS.map((ec) => (
                        <button
                          key={ec.hex}
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, eyewearColor: ec.hex }))}
                          title={isAr ? ec.labelAr : ec.labelEn}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                            effectiveEyewearColor === ec.hex
                              ? 'border-emerald-400 scale-115'
                              : 'border-white/50'
                          }`}
                          style={{ backgroundColor: ec.hex }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {EYEWEAR_OPTIONS.map((opt) => {
                    const selected = effectiveEyewear === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, eyewearStyle: opt.id }))}
                        className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                          selected
                            ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                            : isNight
                              ? 'bg-slate-950/60 border-slate-700 text-slate-300 hover:border-slate-500'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-sky-300'
                        }`}
                      >
                        {isAr ? opt.labelAr : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Outfits Grid (Auto-classified by student account gender) */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h3
                    className={`text-xs sm:text-sm font-extrabold flex items-center gap-1.5 ${
                      isNight ? 'text-slate-300' : 'text-slate-700'
                    }`}
                  >
                    <Shirt className="w-4 h-4 text-sky-500" />
                    {isAr ? 'اختر الملابس' : 'Choose Your Outfit'}
                  </h3>
                  <span className={`text-[11px] font-bold ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                    {isAr ? 'تُطبق بعد الضغط على حفظ' : 'Applies when you tap Save'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {availableOutfits.map((outfit) => {
                    const selected = draft.outfitId === outfit.id;
                    return (
                      <button
                        key={outfit.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            outfitId: outfit.id,
                            scrubColorOverride:
                              outfit.medicalWear === 'none' ? '' : prev.scrubColorOverride,
                          }))
                        }
                        className={`group text-start rounded-2xl p-2.5 border flex flex-col justify-between gap-2 transition-all active:scale-98 cursor-pointer ${
                          selected
                            ? isNight
                              ? 'bg-sky-950/65 border-sky-400 ring-2 ring-sky-400/35 shadow-md'
                              : 'bg-sky-50/90 border-sky-500 ring-2 ring-sky-500/25 shadow-md'
                            : isNight
                              ? 'bg-slate-900 border-slate-700/90 hover:border-slate-500'
                              : 'bg-white border-slate-200/90 hover:border-sky-300 shadow-sm'
                        }`}
                      >
                        <div>
                          <OutfitCardThumb
                            gender={draft.gender}
                            outfit={outfit}
                            hasTarha={draft.hasTarha}
                            skinTone={effectiveSkin}
                            isNight={isNight}
                          />
                          <h4
                            className={`mt-2 text-xs font-extrabold leading-snug ${
                              isNight ? 'text-slate-100' : 'text-slate-900'
                            }`}
                          >
                            {getOutfitLabel(outfit)}
                          </h4>
                          <p
                            className={`mt-0.5 text-[11px] leading-snug line-clamp-2 ${
                              isNight ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {getOutfitDesc(outfit)}
                          </p>
                        </div>

                        <div
                          className={`w-full py-1.5 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 ${
                            selected
                              ? 'bg-emerald-500 text-white shadow-sm'
                              : isNight
                                ? 'bg-slate-800 text-slate-200'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                          <span>
                            {selected
                              ? isAr
                                ? 'محدد'
                                : 'Selected'
                              : isAr
                                ? 'اختيار'
                                : 'Select'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Performance-Friendly Sticky Save Footer */}
        <div
          className={`px-4 py-3 border-t flex items-center justify-between gap-3 shrink-0 ${
            isNight
              ? 'bg-slate-900/95 border-slate-800'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="min-w-0">
            {isDirty ? (
              <span className="text-xs font-extrabold text-amber-500 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span>{isAr ? 'لديك تعديلات غير محفوظة' : 'Unsaved changes'}</span>
              </span>
            ) : (
              <span className={`text-xs font-bold ${isNight ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'جميع التغييرات محفوظة' : 'All changes saved'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscard}
              className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                isNight
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-md transition-all cursor-pointer active:scale-97 ${
                isDirty
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:brightness-110'
                  : isNight
                    ? 'bg-sky-700 text-white hover:bg-sky-600'
                    : 'bg-sky-600 text-white hover:bg-sky-500'
              }`}
            >
              <Save className="w-4 h-4" />
              <span>{isAr ? 'حفظ التعديلات' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
