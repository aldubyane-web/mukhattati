import {
  AgentPlanVariant,
  ComplianceCheckStatus,
  CONCEPT_DISCLAIMER_AR,
  DesignBrief,
  PreliminarySBCFinding,
  PreliminarySBCReport,
  TextAgentProvider,
} from '../types/agents';
import { callTextAgentStructured } from './textProviderRouter';

const SYSTEM_PROMPT = `أنت «وكيل فحص الامتثال الأولي لكود البناء السعودي (SBC)».
مهمتك: فحص المخطط المختار مقابل قيود موجز التصميم المأخوذ من الرخصة والقرار المساحي (الارتدادات، الارتفاعات، نسبة التغطية، معامل البناء FAR، المواقف، ونسبة الملحق العلوي)، وإصدار تقرير ملاحظات امتثال أولية مرقّم.
⚠️ قاعدة صارمة جداً:
- يُمنع منعاً باتاً ادّعاء الاعتماد الرسمي أو استخدام عبارات مثل "معتمد"، "رخصة جاهزة"، "مطابق 100% رسمياً"، أو "CERTIFIED".
- هذا فحص أولي استرشادي لمسودة مفاهيم فقط — يجب مراجعة واعتماد مهندس مرخّص عبر الجهات المختصة.`;

const SBC_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    overallStatus: {
      type: 'string',
      enum: ['preliminary_pass', 'needs_engineer_review', 'issues_detected'],
    },
    overallSummary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'integer' },
          codeRef: { type: 'string' },
          category: { type: 'string' },
          requirement: { type: 'string' },
          actualValue: { type: 'string' },
          status: {
            type: 'string',
            enum: ['pass_preliminary', 'review_needed', 'potential_issue'],
          },
          note: { type: 'string' },
        },
        required: ['number', 'codeRef', 'category', 'requirement', 'actualValue', 'status', 'note'],
      },
    },
    mandatoryEngineerChecks: { type: 'array', items: { type: 'string' } },
  },
  required: ['overallStatus', 'overallSummary', 'findings', 'mandatoryEngineerChecks'],
};

