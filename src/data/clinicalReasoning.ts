import { ClinicalCase, Language, RoomSpecialty } from '../types/clinic';

export type HistoryCategory = 'hpi' | 'pmh' | 'redflags' | 'social';

export interface HistoryQuestionItem {
  id: string;
  category: HistoryCategory;
  tagEn: string;
  qAr: string;
  qEn: string;
  aAr: string;
  aEn: string;
}

interface HistoryCategoryMeta {
  id: HistoryCategory;
  labelAr: string;
  labelEn: string;
  shortEn: string;
}

export const HISTORY_CATEGORIES: HistoryCategoryMeta[] = [
  { id: 'hpi', labelAr: 'المرض الحالي', labelEn: 'Present Illness (HPI)', shortEn: 'HPI' },
  { id: 'pmh', labelAr: 'الطبي والجراحي', labelEn: 'Past Medical (PMH)', shortEn: 'PMH' },
  { id: 'redflags', labelAr: 'علامات الخطر', labelEn: 'Red Flags', shortEn: 'Red Flags' },
  { id: 'social', labelAr: 'الوظيفة والأهداف', labelEn: 'Social & Goals', shortEn: 'Social' },
];

export type ModalityId =
  | 'tens_ifc'
  | 'ultrasound'
  | 'laser_hilt'
  | 'heat_ir'
  | 'cryo'
  | 'traction_cpm'
  | 'hydro'
  | 'exercise';

interface PrescriptionModalityOption {
  id: ModalityId;
  nameEn: string;
  subAr: string;
  subEn: string;
}

export const PRESCRIPTION_MODALITIES: PrescriptionModalityOption[] = [
  { id: 'tens_ifc', nameEn: 'TENS / IFC', subAr: 'تخفيف الألم الكهربائي', subEn: 'Electro-analgesia' },
  { id: 'ultrasound', nameEn: 'Therapeutic US', subAr: 'موجات فوق صوتية', subEn: 'Deep thermal / repair' },
  { id: 'laser_hilt', nameEn: 'Laser (HILT)', subAr: 'ليزر عالي الشدة', subEn: 'Photobiomodulation' },
  { id: 'heat_ir', nameEn: 'IR / Hot Pack', subAr: 'حرارة سطحية وأشعة', subEn: 'Superficial heat' },
  { id: 'cryo', nameEn: 'Cryotherapy', subAr: 'كمادات وتبريد علاجي', subEn: 'Edema & acute pain' },
  { id: 'traction_cpm', nameEn: 'Traction / CPM', subAr: 'شد فقري أو تحريك آلي', subEn: 'Decompression / ROM' },
  { id: 'hydro', nameEn: 'Hydrotherapy', subAr: 'علاج وتمرين مائي', subEn: 'Aquatic offloading' },
  { id: 'exercise', nameEn: 'Therapeutic Ex.', subAr: 'تمارين علاجية وتأهيل', subEn: 'Strength & mobility' },
];

export type HomePrecautionId = 'hep' | 'ergonomics' | 'activity_mod' | 'urgent_ref';

interface HomePrecautionOption {
  id: HomePrecautionId;
  nameEn: string;
  labelAr: string;
}

export const HOME_PRECAUTION_OPTIONS: HomePrecautionOption[] = [
  { id: 'hep', nameEn: 'Home Exercise (HEP)', labelAr: 'برنامج تمارين منزلي' },
  { id: 'ergonomics', nameEn: 'Ergonomic Advice', labelAr: 'تعديل الوضعية والعمل' },
  { id: 'activity_mod', nameEn: 'Load Management', labelAr: 'تقنين الأحمال اليومية' },
  { id: 'urgent_ref', nameEn: 'Medical Referral', labelAr: 'إحالة طبية عاجلة' },
];

