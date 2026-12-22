import {
  AgentFacadeProposal,
  AgentPlanVariant,
  BudgetTierId,
  CONCEPT_DISCLAIMER_AR,
  DesignBrief,
  MultiTierBOQItem,
  MultiTierBOQReport,
  TextAgentProvider,
  TierSummaryTotals,
} from '../types/agents';
import { callTextAgentStructured } from './textProviderRouter';

const SYSTEM_PROMPT = `أنت «وكيل الكميات والتكلفة التقديرية (BOQ Agent)».
مهمتك: إعداد جدول كميات تقريبي بأسعار استرشادية لثلاث فئات (اقتصادي / متوسط / فاخر) انطلاقاً من مساحات المخطط المختار والواجهة المختارة (إن وُجدت) مع ضريبة القيمة المضافة 15% في السوق السعودي.
قواعد مهمة:
- هذه أسعار تقريبية استرشادية لدراسة الجدوى الأولية وليست عرض سعر مقاول نهائي.
- لا تدّعِ اعتماداً رسمياً.`;

const BOQ_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    assumptions: { type: 'array', items: { type: 'string' } },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          itemNumber: { type: 'string' },
          category: { type: 'string' },
          name: { type: 'string' },
          unit: { type: 'string' },
          quantity: { type: 'number' },
          economicalUnitPriceSAR: { type: 'number' },
          mediumUnitPriceSAR: { type: 'number' },
          luxuryUnitPriceSAR: { type: 'number' },
          sbcRef: { type: 'string' },
        },
        required: [
          'itemNumber',
          'category',
          'name',
          'unit',
          'quantity',
          'economicalUnitPriceSAR',
          'mediumUnitPriceSAR',
          'luxuryUnitPriceSAR',
        ],
      },
    },
  },
  required: ['items', 'assumptions'],
};

function computeTotals(items: MultiTierBOQItem[], bua: number) {
  const buildTier = (tier: BudgetTierId, labelArabic: string, specHighlight: string): TierSummaryTotals => {
    const subtotalBeforeVAT = Math.round(
      items.reduce(
        (sum, it) =>
          sum +
          (tier === 'economical'
            ? it.economicalTotalSAR
            : tier === 'medium'
            ? it.mediumTotalSAR
            : it.luxuryTotalSAR),
        0
      )
    );
    const vatAmount15 = Math.round(subtotalBeforeVAT * 0.15);
    const totalWithVAT = subtotalBeforeVAT + vatAmount15;
    return {
      tier,
      labelArabic,
      subtotalBeforeVAT,
      vatAmount15,
      totalWithVAT,
      costPerM2WithVAT: Math.round(totalWithVAT / Math.max(1, bua)),
      specHighlight,
    };
  };

  return {
    economical: buildTier(
      'economical',
      'اقتصادي',
      'لياسة ودهانات عالية التحمل، بورسلان محلي، ألمنيوم دبل قياسي'
    ),
    medium: buildTier(
      'medium',
      'متوسط',
      'حجر طبيعي جزئي، بورسلان مستورد جيد، زجاج Low-E، إضاءة مخفية'
    ),
    luxury: buildTier(
      'luxury',
      'فاخر',
      'تكسية حجر/ترافرتين ميكانيكي، رخام، أنظمة ذكية وتكييف مخفي'
    ),
  };
}

