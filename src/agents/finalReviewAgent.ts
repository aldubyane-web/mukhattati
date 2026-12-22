import {
  AgentFacadeProposal,
  AgentPlanVariant,
  CONCEPT_DISCLAIMER_AR,
  DesignBrief,
  FinalReviewReport,
  getBudgetTierArabic,
  MultiTierBOQReport,
  PreliminarySBCReport,
  ReviewWarning,
  TextAgentProvider,
} from '../types/agents';
import { callTextAgentStructured } from './textProviderRouter';
import { auditPlanAndFacadeConsistency } from './geometryPrecision';

const SYSTEM_PROMPT = `أنت «وكيل المراجعة النهائية واتساق المخرجات» (Final Consistency Review Agent).
مهمتك: مقارنة المخطط المختار والواجهة المختارة وجدول الكميات (وملاحظات SBC الأولية) للكشف عن أي تناقضات أو فجوات أو مخاطر قبل التصدير.
أمثلة على التناقضات:
- تعارض بين فئة الميزانية في الموجز (مثلاً اقتصادي) وكلفة الواجهة المختارة (مثلاً فاخر +24%).
- تباين بين المساحة المبنية في المخطط وتلك المحسوبة في جدول الكميات.
- عدم اختيار واجهة معمارية أو وجود ملاحظات امتثال أولية عالية الأولوية.
- تعارض بين ارتفاع المبنى أو نسبة التغطية ومحتوى الموجز.
- عدم تطابق عدد فتحات الواجهة أو مواضعها بالمتر مقابل فتحات الدور الأرضي في المخطط.
- عدم تطابق مجموع مساحات الغرف والأدوار مع إجمالي المساحة المبنية أو تجاوز نسبة البناء المسموحة.
لا تدّعِ اعتماداً رسمياً، وأعد قائمة تحذيرات واضحة ومرتبة حسب الشدة.`;

const REVIEW_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    consistencyScore: { type: 'number' },
    readyForConceptExport: { type: 'boolean' },
    executiveSummary: { type: 'string' },
    checksPerformed: { type: 'array', items: { type: 'string' } },
    warnings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          scope: {
            type: 'string',
            enum: [
              'plan_facade',
              'plan_boq',
              'facade_boq',
              'brief_alignment',
              'sbc_note',
              'plan_openings',
              'plan_coverage',
            ],
          },
          title: { type: 'string' },
          detail: { type: 'string' },
          recommendation: { type: 'string' },
        },
        required: ['id', 'severity', 'scope', 'title', 'detail', 'recommendation'],
      },
    },
  },
  required: [
    'consistencyScore',
    'readyForConceptExport',
    'executiveSummary',
    'checksPerformed',
    'warnings',
  ],
};

