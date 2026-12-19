import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  Coins,
  Flame,
  Lightbulb,
  Star,
  X,
} from 'lucide-react';
import { Language, LightingMode } from '../types/clinic';

interface BonusQuizModalProps {
  open: boolean;
  language: Language;
  lightingMode?: LightingMode;
  onClose: () => void;
  onEarnReward: (coins: number, stars: number) => void;
}

interface QuizQuestion {
  categoryAr: string;
  categoryEn: string;
  qAr: string;
  qEn: string;
  takeawayAr: string;
  takeawayEn: string;
  options: Array<{ ar: string; en: string; correct: boolean }>;
}

const QUESTIONS: QuizQuestion[] = [
  {
    categoryAr: 'عظام ومفاصل',
    categoryEn: 'Orthopedics',
    qAr: 'ما هي الأولوية القصوى في الأسبوعين الأولين بعد عملية إعادة بناء الرباط الصليبي (ACL)؟',
    qEn: 'What is the #1 priority during the first 2 weeks post-ACL reconstruction?',
    takeawayAr: 'فقدان البسط الكامل يؤدي لمشية متيبسة وألم مزمن بمفصل الرضفة؛ لذلك نبدأ بتفعيل العضلة الرباعية وبسط 0° مبكراً.',
    takeawayEn: 'Losing terminal knee extension causes gait dysfunction and patellofemoral pain, so early quad sets and 0° extension come first.',
    options: [
      { ar: 'استعادة البسط الكامل للركبة (0°) وتفعيل العضلة الرباعية', en: 'Restore full 0° knee extension & quad activation', correct: true },
      { ar: 'بدء تمارين القفز والجري السريع', en: 'Begin plyometric jumping & sprinting', correct: false },
      { ar: 'تثبيت المفصل في وضع الثني 45 درجة', en: 'Immobilize knee at 45° flexion', correct: false },
    ],
  },
  {
    categoryAr: 'أعصاب طرفية',
    categoryEn: 'Peripheral Neuro',
    qAr: 'أي اختبار خاص يُستخدم لتشخيص متلازمة النفق الرسغي (Carpal Tunnel)؟',
    qEn: 'Which special test is classic for Carpal Tunnel Syndrome?',
    takeawayAr: 'اختبار فالن (ثني المعصم 60 ثانية) وعلامة تينيل بالنقر فوق العصب المتوسط يعيدان إثارة التنميل في الأصابع الثلاثة الأولى.',
    takeawayEn: 'Phalen wrist flexion (60s) and Tinel tapping over the median nerve reproduce paresthesia in digits 1–3.',
    options: [
      { ar: 'اختبار فالن (Phalen Test) وعلامة تينيل', en: 'Phalen Test & Tinel Sign', correct: true },
      { ar: 'اختبار لاكمان (Lachman Test)', en: 'Lachman Test', correct: false },
      { ar: 'اختبار ماكموري (McMurray Test)', en: 'McMurray Test', correct: false },
    ],
  },
  {
    categoryAr: 'علامات تحذيرية',
    categoryEn: 'Red Flags',
    qAr: 'أي عرض يمثل "علامة تحذيرية" (Red Flag) في آلام أسفل الظهر ويتطلب تحويلاً طبياً طارئاً؟',
    qEn: 'Which symptom is a lumbar Red Flag requiring urgent medical referral?',
    takeawayAr: 'متلازمة ذيل الفرس (Cauda Equina) حالة طوارئ جراحية لمنع الشلل الدائم أو فقدان التحكم الإرادي.',
    takeawayEn: 'Cauda Equina Syndrome is a surgical emergency — urgent referral prevents permanent neurological deficit.',
    options: [
      { ar: 'فقدان التحكم في البول/البراز وتنميل منطقة السرج (Cauda Equina)', en: 'Bowel/bladder retention & saddle anesthesia', correct: true },
      { ar: 'تيبس صباحي بسيط يتحسن بعد المشي 10 دقائق', en: 'Mild morning stiffness easing after 10 min walk', correct: false },
      { ar: 'ألم موضعي خفيف بعد الجلوس الطويل', en: 'Localized dull ache after prolonged sitting', correct: false },
    ],
  },
  {
    categoryAr: 'علاج كهربائي',
    categoryEn: 'Electrotherapy',
    qAr: 'لدى مريض لديه جهاز تنظيم ضربات القلب (Pacemaker)، ما الإجراء الآمن في قسم العلاج الكهربائي؟',
    qEn: 'For a patient with a cardiac pacemaker, what is the safe electrotherapy decision?',
    takeawayAr: 'التيارات الكهربائية العميقة والديافيرمي قد تعطل عمل المنظم القلبي، لذلك يُمنع وضع الأقطاب عبر الصدر أو استخدام الموجات القصيرة.',
    takeawayEn: 'Diathermy and transthoracic electrical currents can interfere with pacemaker sensing and are contraindicated.',
    options: [
      { ar: 'تجنب الموجات القصيرة والتيارات عبر الصدر واختيار بديل حركي آمن', en: 'Avoid diathermy/transthoracic currents and pick safe exercise', correct: true },
      { ar: 'رفع شدة جهاز TENS إلى أقصى درجة فوق الصدر', en: 'Maximize TENS intensity directly over the chest', correct: false },
      { ar: 'استخدام الأمواج القصيرة لتقوية عضلة القلب', en: 'Apply shortwave diathermy over the upper torso', correct: false },
    ],
  },
  {
    categoryAr: 'تأهيل عصبي',
    categoryEn: 'Neuro Rehab',
    qAr: 'في تأهيل مريض بعد جلطة دماغية (Stroke)، ما الهدف الأهم عند مساعدته في المشي بالطرف الأضعف؟',
    qEn: 'In post-stroke gait training, what is the key priority on the affected side?',
    takeawayAr: 'تحمل الوزن المتماثل والتدريب الوظيفي المتكرر يحفزان المرونة العصبية (Neuroplasticity) ويقللان خطر السقوط.',
    takeawayEn: 'Symmetrical weight-bearing and task-specific repetition drive neuroplasticity while lowering fall risk.',
    options: [
      { ar: 'تشجيع تحمل الوزن المتماثل مع تأمين التوازن ومنع السقوط', en: 'Encourage symmetrical weight-bearing with fall safety', correct: true },
      { ar: 'منعه تماماً من تحميل أي وزن على القدم المصابة', en: 'Prevent any weight-bearing permanently on affected leg', correct: false },
      { ar: 'الطلب منه الجري السريع لإعادة تشغيل العضلات فوراً', en: 'Instruct fast running immediately to awaken muscles', correct: false },
    ],
  },
  {
    categoryAr: 'عمود فقري',
    categoryEn: 'Spine Care',
    qAr: 'ما الفائدة الأساسية من تمارين ثني ماكينزي أو بسط الظهر حسب اتجاه التفضيل؟',
    qEn: 'What defines "centralization" during repeated lumbar spine movements?',
    takeawayAr: 'تمركز الألم (انتقاله من الساق نحو وسط الظهر) دليل إيجابي يوجّه خطة التمارين بدقة.',
    takeawayEn: 'Centralization — radiating leg pain retreating toward the midline — indicates a favorable directional preference.',
    options: [
      { ar: 'انحسار ألم الساق الممتد نحو منتصف أسفل الظهر', en: 'Radiating leg pain retreating toward the lower back midline', correct: true },
      { ar: 'انتشار التنميل من الفخذ إلى أصابع القدمين', en: 'Numbness spreading down from thigh into the toes', correct: false },
      { ar: 'توقف حركة الحوض بالكامل أثناء الجلوس', en: 'Complete locking of pelvic motion while sitting', correct: false },
    ],
  },
  {
    categoryAr: 'حالات طوارئ',
    categoryEn: 'Safety & Triage',
    qAr: 'مريض يشتكي من تورم حاد وسخونة وألم عميق في بطة الساق الواحدة بعد سفر طويل. ما تصرفك الصحيح؟',
    qEn: 'A patient presents with unilateral calf swelling, warmth, and deep pain after long travel. Next step?',
    takeawayAr: 'هذه علامات اشتباه بجلطة وريدية عميقة (DVT)؛ التدليك قد يحرك الخثرة إلى الرئة لذا يجب التحويل الطبي فوراً.',
    takeawayEn: 'These signs raise suspicion for DVT. Massage risks pulmonary embolism, so refer urgently before any manual therapy.',
    options: [
      { ar: 'إيقاف التدليك والتمارين فوراً والتحويل لاستبعاد جلطة DVT', en: 'Stop manual therapy/exercise and refer to rule out DVT', correct: true },
      { ar: 'عمل تدليك عميق وسريع لتفكيك التورم', en: 'Perform vigorous deep-tissue massage on the calf', correct: false },
      { ar: 'وضع كمادات ساخنة جداً لمدة ساعة', en: 'Apply intense hot packs for one hour', correct: false },
    ],
  },
  {
    categoryAr: 'مناخ وصحة مجتمعية',
    categoryEn: 'Community Care',
    qAr: 'عند إجراء جلسة تأهيل في جو حار جداً مثل صيف الخرطوم، ما النصيحة العملية الأهم للمريض الكبير؟',
    qEn: 'During rehabilitation in very hot weather, what is the key safety measure for an older patient?',
    takeawayAr: 'الترطيب الكافي وفترات الراحة في مكان مظلل يمنعان الدوار وهبوط الضغط والإجهاد الحراري أثناء التمرين.',
    takeawayEn: 'Regular hydration, shaded/cooled sessions, and rest intervals prevent orthostatic dizziness and heat exhaustion.',
    options: [
      { ar: 'تقسيم التمرين لفترات قصيرة مع شرب الماء وتوفير تهوية جيدة', en: 'Short exercise bouts with hydration breaks and cooling', correct: true },
      { ar: 'إجراء تمارين مجهدة تحت الشمس المباشرة لتسريع التعرق', en: 'Perform intense workouts in direct sun to sweat more', correct: false },
      { ar: 'منع شرب الماء حتى نهاية الجلسة بساعتين', en: 'Withhold water until 2 hours after the session', correct: false },
    ],
  },
  {
    categoryAr: 'علاج مائي',
    categoryEn: 'Hydrotherapy',
    qAr: 'لماذا يسهّل العلاج المائي حركة المرضى المصابين بخشونة الركبة أو ضعف شديد بالعضلات؟',
    qEn: 'Why does hydrotherapy make movement easier for osteoarthritis or severe weakness?',
    takeawayAr: 'قوة الطفو (Buoyancy) تقلل الوزن المحمّل على المفاصل وتسمح بأداء التمارين بألم أقل ومدى أوسع.',
    takeawayEn: 'Buoyancy offloads axial joint stress, enabling earlier pain-free range of motion and strength work.',
    options: [
      { ar: 'لأن قوة الطفو تخفف الوزن الضاغط على المفاصل', en: 'Buoyancy reduces compressive load on the joints', correct: true },
      { ar: 'لأن الماء البارد يثبت المفصل ويمنع ثنيه', en: 'Cold water locks joints to prevent flexion', correct: false },
      { ar: 'لأن الجاذبية تتضاعف بالكامل داخل المسبح', en: 'Gravity doubles inside the therapy pool', correct: false },
    ],
  },
  {
    categoryAr: 'مفصل الكتف',
    categoryEn: 'Shoulder Rehab',
    qAr: 'أي حركة غالباً ما تكون أكثر تقييداً في "الكتف المتجمد" (Adhesive Capsulitis)؟',
    qEn: 'Which movement is classically most restricted first in Adhesive Capsulitis?',
    takeawayAr: 'النمط المحفظي للكتف يبدأ غالباً بتحدد الدوران الخارجي (External Rotation) ثم الإبعاد ثم الدوران الداخلي.',
    takeawayEn: 'The classic capsular pattern of the shoulder limits external rotation most, followed by abduction and internal rotation.',
    options: [
      { ar: 'الدوران الخارجي للكتف (External Rotation)', en: 'Shoulder External Rotation', correct: true },
      { ar: 'ثني الرسغ للأسفل', en: 'Wrist palmar flexion', correct: false },
      { ar: 'بسط أصابع اليد', en: 'Finger extension', correct: false },
    ],
  },
];