export function buildLocalMultiTierBOQ(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  facade?: AgentFacadeProposal | null
): MultiTierBOQReport {
  const bua = Math.max(60, Math.round(plan.builtUpAreaTotal));
  const footprint = Math.max(40, Math.round(plan.groundFootprintM2));
  const facadeArea = Math.round(bua * 0.85);
  const facadeMult = facade?.costMultiplier ? Number(facade.costMultiplier) : 1.0;

  const rawRows: Omit<
    MultiTierBOQItem,
    'economicalTotalSAR' | 'mediumTotalSAR' | 'luxuryTotalSAR'
  >[] = [
    {
      id: 'b1',
      itemNumber: '01',
      category: 'أعمال تمهيدية وحفر',
      name: 'تجهيز الموقع والحفر والردم وإختبار التربة',
      unit: 'م²',
      quantity: footprint,
      economicalUnitPriceSAR: 110,
      mediumUnitPriceSAR: 145,
      luxuryUnitPriceSAR: 190,
      sbcRef: 'SBC 303',
    },
    {
      id: 'b2',
      itemNumber: '02',
      category: 'الأعمال الإنشائية (العظم)',
      name: 'الخرسانة المسلحة وحديد التسليح والبلوك المعزول',
      unit: 'م²',
      quantity: bua,
      economicalUnitPriceSAR: 820,
      mediumUnitPriceSAR: 960,
      luxuryUnitPriceSAR: 1150,
      sbcRef: 'SBC 304',
    },
    {
      id: 'b3',
      itemNumber: '03',
      category: 'العزل المائي والحراري',
      name: 'عزل الأساسات والأسطح والجدران الخارجية',
      unit: 'م²',
      quantity: Math.round(bua * 0.9),
      economicalUnitPriceSAR: 85,
      mediumUnitPriceSAR: 120,
      luxuryUnitPriceSAR: 165,
      sbcRef: 'SBC 602',
    },
    {
      id: 'b4',
      itemNumber: '04',
      category: 'الواجهات الخارجية',
      name: facade
        ? `تكسية الواجهات (${facade.name.split('(')[0].trim()})`
        : 'تكسيات وتشطيب الواجهات الخارجية',
      unit: 'م²',
      quantity: facadeArea,
      economicalUnitPriceSAR: Math.round(125 * facadeMult),
      mediumUnitPriceSAR: Math.round(190 * facadeMult),
      luxuryUnitPriceSAR: Math.round(295 * facadeMult),
      sbcRef: 'SBC 602 / SBC 201',
    },
    {
      id: 'b5',
      itemNumber: '05',
      category: 'الأرضيات والتشطيبات الداخلية',
      name: 'لياسة، أسقف جبسية، أرضيات ودهانات داخلية',
      unit: 'م²',
      quantity: bua,
      economicalUnitPriceSAR: 340,
      mediumUnitPriceSAR: 540,
      luxuryUnitPriceSAR: 890,
      sbcRef: 'SBC 1101',
    },
    {
      id: 'b6',
      itemNumber: '06',
      category: 'الأبواب والنوافذ والزجاج',
      name: 'أبواب خشب/حديد ونوافذ ألمنيوم وزجاج مزدوج عازل',
      unit: 'م²',
      quantity: Math.round(bua * 0.16),
      economicalUnitPriceSAR: 680,
      mediumUnitPriceSAR: 980,
      luxuryUnitPriceSAR: 1450,
      sbcRef: 'SBC 602',
    },
    {
      id: 'b7',
      itemNumber: '07',
      category: 'الأعمال الكهربائية والميكانيكية (MEP)',
      name: 'تأسيس وتمديدات كهرباء وسباكة وتكييف وسلامة',
      unit: 'م²',
      quantity: bua,
      economicalUnitPriceSAR: 330,
      mediumUnitPriceSAR: 495,
      luxuryUnitPriceSAR: 760,
      sbcRef: 'SBC 401 / 701 / 501',
    },
    {
      id: 'b8',
      itemNumber: '08',
      category: 'الموقع العام والأسوار',
      name: 'السور الخارجي، البوابات، المواقف والتشجير الأولي',
      unit: 'م.ط',
      quantity: Math.round(
        (brief.dimensions.northM + brief.dimensions.southM + brief.dimensions.eastM + brief.dimensions.westM) * 0.9
      ),
      economicalUnitPriceSAR: 720,
      mediumUnitPriceSAR: 1050,
      luxuryUnitPriceSAR: 1550,
      sbcRef: 'اشتراطات البلدية',
    },
  ];

  const items: MultiTierBOQItem[] = rawRows.map((row) => ({
    ...row,
    economicalTotalSAR: Math.round(row.quantity * row.economicalUnitPriceSAR),
    mediumTotalSAR: Math.round(row.quantity * row.mediumUnitPriceSAR),
    luxuryTotalSAR: Math.round(row.quantity * row.luxuryUnitPriceSAR),
  }));

  return {
    agentName: 'وكيل الكميات والتسعير (BOQ)',
    planTitle: plan.title,
    builtUpAreaM2: bua,
    facadeStyleName: facade?.name,
    facadeMultiplierApplied: facadeMult,
    items,
    tiers: computeTotals(items, bua),
    assumptions: [
      `الكميات تقريبية ومبنية على مسطح بناء ${bua} م² وبصمة دور أرضي ${footprint} م².`,
      facade
        ? `تم تطبيق معامل كلفة الواجهة المختارة (${facade.name}) بقيمة ×${facadeMult}.`
        : 'لم تُختر واجهة محددة بعد؛ الأسعار محسوبة على معامل واجهة أساسي ×1.0.',
      'تُضاف ضريبة القيمة المضافة 15% بشكل مستقل لكل فئة سعرية.',
      'الأسعار استرشادية لمرحلة المفاهيم ولا تشمل الأثاث أو الرسوم البلدية أو فحوصات التربة التفصيلية.',
    ],
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: 'local_engine',
    generatedAt: new Date().toISOString(),
  };
}

