import { BlueprintOption, BOQSummary, FacadeOption, LandDocumentData } from '../types';
import { getFacadeElevationDataUrl } from './facadeElevationSvg';

/**
 * Computes realistic baseline facade cladding area in m² from blueprint BUA
 */
export function estimateFacadeSurfaceAreaM2(blueprint: BlueprintOption): number {
  const bua = blueprint.builtUpAreaTotal || 600;
  return Math.round(bua * 0.85);
}

/**
 * Ensures any FacadeOption has an attached architectural elevation SVG data URL.
 */
export function ensureFacadeElevationUrl(
  facade: FacadeOption,
  landData: LandDocumentData,
  blueprint: BlueprintOption
): FacadeOption {
  return {
    ...facade,
    elevationSvgUrl: getFacadeElevationDataUrl({
      styleId: facade.id,
      landData,
      blueprint,
      palette: facade.colorPalette,
    }),
  };
}

/**
 * Builds deterministic, land- & zoning-aware fallback luxury facade options
 * with rich local SVG architectural elevation previews.
 */
export function generateFallbackFacades(
  landData: LandDocumentData,
  blueprint: BlueprintOption
): FacadeOption[] {
  const w = landData?.boundaries?.north?.length || 20;
  const d = landData?.boundaries?.east?.length || 30;
  const facadeArea = estimateFacadeSurfaceAreaM2(blueprint);
  const isCommercial =
    landData?.zoning === 'commercial' ||
    landData?.zoning === 'markets_centers' ||
    landData?.zoning === 'malls_public';
  const city = (landData?.city || 'الرياض').trim();
  const isHejazi = city.includes('جدة') || city.includes('مكة') || city.includes('المدينة') || city.includes('ينبع');
  const heritageRegionLabel = isHejazi ? 'الحجازية المعاصرة' : 'النجدية السلمانية المعاصرة';

  const baseRate = blueprint.id === 'economical' ? 120 : blueprint.id === 'premium' ? 255 : 175;
  const activityLabel = isCommercial ? 'الواجهة التجارية والاستثمارية' : 'الواجهة السكنية الفاخرة';

  const list: FacadeOption[] = [
    {
      id: 'modern_luxury',
      name: 'الواجهة المودرن الفاخرة (Modern Luxury)',
      styleTag: 'كتل هندسية متداخلة · حجر الرياض وخشب WPC · زجاج Low-E',
      description: `${activityLabel} على واجهة بعرض ${w}م وعمق ${d}م بكتل معمارية هندسية متداخلة، تكسية حجر الرياض الطبيعي الفاتح مع خشب طبيعي معالج (WPC)، نوافذ زجاجية بانورامية داكنة Low-E، إضاءة مخفية دافئة، سور مودرن بارتفاع 2م ببوابة حديدية وسواتر طولية وتشجير نخيل.`,
      materials: [
        'حجر الرياض الطبيعي الفاتح + ألواح خشب معالج (WPC)',
        'نوافذ زجاجية بانورامية داكنة عازلة Low-E Thermal Break',
        'إضاءة LED خطية مخفية دافئة (2700K) أسفل البروزات',
        'سور مودرن ارتفاع 2م مع بوابة حديدية وسواتر طولية ونخيل',
      ],
      colorPalette: {
        primaryHex: '#E5DDD0',
        secondaryHex: '#27303F',
        accentHex: '#B67B46',
        glassHex: '#334155',
        paletteNames: ['حجر الرياض الفاتح', 'رمادي فحمي داكن', 'خشب WPC دافئ'],
      },
      relativeCostLabel: 'تشطيب فاخر (+12% عن الأساسي)',
      finishingTierLabel: 'فاخر',
      costMultiplier: 1.12,
      estimatedFacadeCostSAR: Math.round(facadeArea * baseRate * 1.12),
      massingStyle: {
        hasCantileverBlocks: true,
        hasLinearLEDLighting: true,
        hasNeoclassicColumnsAndFrames: false,
        hasMashrabiyaAndCrest: false,
        glazingRatioLabel: 'زجاج Low-E بانورامي 38%',
      },
      technicalNotes: `مطابق لمتطلبات SBC 602 (U-Value ≤ 0.34) وارتفاع السور المعتمد SBC 1101 لشارع ${landData?.boundaries?.north?.streetWidth || 15}م.`,
      source: 'fallback',
    },
    {
      id: 'neoclassic_luxury',
      name: 'الواجهة النيو كلاسيك الفاخرة (Neoclassical Elegance)',
      styleTag: 'تناظر كلاسيكي · ترافرتين منحوت · أعمدة كورنثية وبلكونات',
      description: `تصميم متناظر فخم لواجهة ${w}م × ${d}م بحجر ترافرتين كريمي فاخر منحوت، مدخل مهيب بأعمدة كورنثية ضخمة وبوابة خشبية فخمة مزخرفة بالبرونز، نوافذ طولية بإطارات حجرية كلاسيكية وبلكونات حديد مشغول (Wrought Iron)، مع سور خارجي متناسق وتشجير منسق.`,
      materials: [
        'حجر ترافرتين كريمي فاخر منحوت بتثبيت ميكانيكي',
        'أعمدة كورنثية ضخمة وتيجان وكورنيشات GRC كلاسيكية',
        'بوابة خشبية فخمة مزخرفة بالبرونز + بلكونات حديد مشغول (Wrought Iron)',
        'نوافذ طولية بإطارات حجرية بارزة وزجاج مزدوج عازل',
      ],
      colorPalette: {
        primaryHex: '#F3ECE0',
        secondaryHex: '#C7AE88',
        accentHex: '#8C6239',
        glassHex: '#94A3B8',
        paletteNames: ['ترافرتين كريمي', 'بيج منحوت', 'برونز وخشب داكن'],
      },
      relativeCostLabel: 'تشطيب ملكي (+24% عن الأساسي)',
      finishingTierLabel: 'ملكي',
      costMultiplier: 1.24,
      estimatedFacadeCostSAR: Math.round(facadeArea * baseRate * 1.24),
      massingStyle: {
        hasCantileverBlocks: false,
        hasLinearLEDLighting: false,
        hasNeoclassicColumnsAndFrames: true,
        hasMashrabiyaAndCrest: false,
        glazingRatioLabel: 'نوافذ طولية بإطارات حجرية 26%',
      },
      technicalNotes: 'تثبيت ميكانيكي للحجر وفق SBC 201 الفصل 14 مع اشتراطات السلامة للشرفات SBC 1101.',
      source: 'fallback',
    },
    {
      id: 'saudi_heritage_luxury',
      name: 'الواجهة السلمانية / التراثية المعاصرة (Salmani Heritage)',
      styleTag: `طراز ${heritageRegionLabel} · حجر أصفر دافئ · مشربيات ومظلة حجرية`,
      description: `واجهة على الطراز السلماني النجدي المعاصر الفاخر بمدينة ${city} على قطعة ${w}م × ${d}م: حجر الرياض الأصفر الدافئ والكتان المعتق، فتحات هندسية مستوحاة من العمارة النجدية مع مشربيات خشبية ومعدنية معاصرة لتظليل النوافذ، كتل متدرجة وسواتر شمسية، ومظلة سيارة مدمجة بالحجر ونخيل بلدي.`,
      materials: [
        'حجر الرياض الأصفر الدافئ ولياسة كتان معتق مقاومة',
        'مشربيات خشبية ومعدنية معاصرة وسواتر حماية من الشمس',
        'فتحات هندسية نجدية + مظلة سيارة مدمجة بالحجر الطبيعي',
        'تشجير نباتات بيئية محلية ونخيل بلدي متكيف مع المناخ',
      ],
      colorPalette: {
        primaryHex: '#E5C68E',
        secondaryHex: '#9A6F41',
        accentHex: '#7C4A26',
        glassHex: '#64748B',
        paletteNames: ['حجر الرياض الأصفر', 'كتان معتق', 'برونز وخشب مشربية'],
      },
      relativeCostLabel: 'تشطيب متوسط / أصيل (+8% عن الأساسي)',
      finishingTierLabel: 'متوسط',
      costMultiplier: 1.08,
      estimatedFacadeCostSAR: Math.round(facadeArea * baseRate * 1.08),
      massingStyle: {
        hasCantileverBlocks: true,
        hasLinearLEDLighting: true,
        hasNeoclassicColumnsAndFrames: false,
        hasMashrabiyaAndCrest: true,
        glazingRatioLabel: 'فتحات مظللة بالمشربيات 22%',
      },
      technicalNotes: `مصممة لمناخ ${city} وتخفض الأحمال الحرارية 30% وفق SBC 602 ومعايير العمارة السلمانية.`,
      source: 'fallback',
    },
  ];

  return list.map((facade) => ensureFacadeElevationUrl(facade, landData, blueprint));
}