export function buildLocalFinalReview(
  brief: DesignBrief,
  plan: AgentPlanVariant,
  facade: AgentFacadeProposal | null,
  boq: MultiTierBOQReport | null,
  sbc: PreliminarySBCReport | null
): FinalReviewReport {
  const precisionAudit = auditPlanAndFacadeConsistency(brief, plan, facade);
  const warnings: ReviewWarning[] = [...precisionAudit.warnings];
  const checks: string[] = [
    ...precisionAudit.checks,
    'مطابقة مسطح البناء الإجمالي بين المخطط المختار وجدول الكميات (BOQ).',
    'مقارنة فئة الميزانية المستهدفة في الموجز مع فئة تشطيب الواجهة المختارة.',
    'التحقق من شمول معامل كلفة الواجهة داخل تسعير جدول الكميات.',
    'فحص وجود ملاحظات أو مخالفات محتملة في تقرير SBC الأولي.',
    'التحقق من تطابق عدد الأدوار ونسبة التغطية مع الموجز المؤكَّد.',
  ];

  if (!facade) {
    warnings.push({
      id: 'w_no_facade',
      severity: 'medium',
      scope: 'plan_facade',
      title: 'لم يتم اختيار واجهة معمارية معتمدة للجلسة',
      detail: 'جدول الكميات الحالي والتصدير يستخدمان معامل واجهة أساسي دون ربطه بطراز واجهة محدد.',
      recommendation: 'اختر إحدى الواجهات (Modern Luxury أو Contemporary Salman أو Neo-Classic) وأعد تحديث الكميات.',
    });
  } else {
    // Check budget tier vs facade finishing tier mismatch
    const rank = { economical: 1, medium: 2, luxury: 3 };
    if (rank[facade.finishingTier] > rank[brief.budgetTier]) {
      warnings.push({
        id: 'w_budget_facade_mismatch',
        severity: 'medium',
        scope: 'facade_boq',
        title: `الواجهة المختارة (${facade.finishingTierLabel}) أعلى من فئة الميزانية (${getBudgetTierArabic(brief.budgetTier)})`,
        detail: `معامل كلفة الواجهة (${facade.styleId === 'neoclassic_luxury' ? '+24%' : facade.styleId === 'modern_luxury' ? '+12%' : '+8%'}) قد يرفع إجمالي التشطيبات عن المستهدف.`,
        recommendation: 'إما رفع الميزانية المستهدفة في جدول الكميات، أو تقليل نسب التكسية الحجرية/الزجاجية أو اختيار الطراز السلماني.',
      });
    }
  }

  if (boq) {
    const areaDiff = Math.abs(boq.builtUpAreaM2 - plan.builtUpAreaTotal);
    if (areaDiff > 5) {
      warnings.push({
        id: 'w_area_drift',
        severity: 'high',
        scope: 'plan_boq',
        title: 'اختلاف بين مسطح البناء في المخطط وجدول الكميات',
        detail: `مساحة المخطط (${plan.builtUpAreaTotal} م²) لا تطابق مساحة جدول الكميات (${boq.builtUpAreaM2} م²) بفارق ${areaDiff} م².`,
        recommendation: 'أعد توليد خطوة «وكيل الكميات» لتحديث التسعير بناءً على المخطط المختار.',
      });
    }
    if (facade && Math.abs((boq.facadeMultiplierApplied || 1) - facade.costMultiplier) > 0.02) {
      warnings.push({
        id: 'w_facade_boq_stale',
        severity: 'medium',
        scope: 'facade_boq',
        title: 'جدول الكميات لم يُحدَّث بعد تغيير الواجهة',
        detail: `تم تسعير الجدول بمعامل ×${boq.facadeMultiplierApplied} بينما الواجهة المختارة معاملها ×${facade.costMultiplier}.`,
        recommendation: 'اضغط «إعادة توليد» في بطاقة وكيل الكميات لمزامنة بند الواجهات.',
      });
    }
  } else {
    warnings.push({
      id: 'w_missing_boq',
      severity: 'high',
      scope: 'plan_boq',
      title: 'جدول الكميات (BOQ) غير متوفر بعد',
      detail: 'لا يمكن إتمام المراجعة المالية دون تشغيل وكيل الكميات.',
      recommendation: 'شغّل وكيل الكميات لتوليد التسعير للثلاث فئات قبل التصدير.',
    });
  }

  if (sbc) {
    const issues = sbc.findings.filter((f) => f.status === 'potential_issue');
    if (issues.length > 0) {
      warnings.push({
        id: 'w_sbc_issues',
        severity: 'high',
        scope: 'sbc_note',
        title: `توجد ${issues.length} ملاحظة امتثال أولية تحتاج معالجة`,
        detail: issues.map((i) => `${i.category}: ${i.actualValue}`).join(' — '),
        recommendation: 'راجع الملاحظات المرقّمة في تقرير SBC الأولي وعدّل المخطط أو استشر مهندساً مرخّصاً قبل التصدير النهائي.',
      });
    }
  }

  if (plan.floors.length !== brief.targetFloors) {
    warnings.push({
      id: 'w_floors_mismatch',
      severity: 'medium',
      scope: 'brief_alignment',
      title: 'اختلاف في عدد الأدوار عن الموجز المؤكَّد',
      detail: `الموجز يحدد ${brief.targetFloors} أدوار بينما المخطط المختار يحتوي ${plan.floors.length} أدوار.`,
      recommendation: 'تأكد من موافقتك على عدد الأدوار أو أعد توليد المخطط.',
    });
  }

  if (warnings.length === 0) {
    warnings.push({
      id: 'w_info_concept',
      severity: 'low',
      scope: 'brief_alignment',
      title: 'اتساق مفاهيمي جيد مع تذكير المراجعة الهندسية',
      detail: 'لم تُكتشف تناقضات رقمية بين المخطط والواجهة وجدول الكميات الأولي.',
      recommendation: 'تبقى الوثائق مسودة مفاهيم أولية وتتطلب مراجعة واعتماد مكتب هندسي مرخّص قبل التنفيذ أو التقديم الرسمي.',
    });
  }

  const highCount = warnings.filter((w) => w.severity === 'high').length;
  const medCount = warnings.filter((w) => w.severity === 'medium').length;
  const score = Math.max(45, Math.min(98, 96 - highCount * 18 - medCount * 7));

  return {
    agentName: 'وكيل المراجعة النهائية والاتساق',
    consistencyScore: score,
    readyForConceptExport: highCount === 0,
    executiveSummary:
      highCount > 0
        ? `رُصدت ${highCount} تحذيرات عالية الأولوية قبل التصدير. يُنصح بمعالجتها وإعادة توليد الخطوة المتأثرة فقط.`
        : `المخرجات متسقة بشكل عام لتصدير مسودة المفاهيم الأولية (درجة الاتساق ${score}%) مع ${medCount} تنبيهات استرشادية.`,
    checksPerformed: checks,
    warnings,
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: 'local_engine',
    generatedAt: new Date().toISOString(),
  };
}