export function buildLocalPreliminarySBCReport(
  plan: AgentPlanVariant,
  brief: DesignBrief
): PreliminarySBCReport {
  const coverageOk = plan.coveragePct <= brief.maxCoveragePct + 0.1;
  const footprintOk = plan.groundFootprintM2 <= brief.maxGroundFootprintM2 + 1;
  const farActual = Number((plan.builtUpAreaTotal / Math.max(1, brief.plotAreaM2)).toFixed(2));
  const farOk = farActual <= brief.maxFAR + 0.02;
  const heightOk = plan.maxHeightEstimateM <= brief.maxHeightM + 0.1;
  const parkingOk = plan.providedParkingSpaces >= brief.parkingRequired;

  const firstFloor = plan.floors.find((f) => f.floorId === 'first');
  const roofFloor = plan.floors.find((f) => f.floorId === 'roof');
  const roofRatio =
    roofFloor && firstFloor && firstFloor.builtUpArea > 0
      ? Math.round((roofFloor.builtUpArea / firstFloor.builtUpArea) * 100)
      : 0;
  const roofOk = !roofFloor || roofRatio <= 50;

  const findings: PreliminarySBCFinding[] = [
    {
      number: 1,
      codeRef: 'SBC 1101 / اشتراطات البلدية',
      category: 'الارتدادات النظامية',
      requirement: `شمال ${brief.setbacksM.north}م · جنوب ${brief.setbacksM.south}م · شرق ${brief.setbacksM.east}م · غرب ${brief.setbacksM.west}م`,
      actualValue: `بصمة الدور الأرضي ${plan.groundFootprintM2} م² (ضمن حد ${brief.maxGroundFootprintM2} م²)`,
      status: footprintOk ? 'pass_preliminary' : 'potential_issue',
      note: footprintOk
        ? 'ضمن الحدود الأولية للارتدادات، ويلزم إسقاط الأبعاد الفعلية على القرار المساحي بواسطة مسّاح/مهندس مرخّص.'
        : 'البصمة المقترحة تتجاوز الحد المحسوب من الارتدادات ويجب تقليصها قبل التطوير التفصيلي.',
    },
    {
      number: 2,
      codeRef: 'SBC 1101 / لائحة البناء',
      category: 'نسبة التغطية القصوى',
      requirement: `≤ ${brief.maxCoveragePct}%`,
      actualValue: `${plan.coveragePct}%`,
      status: coverageOk ? 'pass_preliminary' : 'potential_issue',
      note: coverageOk
        ? 'نسبة التغطية ضمن السقف المسموح في الموجز (تحقق أولي).'
        : 'نسبة التغطية تتجاوز السقف المسموح في الموجز.',
    },
    {
      number: 3,
      codeRef: 'SBC 201 / التنظيم العمراني',
      category: 'معامل مسطح البناء (FAR)',
      requirement: `≤ ${brief.maxFAR}`,
      actualValue: `${farActual} (${plan.builtUpAreaTotal} م²)`,
      status: farOk ? 'pass_preliminary' : 'review_needed',
      note: farOk
        ? 'إجمالي مسطحات البناء ضمن معامل البناء المسجل في الموجز.'
        : 'يقترب أو يتجاوز معامل البناء — يجب مراجعة اشتراطات الأمانة.',
    },
    {
      number: 4,
      codeRef: 'SBC 1101 / ارتفاع المبنى',
      category: 'الارتفاع وعدد الأدوار',
      requirement: `≤ ${brief.maxHeightM} م (${brief.maxFloors} دور حد أقصى)`,
      actualValue: `~${plan.maxHeightEstimateM} م (${plan.floors.length} أدوار)`,
      status: heightOk ? 'pass_preliminary' : 'potential_issue',
      note: heightOk
        ? 'الارتفاع التقديري ضمن السقف المسموح؛ يلزم تأكيد مناسيب الشارع والدراوي التفصيلية.'
        : 'الارتفاع التقديري يتجاوز الحد الأعلى ويجب إعادة ضبط ارتفاعات الأدوار.',
    },
    {
      number: 5,
      codeRef: 'SBC 1101 / الملحق العلوي',
      category: 'نسبة الملحق العلوي',
      requirement: '≤ 50% من مساحة الدور أسفله',
      actualValue: roofFloor ? `${roofRatio}% (${roofFloor.builtUpArea} م²)` : 'لا يوجد ملحق علوي',
      status: roofOk ? 'pass_preliminary' : 'potential_issue',
      note: roofOk
        ? roofFloor
          ? 'نسبة الملحق العلوي ضمن الحد الاسترشادي (50%).'
          : 'المخطط لا يتضمن ملحقاً علوياً.'
        : 'مساحة الملحق العلوي تتجاوز 50% ويلزم تقليصها.',
    },
    {
      number: 6,
      codeRef: 'اشتراطات المواقف البلدية',
      category: 'مواقف السيارات',
      requirement: `${brief.parkingRequired} موقف كحد أدنى`,
      actualValue: `${plan.providedParkingSpaces} موقف مخطط`,
      status: parkingOk ? 'review_needed' : 'potential_issue',
      note: parkingOk
        ? 'العدد مبدئياً كافٍ، لكن يلزم التحقق من أبعاد المواقف ومناطق المناورة وميول المنحدرات في الرسومات التنفيذية.'
        : 'عدد المواقف المقترح أقل من المطلوب في الموجز.',
    },
    {
      number: 7,
      codeRef: 'SBC 602 / SBC 801',
      category: 'العزل الحراري والسلامة من الحريق',
      requirement: 'تحقيق U-Value وSHGC ومخارج طوارئ وكواشف دخان',
      actualValue: 'قيد التصميم التفصيلي',
      status: 'review_needed',
      note: 'لا يمكن التحقق النهائي من كفاءة الطاقة أو مخارج الحريق من المخطط المفاهيمي الأولي وحده.',
    },
  ];

  const hasIssue = findings.some((f) => f.status === 'potential_issue');
  const overallStatus = hasIssue ? 'issues_detected' : 'needs_engineer_review';

  const statusOf = (ok: boolean): ComplianceCheckStatus => (ok ? 'pass_preliminary' : 'potential_issue');

  return {
    agentName: 'وكيل امتثال SBC (فحص أولي)',
    overallStatus,
    overallSummary: hasIssue
      ? 'رُصدت ملاحظات أولية تحتاج تعديلاً قبل المضي نحو التصميم التفصيلي. هذا التقرير استرشادي ولا يمثّل اعتماداً رسمياً.'
      : 'المؤشرات العددية الأساسية متسقة مبدئياً مع قيود الموجز، لكن تبقى بنود فنية وتفصيلية تتطلب مراجعة واعتماد مهندس مرخّص.',
    checkedConstraints: {
      setbacksStatus: statusOf(footprintOk),
      heightsStatus: statusOf(heightOk),
      coverageStatus: statusOf(coverageOk),
      parkingStatus: parkingOk ? 'review_needed' : 'potential_issue',
    },
    findings,
    mandatoryEngineerChecks: [
      'التحقق المساحي وإسقاط الحدود والانكسارات الفعلية والارتدادات من القرار المساحي المعتمد.',
      'التصميم الإنشائي وفحص التربة والأحمال وفق SBC 301 وSBC 303 وSBC 304.',
      'تدقيق نسب العزل الحراري والزجاج والتكييف وفق SBC 602 / SBC 601.',
      'اعتماد اشتراطات السلامة والحماية من الحريق ومناطق الإخلاء وفق SBC 801.',
    ],
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: 'local_engine',
    generatedAt: new Date().toISOString(),
  };
}

