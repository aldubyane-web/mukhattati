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

const SYSTEM_PROMPT = `أنت «وكيل الواجهة المودرن الفاخرة» (Modern Luxury Facade Agent) متخصص في العمارة السكنية والتجارية المعاصرة بالمملكة العربية السعودية وفق كود الطاقة SBC 602.
مهمتك: تصميم مقترح واجهة واحدة فاخرة حديثة مبنية حصراً على أبعاد وعدد أدوار المخطط المختار فقط، وتقديم لوحة مواد وألوان HEX، استراتيجية إضاءة معمارية، مبرر تصميمي قصير، ومضاعف تكلفة نسبي واقعي.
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
    styleId: 'modern_luxury',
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
    styleId: 'modern_luxury',
    floorsCount: facadeSpec.floorCount,
    frontageM: facadeSpec.buildingWidthM,
    depthM: facadeSpec.depthM,
    primaryHex: proposal.colorPalette.primaryHex,
    secondaryHex: proposal.colorPalette.secondaryHex,
    accentHex: proposal.colorPalette.accentHex,
    glassHex: proposal.colorPalette.glassHex,
    titleArabic: 'Modern Luxury',
  });
  return { ...proposal, elevationSvgUrl, perspective3DSvgUrl, facadeSpec };
}

export function buildLocalModernLuxuryFacade(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  baseLand?: LandDocumentData
): AgentFacadeProposal {
  const facadeArea = Math.round(plan.builtUpAreaTotal * 0.85);
  const costMultiplier = 1.12;
  const baseRate = brief.budgetTier === 'economical' ? 130 : brief.budgetTier === 'luxury' ? 245 : 180;
  const palette = {
    primaryHex: '#E5DDD0',
    secondaryHex: '#27303F',
    accentHex: '#B67B46',
    glassHex: '#334155',
    paletteNames: ['حجر الرياض الفاتح', 'ألمنيوم فحمي داكن', 'خشب WPC دافئ'],
  };
  const materialPalette: MaterialPaletteItem[] = [
    { name: 'حجر الرياض الطبيعي (ميكانيكي)', role: 'الكتل الرئيسية', hex: '#E5DDD0', sbcNote: 'عزل حراري SBC 602' },
    { name: 'تيوبات ألمنيوم فحمي معالج', role: 'الإطارات والبروزات', hex: '#27303F', sbcNote: 'مقاوم للحرارة والغبار' },
    { name: 'ألواح خشب معالج (WPC)', role: 'السواتر والأسقف البارزة', hex: '#B67B46', sbcNote: 'مقاوم للأشعة فوق البنفسجية' },
    { name: 'زجاج مزدوج عازل Low-E', role: 'الفتحات البانورامية', hex: '#334155', sbcNote: 'SHGC منخفض لتوفير التبريد' },
  ];

  return attachMedia(
    {
      styleId: 'modern_luxury',
      agentName: 'وكيل واجهة Modern Luxury',
      name: 'واجهة Modern Luxury (مودرن فاخرة)',
      styleTag: 'كتل هندسية متداخلة · حجر الرياض وWPC · زجاج Low-E',
      description: `تصميم حديث لـ (${plan.title}) على واجهة ${brief.dimensions.northM}م بكتل أفقية متداخلة وبروزات مظللة تقلل الكسب الحراري وتبرز خطوط الإضاءة المعمارية المخفية.`,
      designRationale: 'يوازن التباين بين الحجر الفاتح والألمنيوم الفحمي والخشب الدافئ، مع فتحات بانورامية مدروسة تطل على الفناء/الشارع وفق خصوصية المخطط المختار.',
      lightingStrategy: 'إضاءة LED خطية مخفية دافئة (2700K) أسفل الكانتليفر مع سبوتات غاطسة موجهة للأرض (Anti-Glare).',
      materials: materialPalette.map((m) => `${m.name} (${m.role})`),
      materialPalette,
      colorPalette: palette,
      finishingTier: 'luxury',
      finishingTierLabel: 'فاخر',
      relativeCostLabel: 'تشطيب فاخر (+12% عن الأساسي)',
      costMultiplier,
      estimatedFacadeCostSAR: Math.round(facadeArea * baseRate * costMultiplier),
      glazingRatioLabel: 'زجاج Low-E بنسبة 34%',
      technicalNotes: `تُراعى قيم الانتقال الحراري U-Value وفق SBC 602 والتثبيت الميكانيكي للحجر وفق SBC 201.`,
      disclaimer: CONCEPT_DISCLAIMER_AR,
      source: 'local_engine',
      generatedAt: new Date().toISOString(),
    },
    plan,
    brief,
    baseLand
  );
}

export async function runModernLuxuryFacadeAgent(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  baseLand?: LandDocumentData
): Promise<AgentFacadeProposal> {
  const fallback = buildLocalModernLuxuryFacade(plan, brief, baseLand);
  const facadeArea = Math.round(plan.builtUpAreaTotal * 0.85);
  const baseRate = brief.budgetTier === 'economical' ? 130 : brief.budgetTier === 'luxury' ? 245 : 180;

  const specPreview = deriveFacadeTechnicalSpecFromPlan(
    plan,
    brief,
    'Modern Luxury',
    fallback.materials
  );
  const userPrompt = `صمّم واجهة Modern Luxury مخصصة للمخطط المختار التالي فقط وبالتزام حرفي بأرقامه وفتحاته:
- عنوان المخطط: ${plan.title}
- المسطح الإجمالي: ${plan.builtUpAreaTotal} م²
- عرض واجهة الأرض: ${specPreview.frontageM}م | عرض الواجهة المبنية الصافي: ${specPreview.buildingWidthM}م | العمق: ${specPreview.depthM}م
- عدد الأدوار وارتفاعاتها: ${specPreview.floorHeights.map((f) => `${f.label} ${f.heightM}م`).join('، ')} | الدروة: ${specPreview.parapetHeightM}م | الإجمالي: ${specPreview.totalHeightM}م
- فتحات الدور الأرضي من المخطط (من اليسار): ${specPreview.groundOpenings.map((o) => `${o.label} (${o.roomName}) عند ${o.offsetM}م عرض ${o.widthM}م × ارتفاع ${o.heightM}م`).join('؛ ') || 'مدخل رئيسي ونوافذ قياسية'}
- نوافذ الأدوار العلوية على الواجهة: ${specPreview.upperWindowCount}
- المدينة: ${brief.city}
- فئة الميزانية المستهدفة: ${brief.budgetTierArabic}

أعد البيانات المنظمة كاملة باللغة العربية وألوان HEX متناسقة.`;

  const ai = await callGeminiStructured<any>({
    systemInstruction: SYSTEM_PROMPT,
    userPrompt,
    schema: FACADE_SCHEMA,
    thinkingLevel: 'low',
    timeoutMs: 35000,
  });

  const validHex = (v: any, def: string) =>
    typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v.trim()) ? v.trim() : def;
  const costMultiplier = Math.max(0.95, Math.min(1.5, Number(ai.costMultiplier) || 1.12));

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
      styleId: 'modern_luxury',
      agentName: 'وكيل واجهة Modern Luxury',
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
      finishingTier: 'luxury',
      finishingTierLabel: 'فاخر',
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