export function buildCategorizedHistory(c: ClinicalCase): HistoryQuestionItem[] {
  const lower = `${c.id} ${c.chiefComplaintEn} ${c.onsetEn}`.toLowerCase();
  const isPostOp =
    lower.includes('post-op') ||
    lower.includes('post-acl') ||
    lower.includes('reconstruction') ||
    lower.includes('orif') ||
    lower.includes('عملية');
  const isNeuro = c.specialty === 'neurorehab';
  const isHydro = c.specialty === 'hydrotherapy';
  const isAcute =
    c.vasPain >= 7 ||
    lower.includes('24 hours') ||
    lower.includes('sudden') ||
    lower.includes('أسبوع') ||
    lower.includes('ساعة');

  // HPI answers
  const hpiOnsetAr = `أعاني من ${c.chiefComplaintAr}، وقد بدأت المشكلة ${c.onsetAr}.`;
  const hpiOnsetEn = `I have ${c.chiefComplaintEn}, and it started ${c.onsetEn}.`;

  const hpiBehaviorAr = `يزداد الألم مع ${c.aggravatingAr}، بينما يتحسن عند ${c.easingAr}.`;
  const hpiBehaviorEn = `Symptoms worsen with ${c.aggravatingEn}, and ease with ${c.easingEn}.`;

  const hpi24hAr = isAcute
    ? `شدة الألم تصل إلى ${c.vasPain}/10؛ أشعر بتيبس أو انزعاج أكبر في الصباح وعند بداية الحركة.`
    : `شدة الألم حوالي ${c.vasPain}/10 وتزداد بنهاية اليوم مع المجهود المتكرر.`;
  const hpi24hEn = isAcute
    ? `Pain reaches ${c.vasPain}/10; it feels stiffest first thing in the morning or after resting.`
    : `Pain averages ${c.vasPain}/10 and builds up toward the end of the day with repeated load.`;

  // PMH / Surgical answers
  const pmhSurgAr = isPostOp
    ? `نعم، خضعت للتدخل الجراحي المذكور (${c.onsetAr}) وأتابع حالياً برنامج التأهيل دون التهابات أو مضاعفات سابقة.`
    : `لم أجرِ عمليات جراحية في هذه المنطقة من قبل، وهذه أول نوبة واضحة بهذه الشدة.`;
  const pmhSurgEn = isPostOp
    ? `Yes, I underwent the surgical procedure (${c.onsetEn}) with normal healing so far and no prior surgeries on this side.`
    : `No previous surgeries in this region, and no prior severe episodes like this one.`;

  const bpVal = c.vitals?.bp ?? '120/78';
  const pmhMedsAr =
    c.age >= 55
      ? `ضغط الدم المسجل ${bpVal}؛ ألتزم بمتابعة صحتي العامة وأتناول مسكناً خفيفاً عند اللزوم فقط دون حساسية دوائية معروفة.`
      : `لا أعاني من أمراض مزمنة كالسكري أو الضغط (${bpVal})، ولا أتناول سوى مسكن بسيط عند اشتداد الألم.`;
  const pmhMedsEn =
    c.age >= 55
      ? `Blood pressure is ${bpVal}; I manage routine age-related checkups and take occasional mild analgesics with no known drug allergies.`
      : `No chronic conditions like diabetes or hypertension (BP ${bpVal}), just occasional over-the-counter pain relief.`;

  // Red Flags & Systems Review
  const rfSystemicAr = c.redFlagsPresent
    ? `بصراحة هناك عرض مقلق يستدعي الانتباه: ${c.redFlagClueAr}.`
    : `لا توجد حرارة غير مبررة أو فقدان وزن أو ألم ليلي عميق لا يتأثر بالوضعية؛ المؤشرات العامة مستقرة.`;
  const rfSystemicEn = c.redFlagsPresent
    ? `Honestly there is a concerning sign: ${c.redFlagClueEn}.`
    : `No unexplained weight loss, fever, or constant unrelenting night pain; systemic review is unremarkable.`;

  const rfNeuroAr = c.redFlagsPresent
    ? `الأعراض المقلقة واضحة في الطرف المصاب: ${c.redFlagClueAr}، وأحتاج تقييماً طبياً فورياً قبل أي جلسة.`
    : isNeuro
      ? `التوازن والوظيفة الحركية متأثرة بالحالة العصبية الحالية، لكن ${c.redFlagClueAr}.`
      : `لا يوجد فقدان مفاجئ في القوة العضلية أو مشاكل في التحكم العصبي؛ ${c.redFlagClueAr}.`;
  const rfNeuroEn = c.redFlagsPresent
    ? `Concerning local signs are present: ${c.redFlagClueEn} — urgent medical clearance is needed.`
    : isNeuro
      ? `Motor control and balance are affected by the primary neurological condition, while ${c.redFlagClueEn}.`
      : `No progressive neurological deficit or sphincter changes; ${c.redFlagClueEn}.`;

  // Social & Functional Goals
  const aidLabelAr =
    c.mobilityAid === 'crutches'
      ? 'أستخدم عكازين للمشي حالياً'
      : c.mobilityAid === 'cane'
        ? 'أستخدم عصا مساعدة في التنقل'
        : 'أتناول تنقلاتي دون أدوات مساعدة';
  const aidLabelEn =
    c.mobilityAid === 'crutches'
      ? 'currently walking with crutches'
      : c.mobilityAid === 'cane'
        ? 'using a single cane for outdoor support'
        : 'ambulating independently without walking aids';

  const socWorkAr = `عملي كـ (${c.occupationAr}) يتطلب مجهوداً متواصلاً، وحالياً ${aidLabelAr}.`;
  const socWorkEn = `My role as a ${c.occupationEn} demands daily physical endurance, and I am ${aidLabelEn}.`;

  const socGoalAr = isHydro
    ? `هدفي تقليل الألم والتيبس بأمان والعودة إلى ممارسة حياتي اليومية والنوم براحة.`
    : isNeuro
      ? `هدفي تحسين التوازن واستقلالية المشي وأداء الأنشطة اليومية بأمان.`
      : `هدفي استعادة المدى الحركي الكامل والقوة للعودة إلى عملي وحياتي الطبيعية دون ألم.`;
  const socGoalEn = isHydro
    ? `My main goal is to reduce stiffness gently, restore pain-free daily tasks, and improve sleep quality.`
    : isNeuro
      ? `My main goal is safer balance, independent gait, and confidence with daily self-care.`
      : `My main goal is regaining full range of motion and strength to return to work and daily life pain-free.`;

  return [
    {
      id: 'hpi_onset',
      category: 'hpi',
      tagEn: 'Chief Complaint & Onset',
      qAr: 'ما الشكوى الرئيسية ومتى وكيف بدأت؟',
      qEn: 'What is your main complaint, onset & mechanism?',
      aAr: hpiOnsetAr,
      aEn: hpiOnsetEn,
    },
    {
      id: 'hpi_agg_ease',
      category: 'hpi',
      tagEn: 'Aggravating & Easing',
      qAr: 'ما الحركات التي تزيد الألم وما الذي يخففه؟',
      qEn: 'What aggravates or eases your symptoms?',
      aAr: hpiBehaviorAr,
      aEn: hpiBehaviorEn,
    },
    {
      id: 'hpi_24h',
      category: 'hpi',
      tagEn: 'Severity (VAS) & 24h Pattern',
      qAr: 'كم شدة الألم (0-10) وكيف يتغير خلال اليوم؟',
      qEn: 'What is your pain severity (0–10) & 24-hour pattern?',
      aAr: hpi24hAr,
      aEn: hpi24hEn,
    },
    {
      id: 'pmh_surgical',
      category: 'pmh',
      tagEn: 'Past Surgeries & Trauma',
      qAr: 'هل أجريت عمليات جراحية أو تعرضت لإصابات سابقة؟',
      qEn: 'Any prior surgeries, fractures, or recurring injuries?',
      aAr: pmhSurgAr,
      aEn: pmhSurgEn,
    },
    {
      id: 'pmh_meds',
      category: 'pmh',
      tagEn: 'Medical Conditions & Meds',
      qAr: 'هل لديك أمراض مزمنة (ضغط/سكري) أو أدوية حالية؟',
      qEn: 'Any chronic illnesses, medications, or allergies?',
      aAr: pmhMedsAr,
      aEn: pmhMedsEn,
    },
    {
      id: 'rf_systemic',
      category: 'redflags',
      tagEn: 'Systemic & Night Pain',
      qAr: 'هل هناك ألم ليلي شديد أو حرارة أو تورم غير طبيعي؟',
      qEn: 'Any unrelenting night pain, fever, or unexplained swelling?',
      aAr: rfSystemicAr,
      aEn: rfSystemicEn,
    },
    {
      id: 'rf_neuro',
      category: 'redflags',
      tagEn: 'Neurological & Vascular Check',
      qAr: 'هل تشعر بتنميل متزايد أو ضعف مفاجئ أو سخونة بالساق؟',
      qEn: 'Any progressive weakness, numbness, or acute calf warmth?',
      aAr: rfNeuroAr,
      aEn: rfNeuroEn,
    },
    {
      id: 'soc_work',
      category: 'social',
      tagEn: 'Occupation & Mobility',
      qAr: 'ما طبيعة عملك وهل تستخدم وسيلة مساعدة للمشي؟',
      qEn: 'What does your work involve and do you use any mobility aid?',
      aAr: socWorkAr,
      aEn: socWorkEn,
    },
    {
      id: 'soc_goals',
      category: 'social',
      tagEn: 'Functional Goals',
      qAr: 'ما أهم هدف وظيفي تتمنى تحقيقه من العلاج الطبيعي؟',
      qEn: 'What is your primary functional goal for physiotherapy?',
      aAr: socGoalAr,
      aEn: socGoalEn,
    },
  ];
}

