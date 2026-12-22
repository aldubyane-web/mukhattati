import { LandDocumentData } from '../types';
import {
  AgentFacadeProposal,
  AgentPlanVariant,
  CONCEPT_DISCLAIMER_AR,
  DesignBrief,
  MaterialPaletteItem,
} from '../types/agents';
import { getFacadeElevationDataUrl } from '../utils/facadeElevationSvg';
import { callGeminiStructured } from './geminiClient';
import { buildFacade3DPerspectiveDataUrl } from './perspectiveSvg';
import { buildLandDataFromBrief, convertVariantToBlueprintOption } from './planAdapter';
import { deriveFacadeTechnicalSpecFromPlan } from './geometryPrecision';

const SYSTEM_PROMPT = `أنت «وكيل الواجهة السلمانية المعاصرة» (Contemporary Salman Architecture Facade Agent).
مهمتك: تصميم مقترح واجهة واحدة مستوحاة من مبادئ العمارة السلمانية السعودية (الأصالة والمعاصرة، كتل صلبة متدرجة، فتحات مظللة عميقة، مشربيات معاصرة، حجر الرياض الدافئ، معالجة مناخية ذكية) مبنية حصراً على المخطط المختار فقط.
لا تدّعِ أبداً اعتماداً رسمياً.`;

const FACADE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    styleTag: { type: 'string' },
    description: { type: 'string' },
    designRationale: { type: 'string' },
    lightingStrategy: { type: 'string' },
    materials: { type: 'array', items: { type: 'string' } },
    materialPalette: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          role: { type: 'string' },
          hex: { type: 'string' },
          sbcNote: { type: 'string' },
        },
        required: ['name', 'role', 'hex'],
      },
    },
    primaryHex: { type: 'string' },
    secondaryHex: { type: 'string' },
    accentHex: { type: 'string' },
    glassHex: { type: 'string' },
    glazingRatioLabel: { type: 'string' },
    costMultiplier: { type: 'number' },
    relativeCostLabel: { type: 'string' },
    technicalNotes: { type: 'string' },
  },
  required: [
    'name',
    'styleTag',
    'description',
    'designRationale',
    'lightingStrategy',
    'materials',
    'materialPalette',
    'primaryHex',
    'secondaryHex',
    'accentHex',
    'glassHex',
    'glazingRatioLabel',
    'costMultiplier',
    'relativeCostLabel',
    'technicalNotes',
  ],
};

function attachMedia(
  proposal: Omit<AgentFacadeProposal, 'elevationSvgUrl' | 'perspective3DSvgUrl' | 'facadeSpec'>,
  plan: AgentPlanVariant,
  brief: DesignBrief,
  baseLand?: LandDocumentData
): AgentFacadeProposal {
  const land = buildLandDataFromBrief(brief, baseLand);
  const bp = convertVariantToBlueprintOption(plan, brief);
  const facadeSpec = deriveFacadeTechnicalSpecFromPlan(
    plan,
    brief,
    proposal.name,
    proposal.materials
  );
  const elevationSvgUrl = getFacadeElevationDataUrl({
    styleId: 'saudi_heritage_luxury',
    landData: land,
    blueprint: bp,
    palette: proposal.colorPalette,
    exactFacadeSpec: {
      buildingWidthM: facadeSpec.buildingWidthM,
      parapetHeightM: facadeSpec.parapetHeightM,
      floorHeights: facadeSpec.floorHeights,
      groundOpenings: facadeSpec.groundOpenings,
    },
  });
  const perspective3DSvgUrl = buildFacade3DPerspectiveDataUrl({
    styleId: 'saudi_heritage_luxury',
    floorsCount: facadeSpec.floorCount,
    frontageM: facadeSpec.buildingWidthM,
    depthM: facadeSpec.depthM,
    primaryHex: proposal.colorPalette.primaryHex,
    secondaryHex: proposal.colorPalette.secondaryHex,
    accentHex: proposal.colorPalette.accentHex,
    glassHex: proposal.colorPalette.glassHex,
    titleArabic: 'Contemporary Salman',
  });
  return { ...proposal, elevationSvgUrl, perspective3DSvgUrl, facadeSpec };
}