export const BonusQuizModal: React.FC<BonusQuizModalProps> = ({
  open,
  language,
  onClose,
  onEarnReward,
}) => {
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * QUESTIONS.length));
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [lastGain, setLastGain] = useState<{ coins: number; stars: number } | null>(null);

  const q = QUESTIONS[idx % QUESTIONS.length];
  const answeredCorrectly = useMemo(() => {
    if (selectedIdx === null) return null;
    return q.options[selectedIdx]?.correct ?? false;
  }, [selectedIdx, q]);

  if (!open) return null;
  const isAr = language === 'ar';
  const hasAnswered = selectedIdx !== null;
  const upcomingCoins = 45 + Math.min(5, streak) * 10;

  const handlePick = (optIdx: number) => {
    if (hasAnswered) return;
    setSelectedIdx(optIdx);
    const isCorrect = q.options[optIdx]?.correct;
    if (isCorrect) {
      const nextStreak = streak + 1;
      const earnedCoins = 45 + Math.min(5, streak) * 10;
      const earnedStars = nextStreak % 3 === 0 ? 2 : 1;
      setStreak(nextStreak);
      setLastGain({ coins: earnedCoins, stars: earnedStars });
      onEarnReward(earnedCoins, earnedStars);
    } else {
      setStreak(0);
      setLastGain(null);
    }
  };

  const nextQuestion = () => {
    setSelectedIdx(null);
    setLastGain(null);
    setIdx((prev) => prev + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#040f24]/75"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md md:max-w-xl rounded-3xl shadow-[0_24px_60px_rgba(2,10,28,0.65)] border-2 border-[#f5c04f]/70 overflow-hidden bg-[#0d274d] text-white"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#b45309] via-[#d97706] to-[#f59e0b] text-slate-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-white/30 flex items-center justify-center shrink-0">
              <Brain className="w-5 h-5 text-slate-950" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-black leading-tight truncate">
                {isAr ? 'تحدي العلاج الطبيعي السريع' : 'PT Clinical Challenge'}
              </h2>
              <div className="text-[11px] font-bold text-slate-900/80 flex items-center gap-1.5 tabular-nums">
                <span>{isAr ? q.categoryAr : q.categoryEn}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isAr ? `سؤال ${(idx % QUESTIONS.length) + 1} من ${QUESTIONS.length}` : `Q ${(idx % QUESTIONS.length) + 1} / ${QUESTIONS.length}`}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-10 h-10 rounded-xl bg-black/15 hover:bg-black/25 flex items-center justify-center cursor-pointer shrink-0 active:scale-95"
          >
            <X className="w-5 h-5 text-slate-950" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Reward & Streak Row */}
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
            <div className="flex items-center gap-1.5 text-amber-200 tabular-nums">
              <Flame className={`w-4 h-4 ${streak > 0 ? 'text-orange-400' : 'text-slate-400'}`} />
              <span>
                {streak > 0
                  ? isAr
                    ? `سلسلة صحيحة: ${streak}`
                    : `Streak: ${streak}`
                  : isAr
                    ? 'ابدأ سلسلة إجابات صحيحة لزيادة المكافأة'
                    : 'Build a streak for bonus coins'}
              </span>
            </div>
            <div className="flex items-center gap-2.5 tabular-nums shrink-0">
              <span className="flex items-center gap-1 text-amber-300">
                <Coins className="w-4 h-4" />+{upcomingCoins}
              </span>
              <span className="flex items-center gap-1 text-sky-300">
                <Star className="w-4 h-4 fill-sky-300 text-sky-300" />+{(streak + 1) % 3 === 0 ? 2 : 1}
              </span>
            </div>
          </div>

          {/* Question Box */}
          <p className="text-sm sm:text-[15px] font-black leading-relaxed p-4 rounded-2xl bg-[#081b38] border border-sky-300/25 text-white">
            {isAr ? q.qAr : q.qEn}
          </p>

          {/* Answer Options */}
          <div className="space-y-2.5">
            {q.options.map((opt, i) => {
              const isPicked = selectedIdx === i;
              let btnStyle =
                'border-white/15 bg-[#103263]/85 hover:bg-[#174280] hover:border-sky-300/60 text-white cursor-pointer';
              if (hasAnswered) {
                if (opt.correct) {
                  btnStyle = 'border-emerald-400 bg-emerald-950/75 text-emerald-100';
                } else if (isPicked && !opt.correct) {
                  btnStyle = 'border-rose-400 bg-rose-950/75 text-rose-100';
                } else {
                  btnStyle = 'border-white/10 bg-[#081b38]/60 text-slate-400';
                }
              }

              return (
                <button
                  key={i}
                  type="button"
                  disabled={hasAnswered}
                  onClick={() => handlePick(i)}
                  className={`w-full min-h-[48px] text-start px-4 py-3 rounded-2xl border-2 text-xs sm:text-sm font-bold transition-all flex items-center justify-between gap-2.5 ${btnStyle}`}
                >
                  <span className="leading-snug">{isAr ? opt.ar : opt.en}</span>
                  {hasAnswered && opt.correct && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  )}
                  {hasAnswered && isPicked && !opt.correct && (
                    <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Constructive Clinical Takeaway Feedback */}
          {hasAnswered && (
            <div className="space-y-3 pt-1">
              <div
                className={`rounded-2xl p-3.5 border text-xs sm:text-[13px] leading-relaxed ${
                  answeredCorrectly
                    ? 'bg-emerald-950/55 border-emerald-400/45 text-emerald-100'
                    : 'bg-amber-950/55 border-amber-400/45 text-amber-100'
                }`}
              >
                <div className="font-black flex items-center gap-1.5 mb-1">
                  <Lightbulb className="w-4 h-4 shrink-0 text-amber-300" />
                  <span>
                    {answeredCorrectly
                      ? isAr
                        ? `أحسنت! ربحت +${lastGain?.coins ?? 45} عملة و +${lastGain?.stars ?? 1} نجمة`
                        : `Great call! Earned +${lastGain?.coins ?? 45} coins & +${lastGain?.stars ?? 1} star`
                      : isAr
                        ? 'فرصة للتعلّم — التوضيح السريري:'
                        : 'Clinical Learning Takeaway:'}
                  </span>
                </div>
                <p className="text-white/90">{isAr ? q.takeawayAr : q.takeawayEn}</p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={nextQuestion}
                  className="min-h-[44px] px-6 py-2.5 rounded-2xl game-btn-gold text-slate-950 border-2 border-amber-200 text-sm font-black cursor-pointer active:scale-95 hover:brightness-105"
                >
                  {isAr ? 'التحدي التالي' : 'Next Challenge'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