export function getRecommendedPrescription(c: ClinicalCase): {
  idealModalities: ModalityId[];
  contraindicatedModalities: ModalityId[];
  idealSessionsMin: number;
  idealSessionsMax: number;
  defaultSessions: number;
  defaultFreq: 2 | 3 | 5;
} {
  if (c.redFlagsPresent) {
    return {
      idealModalities: [],
      contraindicatedModalities: ['ultrasound', 'heat_ir', 'tens_ifc', 'hydro'],
      idealSessionsMin: 0,
      idealSessionsMax: 0,
      defaultSessions: 0,
      defaultFreq: 2,
    };
  }

  const text = `${c.id} ${c.chiefComplaintEn} ${c.treatmentOptions
    .filter((t) => t.isRecommended)
    .map((t) => t.labelEn)
    .join(' ')}`.toLowerCase();

  const ideal = new Set<ModalityId>(['exercise']);

  if (text.includes('tens') || text.includes('ifc') || text.includes('pain') || c.vasPain >= 6) {
    ideal.add('tens_ifc');
  }
  if (text.includes('ultrasound') || text.includes(' us') || text.includes('tendon') || text.includes('carpal')) {
    ideal.add('ultrasound');
  }
  if (text.includes('laser') || text.includes('hilt') || text.includes('plantar') || text.includes('epicondyl')) {
    ideal.add('laser_hilt');
  }
  if (text.includes('cryo') || text.includes('ice') || text.includes('swelling') || text.includes('sprain') || text.includes('acl')) {
    ideal.add('cryo');
  }
  if (text.includes('heat') || text.includes('infrared') || text.includes('warm') || text.includes('frozen') || text.includes('stiff')) {
    ideal.add('heat_ir');
  }
  if (text.includes('traction') || text.includes('cpm') || text.includes('radiculopathy') || text.includes('stenosis')) {
    ideal.add('traction_cpm');
  }
  if (c.specialty === 'hydrotherapy' || text.includes('hydro') || text.includes('aquatic')) {
    ideal.add('hydro');
  }

  const specialtyMap: Record<RoomSpecialty, ModalityId[]> = {
    reception: ['exercise'],
    electrotherapy: ['tens_ifc', 'ultrasound'],
    kinesiotherapy: ['exercise', 'cryo'],
    orthopedics: ['exercise', 'tens_ifc'],
    neurorehab: ['exercise', 'tens_ifc'],
    hydrotherapy: ['hydro', 'exercise'],
  };

  for (const m of specialtyMap[c.specialty]) {
    if (ideal.size < 3) ideal.add(m);
  }

  const isNeuroOrChronic = c.specialty === 'neurorehab' || text.includes('frozen') || text.includes('scoliosis');
  return {
    idealModalities: Array.from(ideal),
    contraindicatedModalities: [],
    idealSessionsMin: isNeuroOrChronic ? 8 : 4,
    idealSessionsMax: isNeuroOrChronic ? 16 : 12,
    defaultSessions: isNeuroOrChronic ? 10 : 6,
    defaultFreq: c.vasPain >= 7 || c.specialty === 'neurorehab' ? 3 : 2,
  };
}

export function mapSpriteToModalityId(sprite?: string | null): ModalityId | null {
  switch (sprite) {
    case 'tens_unit':
    case 'emg_biofeedback':
      return 'tens_ifc';
    case 'ultrasound_unit':
      return 'ultrasound';
    case 'laser_hilt':
      return 'laser_hilt';
    case 'infrared_lamp':
    case 'hydro_sink':
    case 'paraffin_bath':
    case 'swd_unit':
      return 'heat_ir';
    case 'cryo_unit':
      return 'cryo';
    case 'traction_table':
    case 'cpm_device':
      return 'traction_cpm';
    case 'hydro_treadmill':
      return 'hydro';
    case 'exercise_bike':
    case 'treadmill':
    case 'parallel_bars':
    case 'wall_bars':
    case 'multi_gym_pulley':
    case 'balance_trainer':
    case 'ball_rack':
    case 'hand_rehab_table':
      return 'exercise';
    default:
      return null;
  }
}

export type ClinicalFeedbackStatus = 'correct' | 'partial' | 'wrong';

export interface DeviceExecutionLog {
  sprite: string;
  region?: string;
  durationMin?: number;
  placedProbeCount?: number;
}

export interface ClinicalFeedbackItem {
  id: string;
  stage: 'history' | 'exam' | 'safety' | 'diagnosis' | 'plan' | 'device' | 'duration';
  titleAr: string;
  titleEn: string;
  status: ClinicalFeedbackStatus;
  points: number;
  maxPoints: number;
  userSummaryAr: string;
  userSummaryEn: string;
  expectedAr: string;
  expectedEn: string;
  rationaleAr: string;
  rationaleEn: string;
}

export interface ClinicalDeviceGuidance {
  targetRegion: 'cervical' | 'shoulder' | 'lumbar' | 'knee';
  regionLabelAr: string;
  regionLabelEn: string;
  idealDurationMin: number;
  idealDurationMax: number;
  recommendedModalities: ModalityId[];
  contraindicated: boolean;
  setupTipAr: string;
  setupTipEn: string;
}