export function buildLocalSalmanFacade(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  baseLand?: LandDocumentData
): AgentFacadeProposal {
  const facadeArea = Math.round(plan.builtUpAreaTotal * 0.85);
  const costMultiplier = 1.08;
  const baseRate = brief.budgetTier === 'economical' ? 130 : brief.budgetTier === 'luxury' ? 245 : 180;
  const palette = {
    primaryHex: '#E5C68E',
    secondaryHex: '#9A6F41',
    accentHex: '#7C4A26',
    glassHex: '#64748B',
    paletteNames: ['حجر الرياض الأصفر', 'لياسة كتان معتق', 'برونز وخشب مشربية'],
  };
  const materialPalette: MaterialPaletteItem[] = [
    { name: 'حجر الرياض الأصفر الدافئ', role: 'الكسوة الأساسية', hex: '#E5C68E', sbcNote: 'انعكاسية شمسية مناسبة للمناخ' },
    { name: 'دهان كتان معتق مطفي', role: 'الأسطح الغائرة والظل', hex: '#9A6F41', sbcNote: 'مقاوم للتعرية والغبار' },
    { name: 'مشربيات خشب ومعدن برونزي', role: 'تظليل النوافذ والخصوصية', hex: '#7C4A26', sbcNote: 'تخفض الحمل الحراري ~28%' },
    { name: 'زجاج عازل مزدوج رمادي', role: 'فتحات عميقة مظللة', hex: '#64748B', sbcNote: 'SBC 602 U-Value ≤ 0.34' },
  ];

  return attachMedia(
    {
      styleId: 'saudi_heritage_luxury',
      agentName: 'وكيل واجهة Contemporary Salman',
      name: 'واجهة Contemporary Salman (السلمانية المعاصرة)',
      styleTag: 'أصالة نجدية معاصرة · حجر أصفر · مشربيات وظلال عميقة',
      description: `واجهة سلمانية معاصرة لـ (${plan.title}) بمدينة ${brief.city} تبرز فيها الكتل المصمتة المتدرجة والفتحات الهندسية العميقة والمشربيات المظللة لحماية الخصوصية وتخفيف الحرارة.`,
      designRationale: 'تنسجم مع الهوية المعمارية للمنطقة وتحقق أعلى كفاءة تظليل مناخي وتقليل لنسبة الزجاج المباشر المعرض للشمس.',
      lightingStrategy: 'إضاءة دافئة موجهة لإبراز ملمس الحجر الأصفر وظلال المشربيات ليلاً (Up/Down Wash 2700K).',
      materials: materialPalette.map((m) => `${m.name} (${m.role})`),
      materialPalette,
      colorPalette: palette,
      finishingTier: 'medium',
      finishingTierLabel: 'متوسط / أصيل',
      relativeCostLabel: 'تشطيب متوسط أصيل (+8% عن الأساسي)',
      costMultiplier,
      estimatedFacadeCostSAR: Math.round(facadeArea * baseRate * costMultiplier),
      glazingRatioLabel: 'فتحات مظللة بنسبة 22%',
      technicalNotes: `توافق مناخي مع ${brief.city} واشتراطات كود الطاقة SBC 602 ومراعاة خصوصية المجاورين.`,
      disclaimer: CONCEPT_DISCLAIMER_AR,
      source: 'local_engine',
      generatedAt: new Date().toISOString(),
    },
    plan,
    brief,
    baseLand
  );
}

