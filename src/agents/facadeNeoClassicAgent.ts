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

const SYSTEM_PROMPT = `أنت «وكيل الواجهة النيو كلاسيك» (Neo-Classic Facade Agent) — خيار إضافي اختياري — متخصص في التناظر المعماري، حجر الترافرتين، الكورنيشات والأعمدة المتوازنة الملائمة للمشاريع السكنية الراقية في السعودية وفق كود الطاقة SBC 602.
مهمتك: تصميم واجهة نيو كلاسيك راقية ومتزنة مبنية حصراً على المخطط المختار فقط دون مبالغة زخرفية.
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
    styleId: 'neoclassic_luxury',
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
    styleId: 'neoclassic_luxury',
    floorsCount: facadeSpec.floorCount,
    frontageM: facadeSpec.buildingWidthM,
    depthM: facadeSpec.depthM,
    primaryHex: proposal.colorPalette.primaryHex,
    secondaryHex: proposal.colorPalette.secondaryHex,
    accentHex: proposal.colorPalette.accentHex,
    glassHex: proposal.colorPalette.glassHex,
    titleArabic: 'Neo-Classic (اختياري)',
  });
  return { ...proposal, elevationSvgUrl, perspective3DSvgUrl, facadeSpec };
}

export function buildLocalNeoClassicFacade(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  baseLand?: LandDocumentData
): AgentFacadeProposal {
  const facadeArea = Math.round(plan.builtUpAreaTotal * 0.85);
  const costMultiplier = 1.24;
  const baseRate = brief.budgetTier === 'economical' ? 130 : brief.budgetTier === 'luxury' ? 245 : 180;
  const palette = {
    primaryHex: '#F3ECE0',
    secondaryHex: '#C7AE88',
    accentHex: '#8C6239',
    glassHex: '#94A3B8',
    paletteNames: ['ترافرتين كريمي', 'بيج منحوت', 'برونز كلاسيكي'],
  };
  const materialPalette: MaterialPaletteItem[] = [
    { name: 'حجر ترافرتين كريمي منحوت', role: 'البدن الرئيسي', hex: '#F3ECE0', sbcNote: 'تثبيت ميكانيكي SBC 201' },
    { name: 'كورنيشات وتيجان GRC', role: 'الإطارات والأعمدة', hex: '#C7AE88', sbcNote: 'أحمال ميتة خفيفة' },
    { name: 'حديد مشغول وبوابة برونز', role: 'الدرابزين والمدخل', hex: '#8C6239', sbcNote: 'ارتفاع درابزين آمن SBC 1101' },
    { name: 'زجاج مزدوج فاتح عازل', role: 'النوافذ الطولية المتناظرة', hex: '#94A3B8', sbcNote: 'عزل حراري وصوتي' },
  ];

  return attachMedia(
    {
      styleId: 'neoclassic_luxury',
      agentName: 'وكيل واجهة Neo-Classic (اختياري)',
      name: 'واجهة Neo-Classic (نيو كلاسيك راقية)',
      styleTag: 'تناظر كلاسيكي · ترافرتين كريمي · أعمدة وكورنيشات GRC',
      description: `خيار نيو كلاسيك اختياري لـ (${plan.title}) بمدخل متناظر مهيب وأعمدة وتيجان وكورنيشات خفيفة من GRC مع نوافذ طولية بإطارات حجرية ناعمة.`,
      designRationale: 'يمنح المشروع حضوراً كلاسيكياً خالداً وطابعاً رسمياً فخماً مع قابلية ضبط الكلفة باستخدام GRC بدلاً من النحت الحجري الثقيل.',
      lightingStrategy: 'أباليك جدارية كلاسيكية عند الأعمدة والمدخل مع إضاءة خافتة لإبراز الكورنيش العلوي.',
      materials: materialPalette.map((m) => `${m.name} (${m.role})`),
      materialPalette,
      colorPalette: palette,
      finishingTier: 'luxury',
      finishingTierLabel: 'فاخر / ملكي',
      relativeCostLabel: 'تشطيب فاخر (+24% عن الأساسي)',
      costMultiplier,
      estimatedFacadeCostSAR: Math.round(facadeArea * baseRate * costMultiplier),
      glazingRatioLabel: 'نوافذ متناظرة بنسبة 26%',
      technicalNotes: 'يجب التحقق من أحمال التثبيت الميكانيكي وسلامة الشرفات وفق SBC 201 وSBC 1101.',
      disclaimer: CONCEPT_DISCLAIMER_AR,
      source: 'local_engine',
      generatedAt: new Date().toISOString(),
    },
    plan,
    brief,
    baseLand
  );
}

export async function runNeoClassicFacadeAgent(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  baseLand?: LandDocumentData
): Promise<AgentFacadeProposal> {
  const fallback = buildLocalNeoClassicFacade(plan, brief, baseLand);
  const facadeArea = Math.round(plan.builtUpAreaTotal * 0.85);
  const baseRate = brief.budgetTier === 'economical' ? 130 : brief.budgetTier === 'luxury' ? 245 : 180;

  const specPreview = deriveFacadeTechnicalSpecFromPlan(
    plan,
    brief,
    'Neo-Classic',
    fallback.materials
  );
  const userPrompt = `صمّم واجهة Neo-Classic (خيار اختياري) مخصصة للمخطط المختار التالي فقط وبالتزام حرفي بأرقامه وفتحاته:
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
  const costMultiplier = Math.max(1.05, Math.min(1.6, Number(ai.costMultiplier) || 1.24));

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
      styleId: 'neoclassic_luxury',
      agentName: 'وكيل واجهة Neo-Classic (اختياري)',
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
      finishingTierLabel: 'فاخر / ملكي',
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