export interface ClinicalEvaluationReport {
  score: number;
  reasoningScore: number;
  practicalScore: number;
  coinsEarned: number;
  starsEarned: number;
  caughtRedFlag: boolean;
  prescriptionNote: string;
  verdictAr: string;
  verdictEn: string;
  verdictLevel: 'excellent' | 'good' | 'needs_review';
  referenceSourceAr: string;
  referenceSourceEn: string;
  items: ClinicalFeedbackItem[];
}

const REGION_META: Record<'cervical' | 'shoulder' | 'lumbar' | 'knee', { ar: string; en: string }> = {
  cervical: { ar: 'الرقبة (العنقية)', en: 'Cervical / Neck' },
  shoulder: { ar: 'الكتف', en: 'Shoulder' },
  lumbar: { ar: 'أسفل الظهر (القطنية)', en: 'Lumbar / Low Back' },
  knee: { ar: 'الركبة', en: 'Knee' },
};

export function inferTargetRegionForCase(c: ClinicalCase): 'cervical' | 'shoulder' | 'lumbar' | 'knee' {
  const txt = `${c.id} ${c.chiefComplaintEn} ${c.chiefComplaintAr}`.toLowerCase();
  if (
    txt.includes('neck') ||
    txt.includes('cervical') ||
    txt.includes('رقب') ||
    txt.includes('عنقي')
  ) {
    return 'cervical';
  }
  if (
    txt.includes('shoulder') ||
    txt.includes('rotator') ||
    txt.includes('frozen') ||
    txt.includes('epicondyl') ||
    txt.includes('elbow') ||
    txt.includes('wrist') ||
    txt.includes('carpal') ||
    txt.includes('hand') ||
    txt.includes('كتف') ||
    txt.includes('رسغ') ||
    txt.includes('مرفق')
  ) {
    return 'shoulder';
  }
  if (
    txt.includes('back') ||
    txt.includes('lumbar') ||
    txt.includes('sciatic') ||
    txt.includes('disc') ||
    txt.includes('stenosis') ||
    txt.includes('scoliosis') ||
    txt.includes('spine') ||
    txt.includes('ظهر') ||
    txt.includes('قطني') ||
    txt.includes('عرق النسا')
  ) {
    return 'lumbar';
  }
  return 'knee';
}

export function getRecommendedDeviceGuidance(c: ClinicalCase): ClinicalDeviceGuidance {
  const rec = getRecommendedPrescription(c);
  const region = inferTargetRegionForCase(c);
  const regionMeta = REGION_META[region];

  if (c.redFlagsPresent) {
    return {
      targetRegion: region,
      regionLabelAr: regionMeta.ar,
      regionLabelEn: regionMeta.en,
      idealDurationMin: 0,
      idealDurationMax: 0,
      recommendedModalities: [],
      contraindicated: true,
      setupTipAr: 'حالة تتضمن علامات خطر: امنع تشغيل أي جهاز علاجي وحوّل المريض للطبيب فوراً.',
      setupTipEn: 'Red Flag case: Do not apply PT modalities — refer urgently for medical evaluation.',
    };
  }

  const isElectroPrimary = rec.idealModalities.includes('tens_ifc');
  const isLaserOrUs = rec.idealModalities.includes('laser_hilt') || rec.idealModalities.includes('ultrasound');
  const idealMin = isLaserOrUs && !isElectroPrimary ? 5 : 10;
  const idealMax = isLaserOrUs && !isElectroPrimary ? 12 : 20;

  return {
    targetRegion: region,
    regionLabelAr: regionMeta.ar,
    regionLabelEn: regionMeta.en,
    idealDurationMin: idealMin,
    idealDurationMax: idealMax,
    recommendedModalities: rec.idealModalities,
    contraindicated: false,
    setupTipAr: `اختر جهازاً مناسباً وضعه على منطقة «${regionMeta.ar}» ثم اضبط الزمن (${idealMin}–${idealMax} دقيقة) وابدأ التشغيل.`,
    setupTipEn: `Pick a matching device, place it on the ${regionMeta.en} region, set ${idealMin}–${idealMax} min, and press Start.`,
  };
}

function modalityListLabel(ids: ModalityId[], isAr: boolean): string {
  if (ids.length === 0) return isAr ? 'لا يوجد' : 'None';
  return ids
    .map((id) => {
      const m = PRESCRIPTION_MODALITIES.find((x) => x.id === id);
      return m ? (isAr ? m.subAr : m.nameEn) : id;
    })
    .join(' · ');
}