export async function runSalmanFacadeAgent(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  baseLand?: LandDocumentData
): Promise<AgentFacadeProposal> {
  const fallback = buildLocalSalmanFacade(plan, brief, baseLand);
  const facadeArea = Math.round(plan.builtUpAreaTotal * 0.85);
  const baseRate = brief.budgetTier === 'economical' ? 130 : brief.budgetTier === 'luxury' ? 245 : 180;

  const specPreview = deriveFacadeTechnicalSpecFromPlan(
    plan,
    brief,
    'Contemporary Salman',
    fallback.materials
  );
  const userPrompt = `صمّم واجهة Contemporary Salman (العمارة السلمانية المعاصرة) مخصصة للمخطط المختار التالي فقط وبالتزام حرفي بأرقامه وفتحاته:
- عنوان المخطط: ${plan.title}
- المسطح الإجمالي: ${plan.builtUpAreaTotal} م²
- عرض واجهة الأرض: ${specPreview.frontageM}م | عرض الواجهة المبنية الصافي: ${specPreview.buildingWidthM}م | العمق: ${specPreview.depthM}م
- عدد الأدوار وارتفاعاتها: ${specPreview.floorHeights.map((f) => `${f.label} ${f.heightM}م`).join('، ')} | الدروة: ${specPreview.parapetHeightM}م | الإجمالي: ${specPreview.totalHeightM}م
- فتحات الدور الأرضي من المخطط (من اليسار): ${specPreview.groundOpenings.map((o) => `${o.label} (${o.roomName}) عند ${o.offsetM}م عرض ${o.widthM}م × ارتفاع ${o.heightM}م`).join('؛ ') || 'مدخل رئيسي ونوافذ قياسية'}
- نوافذ الأدوار العلوية على الواجهة: ${specPreview.upperWindowCount}
- المدينة: ${brief.city}
- فئة الميزانية المستهدفة: ${brief.budgetTierArabic}

أعد البيانات المنظمة كاملة باللغة العربية وألوان HEX مستلهمة من العمارة السلمانية.`;

  const ai = await callGeminiStructured<any>({
    systemInstruction: SYSTEM_PROMPT,
    userPrompt,
    schema: FACADE_SCHEMA,
    thinkingLevel: 'low',
    timeoutMs: 35000,
  });

  const validHex = (v: any, def: string) =>
    typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v.trim()) ? v.trim() : def;
  const costMultiplier = Math.max(0.95, Math.min(1.4, Number(ai.costMultiplier) || 1.08));

  const palette = {
    primaryHex: validHex(ai.primaryHex, fallback.colorPalette.primaryHex),
    secondaryHex: validHex(ai.secondaryHex, fallback.colorPalette.secondaryHex),
    accentHex: validHex(ai.accentHex, fallback.colorPalette.accentHex),
    glassHex: validHex(ai.glassHex, fallback.colorPalette.glassHex),
    paletteNames: Array.isArray(ai.materialPalette)
      ? ai.materialPalette.slice(0, 3).map((m: any) => String(m.name || ''))
      : fallback.colorPalette.paletteNames,
  };

  return attachMedia(
    {
      styleId: 'saudi_heritage_luxury',
      agentName: 'وكيل واجهة Contemporary Salman',
      name: String(ai.name || fallback.name),
      styleTag: String(ai.styleTag || fallback.styleTag),
      description: String(ai.description || fallback.description),
      designRationale: String(ai.designRationale || fallback.designRationale),
      lightingStrategy: String(ai.lightingStrategy || fallback.lightingStrategy),
      materials: Array.isArray(ai.materials) && ai.materials.length > 0 ? ai.materials : fallback.materials,
      materialPalette:
        Array.isArray(ai.materialPalette) && ai.materialPalette.length > 0
          ? ai.materialPalette
          : fallback.materialPalette,
      colorPalette: palette,
      finishingTier: 'medium',
      finishingTierLabel: 'متوسط / أصيل',
      relativeCostLabel: String(ai.relativeCostLabel || fallback.relativeCostLabel),
      costMultiplier,
      estimatedFacadeCostSAR: Math.round(facadeArea * baseRate * costMultiplier),
      glazingRatioLabel: String(ai.glazingRatioLabel || fallback.glazingRatioLabel),
      technicalNotes: String(ai.technicalNotes || fallback.technicalNotes),
      disclaimer: CONCEPT_DISCLAIMER_AR,
      source: 'gemini',
      generatedAt: new Date().toISOString(),
    },
    plan,
    brief,
    baseLand
  );
}
