import { FacadeOption, LandDocumentData } from '../types';
import { generateFallbackFacades } from '../utils/facadeEngine';
import { callGeminiStructured, hasClientGeminiKey } from './geminiClient';

const GALLERY_FACADES_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    facades: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'Must be one of: modern_luxury, neoclassic_luxury, saudi_heritage_luxury',
          },
          name: { type: 'string' },
          styleTag: { type: 'string' },
          description: { type: 'string' },
          materials: { type: 'array', items: { type: 'string' } },
          primaryHex: { type: 'string' },
          secondaryHex: { type: 'string' },
          accentHex: { type: 'string' },
          glassHex: { type: 'string' },
          paletteNames: { type: 'array', items: { type: 'string' } },
          relativeCostLabel: { type: 'string' },
          costMultiplier: { type: 'number' },
          glazingRatioLabel: { type: 'string' },
          technicalNotes: { type: 'string' },
        },
        required: [
          'id',
          'name',
          'styleTag',
          'description',
          'materials',
          'relativeCostLabel',
          'costMultiplier',
        ],
      },
    },
  },
  required: ['facades'],
};

/**
 * Generates the 3 luxury facade options directly from the browser via geminiClient
 * (https://generativelanguage.googleapis.com) with graceful fallback — never calls /api/generate-facades.
 */
export async function runGalleryFacadesAgent(
  landData: LandDocumentData,
  blueprint: { id?: string; title?: string; builtUpAreaTotal?: number; floors?: any[] }
): Promise<{ facades: FacadeOption[]; source: 'gemini' | 'fallback' }> {
  const fallbackList = generateFallbackFacades(landData, blueprint as any);
  if (!hasClientGeminiKey()) {
    return { facades: fallbackList, source: 'fallback' };
  }

  const northLen = landData.boundaries?.north?.length || 20;
  const eastLen = landData.boundaries?.east?.length || 30;
  const facadeAreaM2 = Math.round((blueprint.builtUpAreaTotal || 600) * 0.85);
  const baseRate =
    blueprint.id === 'economical' ? 120 : blueprint.id === 'premium' ? 255 : 175;

  const userPrompt = `بيانات المشروع:
- المدينة والحي: ${landData.city || 'الرياض'} - ${landData.neighborhood || 'غير محدد'}
- النشاط / التصنيف: ${landData.zoningArabic || 'سكني'} (${landData.zoning || 'residential'})
- أبعاد الأرض الفعلية: واجهة ${northLen}م × عمق ${eastLen}م (المساحة ${landData.totalArea || 600} م²)
- عرض الشارع الرئيسي: ${Math.max(landData.boundaries?.north?.streetWidth || 0, landData.boundaries?.south?.streetWidth || 0, 15)}م
- مسطح البناء الإجمالي: ${blueprint.builtUpAreaTotal || 600} م² (مساحة الواجهات التقديرية ${facadeAreaM2} م²)

المطلوب: توليد 3 خيارات متباينة وفاخرة من الواجهات المعمارية مصممة خصيصاً لأبعاد الأرض ونشاطها ومناخ المدينة:
1. الخيار الأول (id = "modern_luxury"): واجهة مودرن فاخرة — كتل معمارية هندسية بارزة، نوافذ بانورامية عالية، تكسيات حجر طبيعي فاخر مع ألمنيوم داكن وإضاءة معمارية خطية.
2. الخيار الثاني (id = "neoclassic_luxury"): واجهة نيو كلاسيك فاخرة — تناظر معماري أنيق، إطارات نوافذ بارزة، تيجان وأعمدة زخرفية مدروسة، وتوازن فخم بين الحجر الفاتح والدرجات الدافئة.
3. الخيار الثالث (id = "saudi_heritage_luxury"): واجهة تراثية سعودية فاخرة — استلهام أصيل من العمارة السعودية (النجدية السلمانية أو الحجازية المعاصرة حسب المدينة) بفتحات مدروسة، مشربيات أو بروزات ظل، وخامات فاخرة تلائم المناخ والهوية.

قدم لكل خيار ألواناً متناسقة بصيغة HEX وخصائص الكتل (بروزات، إضاءة، أعمدة، مشربيات) وتكلفة نسبية دقيقة.`;

  const parsed = await callGeminiStructured<{ facades?: any[] }>({
    systemInstruction:
      'أنت مصمم واجهات معمارية سعودي عالمي متخصص في الفلل والمشاريع الفاخرة وكود البناء السعودي (SBC 1101 / SBC 602).',
    userPrompt,
    schema: GALLERY_FACADES_SCHEMA,
    thinkingLevel: 'low',
    timeoutMs: 20000,
  });

  const aiFacadesRaw: any[] = Array.isArray(parsed?.facades) ? parsed.facades : [];
  if (aiFacadesRaw.length < 3) {
    return { facades: fallbackList, source: 'fallback' };
  }

  const validHex = (hex: any, def: string) =>
    typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex.trim()) ? hex.trim() : def;

  const merged: FacadeOption[] = fallbackList.map((fb, idx) => {
    const match = aiFacadesRaw.find((f) => f.id === fb.id) || aiFacadesRaw[idx];
    if (!match) return fb;
    const mult =
      typeof match.costMultiplier === 'number' &&
      match.costMultiplier >= 0.85 &&
      match.costMultiplier <= 1.65
        ? Number(match.costMultiplier.toFixed(2))
        : fb.costMultiplier;

    return {
      id: fb.id,
      name: match.name || fb.name,
      styleTag: match.styleTag || fb.styleTag,
      description: match.description || fb.description,
      materials:
        Array.isArray(match.materials) && match.materials.length > 0
          ? match.materials.slice(0, 5)
          : fb.materials,
      colorPalette: {
        primaryHex: validHex(match.primaryHex, fb.colorPalette.primaryHex),
        secondaryHex: validHex(match.secondaryHex, fb.colorPalette.secondaryHex),
        accentHex: validHex(match.accentHex, fb.colorPalette.accentHex),
        glassHex: validHex(match.glassHex, fb.colorPalette.glassHex),
        paletteNames:
          Array.isArray(match.paletteNames) && match.paletteNames.length > 0
            ? match.paletteNames.slice(0, 4)
            : fb.colorPalette.paletteNames,
      },
      relativeCostLabel: match.relativeCostLabel || fb.relativeCostLabel,
      finishingTierLabel: fb.finishingTierLabel,
      costMultiplier: mult,
      estimatedFacadeCostSAR: Math.round(facadeAreaM2 * baseRate * mult),
      massingStyle: {
        ...fb.massingStyle,
        glazingRatioLabel: match.glazingRatioLabel || fb.massingStyle.glazingRatioLabel,
      },
      technicalNotes: match.technicalNotes || fb.technicalNotes,
      source: 'gemini',
    };
  });

  return { facades: merged, source: 'gemini' };
}