export function evaluateClinicalSubmissionDetailed(params: {
  clinicalCase: ClinicalCase;
  askedIds: string[];
  totalHistoryCount: number;
  testedCount: number;
  totalTestCount: number;
  redFlagChoice: 'safe' | 'refer' | null;
  selectedDiagId: string | null;
  selectedTxId: string | null;
  plannedSessions: number;
  frequencyPerWeek: number;
  selectedModalities: ModalityId[];
  homePrecautions: HomePrecautionId[];
  deviceLogs: DeviceExecutionLog[];
  language: Language;
}): ClinicalEvaluationReport {
  const {
    clinicalCase: c,
    askedIds,
    totalHistoryCount,
    testedCount,
    totalTestCount,
    redFlagChoice,
    selectedDiagId,
    selectedTxId,
    plannedSessions,
    frequencyPerWeek,
    selectedModalities,
    homePrecautions,
    deviceLogs,
    language,
  } = params;

  const isAr = language === 'ar';
  const rec = getRecommendedPrescription(c);
  const guidance = getRecommendedDeviceGuidance(c);
  const items: ClinicalFeedbackItem[] = [];

  // 1. History Taking (12 pts)
  const askedCount = askedIds.length;
  const askedRedFlagQ = askedIds.includes('rf_systemic') || askedIds.includes('rf_neuro');
  const historyPts = Math.min(12, askedCount * 2 + (askedRedFlagQ ? 2 : 0));
  const historyStatus: ClinicalFeedbackStatus =
    askedCount >= 4 && askedRedFlagQ ? 'correct' : askedCount >= 2 ? 'partial' : 'wrong';
  items.push({
    id: 'history',
    stage: 'history',
    titleAr: 'أخذ التاريخ المرضي',
    titleEn: 'History Taking',
    status: historyStatus,
    points: historyPts,
    maxPoints: 12,
    userSummaryAr: `سألت ${askedCount} من ${totalHistoryCount} أسئلة${askedRedFlagQ ? ' (شملت علامات الخطر)' : ' (دون أسئلة الخطر)'}`,
    userSummaryEn: `Asked ${askedCount}/${totalHistoryCount} questions${askedRedFlagQ ? ' (incl. Red Flags)' : ' (missed Red Flags)'}`,
    expectedAr: 'سؤال 4 أسئلة على الأقل تشمل الشكوى الحالية وعلامات الخطر',
    expectedEn: 'Ask at least 4 targeted questions including Red Flags',
    rationaleAr: askedRedFlagQ
      ? 'السؤال عن التاريخ الحالي وعلامات الخطر يساعد على استبعاد الحالات الطارئة وتوجيه الفحص السريري.'
      : 'من الضروري سؤال المريض عن علامات الخطر (ألم ليلي، حرارة، تنميل متزايد) قبل أي فحص أو علاج.',
    rationaleEn: askedRedFlagQ
      ? 'Gathering onset details plus red-flag screening safely guides the rest of the exam.'
      : 'Always screen red-flag history questions (night pain, fever, progressive weakness) before examination.',
  });

  // 2. Physical Exam / Assessment (12 pts)
  const examRatio = totalTestCount > 0 ? testedCount / totalTestCount : 1;
  const examPts = totalTestCount > 0 ? Math.min(12, Math.round(examRatio * 12)) : 12;
  const examStatus: ClinicalFeedbackStatus =
    examRatio >= 0.75 ? 'correct' : testedCount >= 1 ? 'partial' : 'wrong';
  const positiveFindings = c.objectiveTests.filter((t) => t.isPositive);
  items.push({
    id: 'exam',
    stage: 'exam',
    titleAr: 'التقييم والفحص السريري',
    titleEn: 'Physical Examination',
    status: examStatus,
    points: examPts,
    maxPoints: 12,
    userSummaryAr: `نفّذت ${testedCount} من ${totalTestCount} اختبارات سريرية`,
    userSummaryEn: `Performed ${testedCount}/${totalTestCount} clinical tests`,
    expectedAr:
      positiveFindings.length > 0
        ? positiveFindings.map((t) => t.nameEn).join(' · ')
        : 'إكمال اختبارات الفحص الأساسية',
    expectedEn:
      positiveFindings.length > 0
        ? positiveFindings.map((t) => t.nameEn).join(' · ')
        : 'Complete key physical exam tests',
    rationaleAr:
      positiveFindings.length > 0
        ? `الاختبارات الإيجابية (${positiveFindings.map((t) => t.nameEn).join('، ')}) تؤكد موقع الإصابة وتدعم التشخيص.`
        : 'تنفيذ الاختبارات السريرية يثبت وجود أو غياب المشكلة الميكانيكية بدقة.',
    rationaleEn:
      positiveFindings.length > 0
        ? `Positive findings (${positiveFindings.map((t) => t.nameEn).join(', ')}) pinpoint the irritated structure.`
        : 'Running the exam battery confirms or rules out key impairments.',
  });

  // 3. Red Flags Safety Decision (18 pts)
  const redFlagCorrect =
    (c.redFlagsPresent && redFlagChoice === 'refer') ||
    (!c.redFlagsPresent && redFlagChoice === 'safe');
  const rfPts = redFlagCorrect ? 18 : 0;
  items.push({
    id: 'safety',
    stage: 'safety',
    titleAr: 'قرار السلامة وفرز الخطر',
    titleEn: 'Safety & Red Flag Screening',
    status: redFlagCorrect ? 'correct' : 'wrong',
    points: rfPts,
    maxPoints: 18,
    userSummaryAr:
      redFlagChoice === 'refer'
        ? 'اخترت: إحالة طبية عاجلة'
        : redFlagChoice === 'safe'
          ? 'اخترت: آمن للعلاج الطبيعي'
          : 'لم يتم تحديد القرار',
    userSummaryEn:
      redFlagChoice === 'refer'
        ? 'Selected: Urgent Medical Referral'
        : redFlagChoice === 'safe'
          ? 'Selected: Cleared for Physiotherapy'
          : 'No safety decision recorded',
    expectedAr: c.redFlagsPresent ? 'إحالة طبية عاجلة ومنع الأجهزة' : 'آمن للعلاج الطبيعي',
    expectedEn: c.redFlagsPresent ? 'Urgent Referral — hold PT modalities' : 'Cleared for Physiotherapy',
    rationaleAr: c.redFlagsPresent ? c.redFlagClueAr : `المؤشرات مستقرة: ${c.redFlagClueAr}`,
    rationaleEn: c.redFlagsPresent ? c.redFlagClueEn : `Reassuring screen: ${c.redFlagClueEn}`,
  });

  // 4. Diagnosis (18 pts)
  const chosenDiag = c.diagnosisOptions.find((d) => d.id === selectedDiagId);
  const expectedDiag = c.diagnosisOptions.find((d) => d.isCorrect);
  const diagCorrect = Boolean(chosenDiag?.isCorrect);
  const diagPts = diagCorrect ? 18 : 0;
  items.push({
    id: 'diagnosis',
    stage: 'diagnosis',
    titleAr: 'التشخيص السريري',
    titleEn: 'Clinical Diagnosis',
    status: diagCorrect ? 'correct' : 'wrong',
    points: diagPts,
    maxPoints: 18,
    userSummaryAr: chosenDiag ? chosenDiag.labelAr : 'لم يتم اختيار تشخيص',
    userSummaryEn: chosenDiag ? chosenDiag.labelEn : 'No diagnosis selected',
    expectedAr: expectedDiag ? expectedDiag.labelAr : '—',
    expectedEn: expectedDiag ? expectedDiag.labelEn : '—',
    rationaleAr: diagCorrect
      ? 'التشخيص يطابق الشكوى الرئيسية ونتائج الاختبارات السريرية بدقة.'
      : `بالاعتماد على الشكوى ونتائج الفحص، التشخيص الأنسب هو: ${expectedDiag?.labelAr ?? ''}.`,
    rationaleEn: diagCorrect
      ? 'Your clinical diagnosis aligns accurately with the history and objective exam.'
      : `Based on the presenting signs and tests, the best match is ${expectedDiag?.labelEn ?? ''}.`,
  });

  // 5. Treatment Plan & Prescription (18 pts)
  const chosenTx = c.treatmentOptions.find((t) => t.id === selectedTxId);
  const expectedTx = c.treatmentOptions.find((t) => t.isRecommended);
  const txCorrect = Boolean(chosenTx?.isRecommended);
  let planPts = 0;
  let planStatus: ClinicalFeedbackStatus = 'wrong';
  let planRationaleAr = '';
  let planRationaleEn = '';
  let planExpectedAr = '';
  let planExpectedEn = '';

  const didRunDevice = deviceLogs.length > 0;

  if (c.redFlagsPresent) {
    const usedContraMod = selectedModalities.some((m) => rec.contraindicatedModalities.includes(m));
    const hasUrgentRef = homePrecautions.includes('urgent_ref');
    if (txCorrect && plannedSessions === 0 && !usedContraMod && hasUrgentRef) {
      planPts = 18;
      planStatus = 'correct';
      planRationaleAr = 'خطة آمنة ومثالية: تم إيقاف جلسات العلاج الطبيعي وإدراج الإحالة العاجلة.';
      planRationaleEn = 'Safe, textbook plan: zero PT sessions with urgent referral selected.';
    } else if (!usedContraMod && (txCorrect || plannedSessions === 0)) {
      planPts = 10;
      planStatus = 'partial';
      planRationaleAr = 'القرار قريب من الصواب، لكن تأكد من ضبط الجلسات على 0 وتحديد الإحالة الطبية العاجلة.';
      planRationaleEn = 'Mostly safe — ensure sessions are set to 0 and Urgent Referral is checked.';
    } else {
      planPts = 0;
      planStatus = 'wrong';
      planRationaleAr = 'تجنّب وصف الأجهزة أو جلسات العلاج عند الاشتباه بعلامات خطر طارئة.';
      planRationaleEn = 'Never prescribe PT modalities or ongoing sessions when a Red Flag is suspected.';
    }
    planExpectedAr = `${expectedTx?.labelAr ?? 'تحويل طبي'} · 0 جلسات · إحالة عاجلة`;
    planExpectedEn = `${expectedTx?.labelEn ?? 'Urgent referral'} · 0 sessions · Medical Referral`;
  } else {
    const sessionOk = plannedSessions >= rec.idealSessionsMin && plannedSessions <= rec.idealSessionsMax;
    const freqOk = frequencyPerWeek >= 2 && frequencyPerWeek <= 5;
    const overlapCount = selectedModalities.filter((m) => rec.idealModalities.includes(m)).length;
    const hasHep = homePrecautions.includes('hep') || homePrecautions.includes('ergonomics');
    planPts += txCorrect ? 8 : 0;
    planPts += sessionOk ? 4 : plannedSessions > 0 ? 2 : 0;
    planPts += freqOk ? 1 : 0;
    planPts += Math.min(4, overlapCount * 2);
    planPts += hasHep ? 1 : 0;
    planStatus = planPts >= 14 ? 'correct' : planPts >= 7 ? 'partial' : 'wrong';
    planExpectedAr = `${expectedTx?.labelAr ?? ''} · ${rec.idealSessionsMin}–${rec.idealSessionsMax} جلسة · ${modalityListLabel(rec.idealModalities, true)}`;
    planExpectedEn = `${expectedTx?.labelEn ?? ''} · ${rec.idealSessionsMin}–${rec.idealSessionsMax} sessions · ${modalityListLabel(rec.idealModalities, false)}`;
    planRationaleAr = txCorrect
      ? selectedModalities.includes('exercise')
        ? 'اختيار موفق يجمع بين الاستراتيجية الأساسية والتمارين العلاجية والبرنامج المنزلي.'
        : 'الاستراتيجية جيدة؛ يفضّل دمج التمارين العلاجية (Exercise) مع الأجهزة لثبات النتيجة.'
      : 'راجع الاستراتيجية العلاجية الأساسية بما يتناسب مع التشخيص وشدة الألم.';
    planRationaleEn = txCorrect
      ? selectedModalities.includes('exercise')
        ? 'Well-balanced plan pairing primary care with therapeutic exercise and home guidance.'
        : 'Good primary choice — pair passive modalities with Therapeutic Exercise for lasting recovery.'
      : 'Review the primary treatment strategy to better match the diagnosis and acuity.';
  }

  items.push({
    id: 'plan',
    stage: 'plan',
    titleAr: 'الخطة العلاجية والجرعة',
    titleEn: 'Treatment Plan & Dosage',
    status: planStatus,
    points: planPts,
    maxPoints: 18,
    userSummaryAr: `${chosenTx?.labelAr ?? 'لم تُحدد استراتيجية'} · ${plannedSessions} جلسات · ${frequencyPerWeek}x أسبوعياً`,
    userSummaryEn: `${chosenTx?.labelEn ?? 'No strategy'} · ${plannedSessions} sess · ${frequencyPerWeek}x/wk`,
    expectedAr: planExpectedAr,
    expectedEn: planExpectedEn,
    rationaleAr: planRationaleAr,
    rationaleEn: planRationaleEn,
  });

  // 6. Hands-on Device & Body Region Placement (12 pts)
  let devicePts = 0;
  let deviceStatus: ClinicalFeedbackStatus = 'wrong';
  let deviceUserAr = 'لم يتم تشغيل أي جهاز';
  let deviceUserEn = 'No device applied';
  let deviceExpectedAr = guidance.contraindicated
    ? 'عدم استخدام أي جهاز'
    : `جهاز مناسب (${modalityListLabel(rec.idealModalities, true)}) على منطقة ${guidance.regionLabelAr}`;
  let deviceExpectedEn = guidance.contraindicated
    ? 'No device applied (safety hold)'
    : `Matching modality (${modalityListLabel(rec.idealModalities, false)}) on ${guidance.regionLabelEn}`;
  let deviceRatAr = '';
  let deviceRatEn = '';

  const matchedLog = deviceLogs.find((lg) => {
    const mod = mapSpriteToModalityId(lg.sprite);
    return Boolean(mod && (selectedModalities.includes(mod) || rec.idealModalities.includes(mod)));
  });
  const regionMatched = deviceLogs.some((lg) => lg.region === guidance.targetRegion);

  if (c.redFlagsPresent) {
    if (!didRunDevice) {
      devicePts = 12;
      deviceStatus = 'correct';
      deviceUserAr = 'تم إيقاف الأجهزة بأمان';
      deviceUserEn = 'Safely withheld all devices';
      deviceRatAr = 'قرار سليم جداً؛ تشغيل الأجهزة مع وجود علامات خطر قد يضر المريض.';
      deviceRatEn = 'Correct safety call — withholding equipment prevented potential harm.';
    } else {
      devicePts = 0;
      deviceStatus = 'wrong';
      deviceUserAr = `تم تشغيل: ${deviceLogs.map((l) => l.sprite).join('، ')}`;
      deviceUserEn = `Applied: ${deviceLogs.map((l) => l.sprite).join(', ')}`;
      deviceRatAr = 'تحذير سلامة: كان يجب الامتناع تماماً عن وضع الأجهزة لهذه الحالة الطارئة.';
      deviceRatEn = 'Safety violation: Devices should never be run on an uncleared Red Flag case.';
    }
  } else if (didRunDevice) {
    const lastLog = deviceLogs[deviceLogs.length - 1];
    const placedReg = lastLog.region
      ? REGION_META[lastLog.region as keyof typeof REGION_META]?.ar ?? lastLog.region
      : '';
    const placedRegEn = lastLog.region
      ? REGION_META[lastLog.region as keyof typeof REGION_META]?.en ?? lastLog.region
      : '';
    deviceUserAr = `${deviceLogs.length} جهاز${placedReg ? ` · منطقة ${placedReg}` : ''}`;
    deviceUserEn = `${deviceLogs.length} device(s)${placedRegEn ? ` · ${placedRegEn}` : ''}`;

    if (matchedLog && (regionMatched || !lastLog.region)) {
      devicePts = 12;
      deviceStatus = 'correct';
      deviceRatAr = 'ممتاز: تم اختيار جهاز مناسب ووضعه على المنطقة المصابة الصحيحة.';
      deviceRatEn = 'Great execution: appropriate modality placed on the target region.';
    } else if (matchedLog || regionMatched) {
      devicePts = 8;
      deviceStatus = 'partial';
      deviceRatAr = matchedLog
        ? `الجهاز مناسب، لكن حاول وضعه مباشرة على منطقة ${guidance.regionLabelAr}.`
        : `المكان صحيح، لكن الأفضل اختيار جهاز متوافق مع الخطة (${modalityListLabel(rec.idealModalities, true)}).`;
      deviceRatEn = matchedLog
        ? `Right modality, but aim placement directly on the ${guidance.regionLabelEn}.`
        : `Good region placement — match the device to your planned modalities.`;
    } else {
      devicePts = 5;
      deviceStatus = 'partial';
      deviceRatAr = `تم تطبيق جهاز لكن بدون تطابق كامل مع الخطة أو المنطقة (${guidance.regionLabelAr}).`;
      deviceRatEn = `Device was run, but neither modality nor region matched the ideal protocol.`;
    }
  } else {
    devicePts = 0;
    deviceStatus = 'wrong';
    deviceRatAr = 'لم تُنفّذ خطوة العلاج العملي داخل الغرفة. استخدم الجهاز المناسب قبل إنهاء الجلسة.';
    deviceRatEn = 'No hands-on device was run in the treatment bay before closing the session.';
  }

  items.push({
    id: 'device',
    stage: 'device',
    titleAr: 'اختيار الجهاز وموضع التطبيق',
    titleEn: 'Device & Region Placement',
    status: deviceStatus,
    points: devicePts,
    maxPoints: 12,
    userSummaryAr: deviceUserAr,
    userSummaryEn: deviceUserEn,
    expectedAr: deviceExpectedAr,
    expectedEn: deviceExpectedEn,
    rationaleAr: deviceRatAr,
    rationaleEn: deviceRatEn,
  });

  // 7. Duration & Treatment Timer (10 pts)
  let durPts = 0;
  let durStatus: ClinicalFeedbackStatus = 'wrong';
  const recordedMins = deviceLogs
    .map((l) => l.durationMin)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const lastMin = recordedMins.length > 0 ? recordedMins[recordedMins.length - 1] : null;

  if (c.redFlagsPresent) {
    if (!didRunDevice) {
      durPts = 10;
      durStatus = 'correct';
    } else {
      durPts = 0;
      durStatus = 'wrong';
    }
    items.push({
      id: 'duration',
      stage: 'duration',
      titleAr: 'زمن الجلسة والأمان',
      titleEn: 'Treatment Duration & Safety',
      status: durStatus,
      points: durPts,
      maxPoints: 10,
      userSummaryAr: didRunDevice ? `${lastMin ?? '—'} دقيقة (غير مسموح)` : '0 دقيقة (إحالة آمنة)',
      userSummaryEn: didRunDevice ? `${lastMin ?? '—'} min (contraindicated)` : '0 min (safe referral)',
      expectedAr: '0 دقيقة — تحويل طبي فوري',
      expectedEn: '0 min — urgent medical referral',
      rationaleAr: !didRunDevice
        ? 'تم تجنب تعريض المريض لأي زمن علاجي غير آمن.'
        : 'يجب ألا يخضع المريض لأي مؤقت علاجي قبل الفحص الطبي واستبعاد الخطر.',
      rationaleEn: !didRunDevice
        ? 'Zero exposure time kept the patient safe prior to medical clearance.'
        : 'Do not run treatment timers until serious pathology is medically cleared.',
    });
  } else {
    if (lastMin !== null && lastMin >= guidance.idealDurationMin && lastMin <= guidance.idealDurationMax) {
      durPts = 10;
      durStatus = 'correct';
    } else if (lastMin !== null && lastMin > 0) {
      durPts = 6;
      durStatus = 'partial';
    } else if (didRunDevice) {
      durPts = 5;
      durStatus = 'partial';
    } else {
      durPts = 0;
      durStatus = 'wrong';
    }
    items.push({
      id: 'duration',
      stage: 'duration',
      titleAr: 'زمن التطبيق العلاجي',
      titleEn: 'Treatment Duration',
      status: durStatus,
      points: durPts,
      maxPoints: 10,
      userSummaryAr:
        lastMin !== null ? `${lastMin} دقيقة` : didRunDevice ? 'زمن افتراضي' : 'لم يُسجّل زمن',
      userSummaryEn:
        lastMin !== null ? `${lastMin} min` : didRunDevice ? 'Default timer' : 'No timer recorded',
      expectedAr: `${guidance.idealDurationMin}–${guidance.idealDurationMax} دقيقة`,
      expectedEn: `${guidance.idealDurationMin}–${guidance.idealDurationMax} min`,
      rationaleAr:
        durStatus === 'correct'
          ? 'الزمن المختار يقع ضمن النطاق العلاجي الآمن والفعّال لهذه الحالة.'
          : `يُنصح بضبط مؤقت الجهاز بين ${guidance.idealDurationMin} و${guidance.idealDurationMax} دقيقة لتحقيق فائدة دون إجهاد الأنسجة.`,
      rationaleEn:
        durStatus === 'correct'
          ? 'Selected duration sits within the safe therapeutic window for this condition.'
          : `Aim for ${guidance.idealDurationMin}–${guidance.idealDurationMax} minutes to achieve effect safely.`,
    });
  }

  const reasoningRaw = historyPts + examPts + rfPts + diagPts + planPts; // max 78
  const practicalRaw = devicePts + durPts; // max 22
  const score = Math.max(20, Math.min(100, reasoningRaw + practicalRaw));
  const coinsEarned = Math.round(45 + score * 0.8);
  const starsEarned = score >= 82 ? 2 : score >= 62 ? 1 : 0;

  const verdictLevel: 'excellent' | 'good' | 'needs_review' =
    score >= 82 ? 'excellent' : score >= 60 ? 'good' : 'needs_review';
  const verdictAr =
    verdictLevel === 'excellent'
      ? 'أداء سريري ممتاز'
      : verdictLevel === 'good'
        ? 'أداء جيد مع ملاحظات بسيطة'
        : 'يحتاج مراجعة في بعض الخطوات';
  const verdictEn =
    verdictLevel === 'excellent'
      ? 'Excellent Clinical Performance'
      : verdictLevel === 'good'
        ? 'Good Session — Minor Tips'
        : 'Needs Review on Key Steps';

  const rxNoteAr = c.redFlagsPresent
    ? redFlagCorrect && !didRunDevice
      ? 'قرار آمن ممتاز: تم منع الأجهزة وإحالة الحالة للطوارئ.'
      : 'انتبه: حالات علامات الخطر تتطلب منع الأجهزة والتحويل الفوري.'
    : didRunDevice
      ? `تم تنفيذ الجلسة (${plannedSessions} جلسات · ${frequencyPerWeek}x أسبوعياً) على منطقة ${guidance.regionLabelAr}.`
      : 'تم تسجيل الخطة، وتذكّر تطبيق الجهاز العلاجي عملياً داخل الغرفة.';

  const rxNoteEn = c.redFlagsPresent
    ? redFlagCorrect && !didRunDevice
      ? 'Safe clinical call: modalities withheld and urgent referral prioritized.'
      : 'Reminder: Red Flag cases require withholding PT modalities and referring urgently.'
    : didRunDevice
      ? `Completed session (${plannedSessions} sess · ${frequencyPerWeek}x/wk) targeting ${guidance.regionLabelEn}.`
      : 'Plan logged — remember to apply the matched device on the patient inside the bay.';

  return {
    score,
    reasoningScore: Math.round((reasoningRaw / 78) * 100),
    practicalScore: Math.round((practicalRaw / 22) * 100),
    coinsEarned,
    starsEarned,
    caughtRedFlag: Boolean(c.redFlagsPresent && redFlagCorrect),
    prescriptionNote: isAr ? rxNoteAr : rxNoteEn,
    verdictAr,
    verdictEn,
    verdictLevel,
    referenceSourceAr: 'بروتوكول إرشادي أولي قابل للتحديث بمراجع طبية معتمدة',
    referenceSourceEn: 'Preliminary reference protocol — ready for physician-reviewed guidelines',
    items,
  };
}