/**
 * Applies the selected luxury facade to a BlueprintOption, updating architectural style,
 * BOQ external facade & glazing line items, subtotal, 15% VAT, finishing total, and 3D exterior preview.
 */
export function applyFacadeToBlueprint(
  blueprint: BlueprintOption,
  facade: FacadeOption
): BlueprintOption {
  const updated: BlueprintOption = {
    ...blueprint,
    selectedFacade: facade,
    architecturalStyle: `${facade.name} — ${facade.styleTag}`,
  };

  if (updated.renders3D) {
    updated.renders3D = {
      ...updated.renders3D,
      exteriorFacadeUrl: facade.elevationSvgUrl || updated.renders3D.exteriorFacadeUrl,
      architecturalStyleDetails: `${facade.name}: ${facade.description} | الخامات: ${facade.materials.join('، ')}`,
    };
  }

  if (!blueprint.boq) {
    return updated;
  }

  const mult = Number(facade.costMultiplier) || 1.0;
  const glazingAdj = facade.id === 'modern_luxury' ? 1.12 : facade.id === 'neoclassic_luxury' ? 1.06 : 1.04;

  const existingItems = Array.isArray(blueprint.boq.items) ? blueprint.boq.items : [];
  const newItems = existingItems.map((item) => {
    if (item.id === 'boq_5_3') {
      const baseRate = blueprint.id === 'economical' ? 110 : blueprint.id === 'premium' ? 245 : 165;
      const newUnitPrice = Math.round(baseRate * mult);
      const newTotal = Math.round(item.quantity * newUnitPrice);
      const matsText = Array.isArray(facade.materials) ? facade.materials.join('، ') : '';
      return {
        ...item,
        name: `تكسيات الواجهات الخارجية — ${facade.name.split(':')[1]?.trim() || facade.name}`,
        specifications: `${facade.description} الخامات المعتمدة: ${matsText}. (${facade.technicalNotes || ''})`,
        unitPriceSAR: newUnitPrice,
        totalPriceSAR: newTotal,
      };
    }
    if (item.id === 'boq_6_1') {
      const baseGlazing = blueprint.id === 'economical' ? 350 : blueprint.id === 'premium' ? 850 : 540;
      const newUnitPrice = Math.round(baseGlazing * glazingAdj);
      return {
        ...item,
        specifications: `${item.specifications} متناسقة مع نمط (${facade.massingStyle?.glazingRatioLabel || 'زجاج مزدوج عازل'}).`,
        unitPriceSAR: newUnitPrice,
        totalPriceSAR: Math.round(item.quantity * newUnitPrice),
      };
    }
    return item;
  });

  const subtotalBeforeVATSAR = newItems.reduce((sum, it) => sum + it.totalPriceSAR, 0);
  const vatRate = 0.15;
  const vatAmountSAR = Math.round(subtotalBeforeVATSAR * vatRate);
  const totalWithVATSAR = subtotalBeforeVATSAR + vatAmountSAR;

  const categoryMap = new Map<string, number>();
  newItems.forEach((it) => {
    categoryMap.set(it.category, (categoryMap.get(it.category) || 0) + it.totalPriceSAR);
  });

  const breakdownByCategory = Array.from(categoryMap.entries()).map(([category, subtotalSAR]) => ({
    category,
    subtotalSAR,
    percentage: Number(((subtotalSAR / Math.max(1, subtotalBeforeVATSAR)) * 100).toFixed(1)),
  }));

  const facadeNote = `تم اعتماد تصميم الواجهة المعمارية: (${facade.name}) وتحديث بنود التكسيات والزجاج وضريبة القيمة المضافة (15%) تلقائياً.`;
  const existingNotes = Array.isArray(blueprint.boq.costNotes) ? blueprint.boq.costNotes : [];
  const filteredNotes = existingNotes.filter((n) => !n.startsWith('تم اعتماد تصميم الواجهة المعمارية:'));

  const newBoq: BOQSummary = {
    ...blueprint.boq,
    items: newItems,
    subtotalBeforeVATSAR,
    vatRate,
    vatAmountSAR,
    totalWithVATSAR,
    breakdownByCategory,
    costNotes: [facadeNote, ...filteredNotes],
  };

  updated.boq = newBoq;
  updated.estimatedTotalCostSAR = totalWithVATSAR;
  updated.estimatedCostFinishingSAR = Math.max(0, totalWithVATSAR - updated.estimatedCostSkeletonSAR);

  return updated;
}