export async function runBOQAgent(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  facade?: AgentFacadeProposal | null,
  provider: TextAgentProvider = 'gemini'
): Promise<MultiTierBOQReport> {
  const baseline = buildLocalMultiTierBOQ(plan, brief, facade);

  const userPrompt = `أنشئ جدول كميات تقريبياً بثلاث فئات (اقتصادي / متوسط / فاخر) انطلاقاً من بيانات المخطط المختار والواجهة المختارة:
- المدينة: ${brief.city}
- المخطط المختار: ${plan.title}
- مسطح البناء الإجمالي: ${plan.builtUpAreaTotal} م²
- بصمة الدور الأرضي: ${plan.groundFootprintM2} م²
- عدد الأدوار: ${plan.floors.length}
- الواجهة المختارة: ${facade ? `${facade.name} (معامل كلفة ×${facade.costMultiplier})` : 'غير محددة'}
- محيط الأرض التقريبي: ${Math.round(brief.dimensions.northM + brief.dimensions.southM + brief.dimensions.eastM + brief.dimensions.westM)} م.ط

قدّم 8 بنود رئيسية تغطي الحفر والعظم والعزل والواجهات والتشطيبات والأبواب/النوافذ والـMEP والموقع العام بأسعار واقعية للسوق السعودي (ريال سعودي).`;

  const ai = await callTextAgentStructured<{
    assumptions: string[];
    items: Array<{
      itemNumber: string;
      category: string;
      name: string;
      unit: string;
      quantity: number;
      economicalUnitPriceSAR: number;
      mediumUnitPriceSAR: number;
      luxuryUnitPriceSAR: number;
      sbcRef?: string;
    }>;
  }>(provider, {
    systemInstruction: SYSTEM_PROMPT,
    userPrompt,
    schema: BOQ_SCHEMA,
    thinkingLevel: 'low',
    timeoutMs: 35000,
  });

  const normalizedItems: MultiTierBOQItem[] =
    Array.isArray(ai.items) && ai.items.length >= 5
      ? ai.items.map((it, idx) => {
          const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
          const pEco = Math.max(10, Math.round(Number(it.economicalUnitPriceSAR) || 100));
          const pMed = Math.max(pEco, Math.round(Number(it.mediumUnitPriceSAR) || Math.round(pEco * 1.4)));
          const pLux = Math.max(pMed, Math.round(Number(it.luxuryUnitPriceSAR) || Math.round(pMed * 1.45)));
          return {
            id: `boq_ai_${idx + 1}`,
            itemNumber: String(it.itemNumber || String(idx + 1).padStart(2, '0')),
            category: String(it.category || 'بند عام'),
            name: String(it.name || 'بند كميات'),
            unit: String(it.unit || 'م²'),
            quantity: qty,
            economicalUnitPriceSAR: pEco,
            mediumUnitPriceSAR: pMed,
            luxuryUnitPriceSAR: pLux,
            economicalTotalSAR: qty * pEco,
            mediumTotalSAR: qty * pMed,
            luxuryTotalSAR: qty * pLux,
            sbcRef: it.sbcRef ? String(it.sbcRef) : undefined,
          };
        })
      : baseline.items;

  return {
    agentName: 'وكيل الكميات والتسعير (BOQ)',
    planTitle: plan.title,
    builtUpAreaM2: Math.round(plan.builtUpAreaTotal),
    facadeStyleName: facade?.name,
    facadeMultiplierApplied: facade?.costMultiplier || 1.0,
    items: normalizedItems,
    tiers: computeTotals(normalizedItems, plan.builtUpAreaTotal),
    assumptions:
      Array.isArray(ai.assumptions) && ai.assumptions.length > 0
        ? ai.assumptions
        : baseline.assumptions,
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: provider,
    generatedAt: new Date().toISOString(),
  };
}