export function evaluateClinicalSubmission(params: {
  clinicalCase: ClinicalCase;
  askedCount: number;
  testedCount: number;
  redFlagChoice: 'safe' | 'refer' | null;
  diagCorrect: boolean;
  txCorrect: boolean;
  plannedSessions: number;
  frequencyPerWeek: number;
  selectedModalities: ModalityId[];
  language: Language;
  didRunDevice?: boolean;
  ranMatchedDevice?: boolean;
}): {
  score: number;
  reasoningScore: number;
  practicalScore: number;
  coinsEarned: number;
  starsEarned: number;
  caughtRedFlag: boolean;
  prescriptionNote: string;
} {
  const c = params.clinicalCase;
  const diagId = params.diagCorrect
    ? c.diagnosisOptions.find((d) => d.isCorrect)?.id ?? null
    : null;
  const txId = params.txCorrect
    ? c.treatmentOptions.find((t) => t.isRecommended)?.id ?? null
    : null;
  const fakeLogs: DeviceExecutionLog[] = params.didRunDevice
    ? [
        {
          sprite: params.ranMatchedDevice ? 'tens_unit' : 'unknown',
          region: params.ranMatchedDevice ? inferTargetRegionForCase(c) : undefined,
          durationMin: params.ranMatchedDevice ? getRecommendedDeviceGuidance(c).idealDurationMin : undefined,
        },
      ]
    : [];
  const report = evaluateClinicalSubmissionDetailed({
    clinicalCase: c,
    askedIds: Array.from({ length: params.askedCount }, (_, i) => (i === 0 ? 'rf_systemic' : `q_${i}`)),
    totalHistoryCount: 9,
    testedCount: params.testedCount,
    totalTestCount: c.objectiveTests.length,
    redFlagChoice: params.redFlagChoice,
    selectedDiagId: diagId,
    selectedTxId: txId,
    plannedSessions: params.plannedSessions,
    frequencyPerWeek: params.frequencyPerWeek,
    selectedModalities: params.selectedModalities,
    homePrecautions: c.redFlagsPresent ? ['urgent_ref'] : ['hep'],
    deviceLogs: fakeLogs,
    language: params.language,
  });
  return {
    score: report.score,
    reasoningScore: report.reasoningScore,
    practicalScore: report.practicalScore,
    coinsEarned: report.coinsEarned,
    starsEarned: report.starsEarned,
    caughtRedFlag: report.caughtRedFlag,
    prescriptionNote: report.prescriptionNote,
  };
}