export async function runSBCComplianceAgent(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  provider: TextAgentProvider = 'gemini'
): Promise<PreliminarySBCReport> {
  const baseline = buildLocalPreliminarySBCReport(plan, brief);

  const userPrompt = `افحص المخطط المختار مقابل قيود الموجز التالية وأصدر تقرير ملاحظات امتثال أولية مرقّم دون أي ادعاء بالاعتماد الرسمي:

موجز القيود:
${JSON.stringify(
  {
    zoningArabic: brief.zoningArabic,
    plotAreaM2: brief.plotAreaM2,
    dimensions: brief.dimensions,
    setbacksM: brief.setbacksM,
    maxCoveragePct: brief.maxCoveragePct,
    maxFAR: brief.maxFAR,
    maxFloors: brief.maxFloors,
    maxHeightM: brief.maxHeightM,
    parkingRequired: brief.parkingRequired,
  },
  null,
  2
)}

بيانات المخطط المختار:
${JSON.stringify(
  {
    title: plan.title,
    builtUpAreaTotal: plan.builtUpAreaTotal,
    groundFootprintM2: plan.groundFootprintM2,
    coveragePct: plan.coveragePct,
    maxHeightEstimateM: plan.maxHeightEstimateM,
    providedParkingSpaces: plan.providedParkingSpaces,
    floors: plan.floors.map((f) => ({
      floorId: f.floorId,
      builtUpArea: f.builtUpArea,
      roomsCount: f.rooms.length,
    })),
  },
  null,
  2
)}

الفحوصات الأولية المرجعية:
${JSON.stringify(baseline.findings, null, 2)}`;

  const ai = await callTextAgentStructured<{
    overallStatus: 'preliminary_pass' | 'needs_engineer_review' | 'issues_detected';
    overallSummary: string;
    findings: PreliminarySBCFinding[];
    mandatoryEngineerChecks: string[];
  }>(provider, {
    systemInstruction: SYSTEM_PROMPT,
    userPrompt,
    schema: SBC_SCHEMA,
    thinkingLevel: 'low',
    timeoutMs: 35000,
  });

  // Never allow "preliminary_pass" if deterministic math detected a hard constraint breach
  const hasHardIssue = baseline.findings.some((f) => f.status === 'potential_issue');
  const safeOverall = hasHardIssue ? 'issues_detected' : ai.overallStatus || baseline.overallStatus;

  return {
    agentName: 'وكيل امتثال SBC (فحص أولي)',
    overallStatus: safeOverall,
    overallSummary: String(ai.overallSummary || baseline.overallSummary),
    checkedConstraints: baseline.checkedConstraints,
    findings:
      Array.isArray(ai.findings) && ai.findings.length > 0
        ? ai.findings.map((f, idx) => ({
            ...f,
            number: idx + 1,
          }))
        : baseline.findings,
    mandatoryEngineerChecks:
      Array.isArray(ai.mandatoryEngineerChecks) && ai.mandatoryEngineerChecks.length > 0
        ? ai.mandatoryEngineerChecks
        : baseline.mandatoryEngineerChecks,
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: provider,
    generatedAt: new Date().toISOString(),
  };
}