export async function runFinalReviewAgent(
  brief: DesignBrief,
  plan: AgentPlanVariant,
  facade: AgentFacadeProposal | null,
  boq: MultiTierBOQReport | null,
  sbc: PreliminarySBCReport | null,
  provider: TextAgentProvider = 'gemini'
): Promise<FinalReviewReport> {
  const baseline = buildLocalFinalReview(brief, plan, facade, boq, sbc);

  const userPrompt = `نفّذ مراجعة اتساق نهائية قبل التصدير بين المخرجات الأربعة التالية:

1. الموجز:
- فئة الميزانية: ${brief.budgetTierArabic}
- عدد الأدوار: ${brief.targetFloors}
- التغطية القصوى: ${brief.maxCoveragePct}%

2. المخطط المختار:
- العنوان: ${plan.title}
- مسطح البناء: ${plan.builtUpAreaTotal} م²
- عدد الأدوار: ${plan.floors.length}
- التغطية: ${plan.coveragePct}%

3. الواجهة المختارة:
${facade ? JSON.stringify({ name: facade.name, finishingTier: facade.finishingTier, costMultiplier: facade.costMultiplier }) : 'لم تُختر واجهة'}

4. جدول الكميات:
${boq ? JSON.stringify({ builtUpAreaM2: boq.builtUpAreaM2, facadeMultiplierApplied: boq.facadeMultiplierApplied, facadeStyleName: boq.facadeStyleName, totals: { eco: boq.tiers.economical.totalWithVAT, med: boq.tiers.medium.totalWithVAT, lux: boq.tiers.luxury.totalWithVAT } }) : 'غير متوفر'}

5. تحذيرات SBC الأولية:
${sbc ? JSON.stringify(sbc.findings.map((f) => ({ num: f.number, category: f.category, status: f.status }))) : 'غير متوفر'}

6. نتائج الفحص الهندسي الآلي (فتحات الواجهة مقابل المخطط، ومجموع المساحات مقابل نسبة البناء المسموحة):
${JSON.stringify(baseline.warnings.filter((w) => w.scope === 'plan_openings' || w.scope === 'plan_coverage' || w.scope === 'plan_facade'))}

أعد قائمة التحذيرات والتناقضات وتوصيات المعالجة قبل التصدير.`;

  const ai = await callTextAgentStructured<{
    consistencyScore: number;
    readyForConceptExport: boolean;
    executiveSummary: string;
    checksPerformed: string[];
    warnings: ReviewWarning[];
  }>(provider, {
    systemInstruction: SYSTEM_PROMPT,
    userPrompt,
    schema: REVIEW_SCHEMA,
    thinkingLevel: 'low',
    timeoutMs: 30000,
  });

  // Always preserve deterministic precision/openings/coverage warnings alongside AI warnings
  const deterministicCritical = baseline.warnings.filter(
    (w) => w.scope === 'plan_openings' || w.scope === 'plan_coverage' || w.scope === 'plan_facade'
  );
  const aiWarnings = Array.isArray(ai.warnings) ? ai.warnings : [];
  const existingIds = new Set(aiWarnings.map((w) => w.id));
  const mergedWarnings =
    aiWarnings.length > 0
      ? [...deterministicCritical.filter((w) => !existingIds.has(w.id)), ...aiWarnings]
      : baseline.warnings;

  return {
    agentName: 'وكيل المراجعة النهائية والاتساق',
    consistencyScore: Math.max(30, Math.min(99, Math.round(Number(ai.consistencyScore) || baseline.consistencyScore))),
    readyForConceptExport:
      mergedWarnings.some((w) => w.severity === 'high')
        ? false
        : Boolean(ai.readyForConceptExport ?? baseline.readyForConceptExport),
    executiveSummary: String(ai.executiveSummary || baseline.executiveSummary),
    checksPerformed:
      Array.isArray(ai.checksPerformed) && ai.checksPerformed.length > 0
        ? Array.from(new Set([...baseline.checksPerformed.slice(0, 4), ...ai.checksPerformed]))
        : baseline.checksPerformed,
    warnings: mergedWarnings,
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: provider,
    generatedAt: new Date().toISOString(),
  };
}
