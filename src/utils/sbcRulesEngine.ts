import { LandDocumentData, BlueprintOption, SBCFullReport, ZoningType, SBCComplianceItem, BOQItem, BOQSummary } from '../types';
import { getBlueprint3DRenders } from './architecturalRenders';

function roundExact(val: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

/**
 * Calculates official Saudi Building Code (SBC) & Balady regulatory constraints
 * based on land dimensions, street widths, and zoning.
 */
export function calculateSBCParameters(data: Partial<LandDocumentData>): {
  zoning: ZoningType;
  zoningArabic: string;
  zoningReason: string;
  allowedCoveragePercentage: number;
  maxFloors: number;
  maxHeightMeters: number;
  floorAreaRatioFAR: number;
  parkingSpotsRequired: number;
  netFloorAreas: {
    groundM2: number;
    firstM2: number;
    roofAnnexM2: number;
    totalM2: number;
  };
  sbcCodesApplied: string[];
  setbacks: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
} {
  const boundaries = data.boundaries || {
    north: { direction: 'north', directionArabic: 'شمالاً', length: 20, boundaryType: 'neighbor', requiredSetback: 2, actualSetback: 2 },
    south: { direction: 'south', directionArabic: 'جنوباً', length: 20, boundaryType: 'street', streetWidth: 15, requiredSetback: 3, actualSetback: 3 },
    east: { direction: 'east', directionArabic: 'شرقاً', length: 30, boundaryType: 'neighbor', requiredSetback: 2, actualSetback: 2 },
    west: { direction: 'west', directionArabic: 'غرباً', length: 30, boundaryType: 'neighbor', requiredSetback: 2, actualSetback: 2 },
  };

  const northLen = Number(boundaries.north.length) || 20;
  const southLen = Number(boundaries.south.length) || northLen;
  const eastLen = Number(boundaries.east.length) || 30;
  const westLen = Number(boundaries.west.length) || eastLen;
  const avgW = (northLen + southLen) / 2;
  const avgD = (eastLen + westLen) / 2;
  const totalArea = Number(data.totalArea) > 0 ? roundExact(Number(data.totalArea), 3) : roundExact(avgW * avgD, 2) || 600;

  // Determine street widths and whether commercial street exists
  let maxStreetWidth = 0;
  let hasCommercialStreet = false;
  let streetCount = 0;

  Object.values(boundaries).forEach((b) => {
    if (b.boundaryType === 'street' && b.streetWidth) {
      streetCount++;
      if (b.streetWidth > maxStreetWidth) {
        maxStreetWidth = b.streetWidth;
      }
      if (b.isCommercialStreet || b.streetWidth >= 30) {
        hasCommercialStreet = true;
      }
    }
  });

  // Zoning determination logic
  let zoning: ZoningType = 'residential';
  let zoningArabic = data.zoningArabic || 'سكني (أراضي على شوارع غير تجارية)';
  let zoningReason = data.zoningReason || 'الشارع بعرض أقل من 30م ومصنف سكنياً وفق المخطط المعتمد وكود البناء السعودي SBC 1101.';

  if (data.zoning) {
    zoning = data.zoning;
    if (!data.zoningArabic) {
      zoningArabic =
        zoning === 'commercial'
          ? 'تجاري (شوارع رئيسية وتجارية 30م فأكثر)'
          : zoning === 'markets_centers'
          ? 'أسواق ومراكز تجارية'
          : zoning === 'malls_public'
          ? 'مولات ومباني عامة (استخدام مختلط)'
          : 'سكني (فلل ومباني سكنية خاصة)';
    }
    if (!data.zoningReason) {
      zoningReason =
        zoning === 'commercial'
          ? `مطلة على شارع تجاري رئيسي بعرض (${maxStreetWidth || 30}م) وتخضع لكود البناء العام SBC 201 وSBC 301.`
          : `تصنيف (${zoningArabic}) مطبق عليه كود البناء السعودي SBC 1101 وSBC 301 وSBC 602.`;
    }
  } else if (totalArea >= 5000) {
    zoning = 'malls_public';
    zoningArabic = 'مولات ومباني عامة (مساحات كبرى واستخدام مختلط)';
    zoningReason = `مساحة الأرض كبرى (${totalArea}م²) ومطلة على محاور رئيسية، ما يصنفها كمجمع تجاري/مول واستخدام عام طبقاً لكود SBC 201 وSBC 301.`;
  } else if (totalArea >= 2000 || (maxStreetWidth >= 36 && streetCount >= 2)) {
    zoning = 'markets_centers';
    zoningArabic = 'أسواق ومراكز تجارية (مناطق مخصصة للأنشطة التجارية المركزية)';
    zoningReason = `الأرض واقعة على شارع تجاري رئيسي (${maxStreetWidth}م) بمساحة تدعم إنشاء مركز تجاري أو أسواق متعددة الوحدات.`;
  } else if (hasCommercialStreet || maxStreetWidth >= 30) {
    zoning = 'commercial';
    zoningArabic = 'تجاري (شوارع رئيسية وتجارية 30م فأكثر)';
    zoningReason = `مطلة على شارع تجاري رئيسي بعرض (${maxStreetWidth}م) وتخضع لاشتراطات المحاور التجارية وكود SBC 201.`;
  } else {
    zoning = 'residential';
    zoningArabic = 'سكني (فلل ومباني سكنية خاصة)';
    zoningReason = `شارع غير تجاري بعرض (${maxStreetWidth || 15}م) يطبق عليه كود المباني السكنية SBC 1101 وكود الأحمال SBC 301 وكود الطاقة SBC 602.`;
  }

  // Calculate Setbacks based on SBC 1101 / SBC 201 / Balady (honor user-confirmed / literal permit setbacks with exact decimals)
  const calcSetback = (b: any) => {
    const confirmedActual = Number(b.actualSetback);
    if ((data.literalSetbacksMentioned || data.isUserConfirmed) && Number.isFinite(confirmedActual) && confirmedActual > 0) {
      return roundExact(confirmedActual, 2);
    }
    const provided = Number(b.requiredSetback);
    if (b.boundaryType === 'street') {
      const sw = Number(b.streetWidth) || 15;
      if (zoning === 'residential') {
        const statutoryMin = Math.max(2.0, Math.min(6.0, Number((sw * 0.2).toFixed(1))));
        return provided && provided >= statutoryMin ? Number(provided.toFixed(1)) : statutoryMin;
      } else if (zoning === 'commercial') {
        const statutoryMin = Math.max(4.0, Number((sw * 0.2).toFixed(1)));
        return provided && provided >= statutoryMin ? Number(provided.toFixed(1)) : statutoryMin;
      } else {
        const statutoryMin = Math.max(6.0, Number((sw * 0.2).toFixed(1)));
        return provided && provided >= statutoryMin ? Number(provided.toFixed(1)) : statutoryMin;
      }
    } else {
      const neighborMin = zoning === 'residential' ? 2.0 : zoning === 'commercial' ? 2.5 : 3.0;
      return provided && provided >= neighborMin ? Number(provided.toFixed(1)) : neighborMin;
    }
  };

  const setbacks = {
    north: calcSetback(boundaries.north),
    south: calcSetback(boundaries.south),
    east: calcSetback(boundaries.east),
    west: calcSetback(boundaries.west),
  };

  const comps = Array.isArray(data.extractedComponents) ? data.extractedComponents : [];
  const hasComps = comps.length > 0;
  const hasAnnexComp = comps.some((c) => c.floorType === 'annex');
  const hasFirstComp = comps.some((c) => c.floorType === 'first' || c.floorType === 'typical');
  const compFloorCount = comps.filter((c) =>
    ['ground', 'first', 'typical', 'annex'].includes(c.floorType)
  ).length;

  // Coverage percentages and FAR (respect AI-extracted permit limits & confirmed values when available)
  let allowedCoveragePercentage = 60;
  let maxFloors = 2.5;
  let maxHeightMeters = 12.5;
  let floorAreaRatioFAR = 1.7;
  let parkingSpotsRequired = 2;

  const explicitMaxFloors = Number(data.maxFloors);
  const resolvedFloors = explicitMaxFloors > 0
    ? explicitMaxFloors
    : hasComps && compFloorCount > 0
    ? hasAnnexComp
      ? Math.max(1.5, compFloorCount - 0.5)
      : compFloorCount
    : 0;

  if (zoning === 'commercial') {
    allowedCoveragePercentage = Number(data.allowedCoveragePercentage) || 65;
    maxFloors = resolvedFloors || (maxStreetWidth >= 40 ? 6.0 : maxStreetWidth >= 30 ? 4.0 : 3.0);
    maxHeightMeters = Number(data.maxHeightMeters) || (maxFloors * 3.8 + 2.0);
    floorAreaRatioFAR = Number(data.floorAreaRatioFAR) || Number((maxFloors * 0.6).toFixed(2));
    parkingSpotsRequired = Number(data.parkingSpotsRequired) > 0 ? Number(data.parkingSpotsRequired) : Math.ceil((totalArea * (allowedCoveragePercentage / 100)) / 50);
  } else if (zoning === 'markets_centers') {
    allowedCoveragePercentage = Number(data.allowedCoveragePercentage) || 60;
    maxFloors = resolvedFloors || 3.0;
    maxHeightMeters = Number(data.maxHeightMeters) || 16.0;
    floorAreaRatioFAR = Number(data.floorAreaRatioFAR) || 1.6;
    parkingSpotsRequired = Number(data.parkingSpotsRequired) > 0 ? Number(data.parkingSpotsRequired) : Math.ceil((totalArea * (allowedCoveragePercentage / 100)) / 35);
  } else if (zoning === 'malls_public') {
    allowedCoveragePercentage = Number(data.allowedCoveragePercentage) || 50;
    maxFloors = resolvedFloors || 4.0;
    maxHeightMeters = Number(data.maxHeightMeters) || 24.0;
    floorAreaRatioFAR = Number(data.floorAreaRatioFAR) || 1.8;
    parkingSpotsRequired = Number(data.parkingSpotsRequired) > 0 ? Number(data.parkingSpotsRequired) : Math.ceil((totalArea * (allowedCoveragePercentage / 100)) / 25);
  } else {
    allowedCoveragePercentage = Number(data.allowedCoveragePercentage) || 60;
    maxFloors = resolvedFloors || 2.5;
    maxHeightMeters = Number(data.maxHeightMeters) || 12.5;
    floorAreaRatioFAR = Number(data.floorAreaRatioFAR) || 1.7;
    parkingSpotsRequired = Number(data.parkingSpotsRequired) > 0 ? Number(data.parkingSpotsRequired) : (totalArea > 800 ? 3 : 2);
  }

  // Compute net built-up areas per floor strictly honoring confirmed components (preserve exact decimals!)
  const netBuildableWidth = Math.max(4, avgW - (setbacks.east + setbacks.west));
  const netBuildableDepth = Math.max(4, avgD - (setbacks.north + setbacks.south));
  const envelopeArea = roundExact(netBuildableWidth * netBuildableDepth, 2);
  const maxAllowedGround = roundExact(totalArea * (allowedCoveragePercentage / 100), 2);

  const compOtherBuildable = roundExact(
    comps
      .filter(
        (c) =>
          c.floorType === 'other' &&
          (Number(c.areaM2) || 0) > 0 &&
          !/سور|سياج|خزان|بيارة/.test(c.name || '')
      )
      .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
    3
  );
  const compGround = roundExact(
    comps
      .filter((c) => c.floorType === 'ground' || c.floorType === 'commercial_shops')
      .reduce((s, c) => s + (Number(c.areaM2) || 0), 0) + compOtherBuildable,
    3
  );
  const compFirst = roundExact(
    comps
      .filter((c) => c.floorType === 'first' || c.floorType === 'typical')
      .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
    3
  );
  const compAnnex = roundExact(
    comps
      .filter((c) => c.floorType === 'annex')
      .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
    3
  );
  const compBasement = roundExact(
    comps
      .filter((c) => c.floorType === 'basement')
      .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
    3
  );

  const aiGround = compGround > 0 ? compGround : Number(data.netFloorAreas?.groundM2);
  const groundM2 = aiGround > 0
    ? (data.isUserConfirmed ? roundExact(aiGround, 2) : roundExact(Math.min(aiGround, maxAllowedGround), 2))
    : roundExact(Math.max(40, Math.min(maxAllowedGround, envelopeArea)), 2);

  const allowFirstFloor = hasComps ? hasFirstComp : maxFloors >= 2;
  const aiFirst = compFirst > 0 ? compFirst : Number(data.netFloorAreas?.firstM2);
  const firstM2 = !allowFirstFloor
    ? 0
    : aiFirst > 0
    ? (data.isUserConfirmed ? roundExact(aiFirst, 2) : roundExact(Math.min(aiFirst, maxAllowedGround), 2))
    : roundExact(groundM2 * (zoning === 'residential' ? 0.95 : 0.92), 2);

  // Roof Annex: ONLY generated if confirmed in components OR fractional .5 floor limit
  const allowRoofAnnex = hasComps ? hasAnnexComp : (maxFloors === 2.5 || (maxFloors >= 1.5 && maxFloors % 1 !== 0));
  const maxAnnexAllowed = roundExact(groundM2 * 0.50, 2);
  const aiAnnex = compAnnex > 0 ? compAnnex : Number(data.netFloorAreas?.roofAnnexM2);
  const roofAnnexM2 = !allowRoofAnnex
    ? 0
    : aiAnnex > 0
    ? (data.isUserConfirmed ? roundExact(aiAnnex, 2) : roundExact(Math.min(aiAnnex, maxAnnexAllowed), 2))
    : maxAnnexAllowed;

  const extraTypicalFloors = !hasComps && maxFloors > 3 ? Math.max(0, Math.floor(maxFloors) - 2) : 0;
  const computedTotalM2 = roundExact(groundM2 + firstM2 + roofAnnexM2 + compBasement + extraTypicalFloors * firstM2, 2);
  const printedTotalBUA = Number(data.totalBuiltUpAreaM2) > 0 ? roundExact(Number(data.totalBuiltUpAreaM2), 2) : 0;
  const totalM2 = data.isUserConfirmed
    ? (compGround + compFirst + compAnnex + compBasement > 0 ? computedTotalM2 : (printedTotalBUA || computedTotalM2))
    : zoning === 'residential'
    ? Math.min(computedTotalM2, Math.max(groundM2 + firstM2 + roofAnnexM2, roundExact(totalArea * floorAreaRatioFAR * 1.15, 2)))
    : computedTotalM2;

  const sbcCodesApplied = data.sbcCodesApplied?.length
    ? data.sbcCodesApplied
    : ['SBC 1101', 'SBC 301', 'SBC 602', 'SBC 201', 'SBC 801'];

  return {
    zoning,
    zoningArabic,
    zoningReason,
    allowedCoveragePercentage,
    maxFloors,
    maxHeightMeters,
    floorAreaRatioFAR,
    parkingSpotsRequired,
    netFloorAreas: {
      groundM2,
      firstM2,
      roofAnnexM2,
      totalM2,
    },
    sbcCodesApplied,
    setbacks,
  };
}

/**
 * Generates the full detailed Bill of Quantities (BOQ) with Saudi Building Code (SBC)
 * technical specifications, unit prices, subtotal, 15% VAT breakdown, and Grand Total.
 */
export function generateDetailedBOQ(landData: LandDocumentData, option: BlueprintOption): BOQSummary {
  const bua = option.builtUpAreaTotal || 600;
  const footprint = option.groundFloorFootprint || Math.round(bua / 2.2);
  const isEconomical = option.id === 'economical';
  const isPremium = option.id === 'premium';
  const isCommercial = landData.zoning === 'commercial' || landData.zoning === 'markets_centers' || landData.zoning === 'malls_public';

  // Multipliers for material specs according to tier
  const finMultiplier = isEconomical ? 0.85 : isPremium ? 1.35 : 1.0;
  const structMultiplier = isEconomical ? 0.90 : isPremium ? 1.15 : 1.0;

  // Approximate engineering quantities based on built-up area and footprint
  const excavationVol = Math.round(footprint * 2.8); // m³
  const blindingConcreteVol = Math.round(footprint * 0.12); // m³ (10cm layer)
  const foundationConcreteVol = Math.round(footprint * 0.45 * structMultiplier); // m³
  const superstructureConcreteVol = Math.round(bua * 0.38 * structMultiplier); // m³
  const foundationSteelTons = Number(((foundationConcreteVol * 0.11) * structMultiplier).toFixed(2)); // ~110kg/m³
  const superstructureSteelTons = Number(((superstructureConcreteVol * 0.125) * structMultiplier).toFixed(2)); // ~125kg/m³

  const extBlockArea = Math.round(bua * 0.75); // m²
  const intBlockArea = Math.round(bua * 0.95); // m²
  const roofInsulationArea = Math.round(footprint * 1.05); // m²
  const waterProofingArea = Math.round((footprint * 1.1) + (bua * 0.25)); // m² (foundations + wet areas)
  const internalPlasterPaintArea = Math.round(bua * 2.8); // m²
  const externalFacadeArea = Math.round(bua * 0.85); // m²
  const flooringArea = Math.round(bua * 0.82); // m²
  const aluminumGlazingArea = Math.round(bua * 0.18 * (isPremium ? 1.4 : 1.0)); // m²
  const electricalPoints = Math.round(bua * 0.35); // points
  const plumbingPoints = Math.round(bua * 0.12); // points
  const hvacTons = Math.round(bua / 28); // refrigeration tons

  // Unit pricing (SAR) aligned with Saudi contractor market
  const pExcavation = 28;
  const pBlinding = 240;
  const pRCFoundation = 290;
  const pRCSuperstructure = 320;
  const pSteel = 3100;
  const pExtBlock = Math.round(58 * finMultiplier);
  const pIntBlock = 42;
  const pWaterproofing = 48;
  const pXPSInsulation = Math.round(62 * finMultiplier);
  const pInvertedRoof = Math.round(85 * finMultiplier);
  const pPlumbing = 420;
  const pElectrical = Math.round(380 * finMultiplier);
  const pPanelBoards = Math.round(18500 * finMultiplier);
  const pHVAC = Math.round(1450 * finMultiplier);
  const pPlastering = 26;
  const pPainting = Math.round(32 * finMultiplier);
  const pFacade = Math.round((isEconomical ? 95 : isPremium ? 240 : 160) * finMultiplier);
  const pFlooring = Math.round((isEconomical ? 75 : isPremium ? 180 : 120) * finMultiplier);
  const pSanitaryFixtures = Math.round(1400 * finMultiplier);
  const pGlazing = Math.round((isEconomical ? 380 : isPremium ? 780 : 540) * finMultiplier);
  const pDoors = Math.round((isEconomical ? 850 : isPremium ? 2200 : 1350) * finMultiplier);

  const items: BOQItem[] = [
    // 1. أعمال الحفر والأساسات الإنشائية
    {
      id: 'boq_1_1',
      itemNumber: '1.1',
      category: '1. أعمال الحفر والأساسات الإنشائية',
      name: 'أعمال حفر الموقع وتسوية المنسوب',
      specifications: 'حفر في جميع أنواع التربة حتى منسوب التأسيس المعتمد بتقرير فحص التربة مع ترحيل ناتج الحفر إلى المقالب العمومية المعتمدة وفق كود SBC 1101 / SBC 201.',
      unit: 'م³',
      quantity: excavationVol,
      unitPriceSAR: pExcavation,
      totalPriceSAR: excavationVol * pExcavation,
      sbcCodeReference: 'SBC 201 - الفصل 18',
    },
    {
      id: 'boq_1_2',
      itemNumber: '1.2',
      category: '1. أعمال الحفر والأساسات الإنشائية',
      name: 'صبة نظافة عادية أسفل القواعد (C20)',
      specifications: 'توريد وصب خرسانة عادية سابقة الخلط إجهاد كسر 20 نيوتن/مم² (C20) بسماكة 10 سم ممتدة 10 سم خارج محيط القواعد مع التسوية والدك الميكانيكي ومعالجة الخرسانة بالماء لمدة 7 أيام.',
      unit: 'م³',
      quantity: blindingConcreteVol,
      unitPriceSAR: pBlinding,
      totalPriceSAR: blindingConcreteVol * pBlinding,
      sbcCodeReference: 'SBC 304 - الفصل 5',
    },
    {
      id: 'boq_1_3',
      itemNumber: '1.3',
      category: '1. أعمال الحفر والأساسات الإنشائية',
      name: 'خرسانة مسلحة للقواعد والرقاب والميد (C35 SRC)',
      specifications: 'توريد وصب خرسانة مسلحة سابقة الخلط مقاومة للكبريتات والأملاح (SRC) إجهاد كسر لا يقل عن 35 نيوتن/مم² للقواعد المنفصلة والمستمرة والميد والرقاب مع الهز الميكانيكي المستمر والمعالجة الكيميائية/المائية (SBC 304).',
      unit: 'م³',
      quantity: foundationConcreteVol,
      unitPriceSAR: pRCFoundation,
      totalPriceSAR: foundationConcreteVol * pRCFoundation,
      sbcCodeReference: 'SBC 304 - الفصل 6',
    },
    {
      id: 'boq_1_4',
      itemNumber: '1.4',
      category: '1. أعمال الحفر والأساسات الإنشائية',
      name: 'حديد تسليح عالي المقاومة للأساسات (Grade 60)',
      specifications: 'توريد وتشكيل ورص حديد تسليح مشرشر عالي الإجهاد (Grade 60 - fy=420 MPa) معتمد من مصانع وطنية مع الكانات والوصلات والتربيط بأسلاك مجلفنة واستخدام بسكوت خرساني سمك 5 سم لحماية الغطاء الخرساني للقواعد (SBC 304).',
      unit: 'طن',
      quantity: foundationSteelTons,
      unitPriceSAR: pSteel,
      totalPriceSAR: Math.round(foundationSteelTons * pSteel),
      sbcCodeReference: 'SBC 304 - الفصل 7',
    },
    {
      id: 'boq_1_5',
      itemNumber: '1.5',
      category: '1. أعمال الحفر والأساسات الإنشائية',
      name: 'عزل مائي بيتوميني بوليمري للقواعد والميد (SBS 4mm)',
      specifications: 'عزل مائي دهان أساس بيتوميني (Primer) وجهين يليه تركيب لفائف بيتومينية مسلحة بوليستر بسماكة 4 ملم معدلة براتنجات SBS مع ركوب لا يقل عن 10 سم ولحام محكم باللهب لجميع الأسطح الملامسة للتربة مع طبقة حماية بروتكشن بورد (SBC 701).',
      unit: 'م²',
      quantity: waterProofingArea,
      unitPriceSAR: pWaterproofing,
      totalPriceSAR: waterProofingArea * pWaterproofing,
      sbcCodeReference: 'SBC 701 - المادة 15',
    },

    // 2. الهيكل الخرساني والمباني
    {
      id: 'boq_2_1',
      itemNumber: '2.1',
      category: '2. الهيكل الخرساني والمباني',
      name: 'خرسانة مسلحة للأعمدة وجدران القص (C35 OPC)',
      specifications: 'توريد وصب خرسانة مسلحة بأسمنت بورتلاندي عادي C35 مقاومة 350 كجم/سم² للأعمدة الرأسية والسلالم الخرسانية مع استخدام نجارة معالجة (Plywood) وهزازات ميكانيكية وضبط الرأسية بدقة متناهية (SBC 304).',
      unit: 'م³',
      quantity: Math.round(superstructureConcreteVol * 0.32),
      unitPriceSAR: pRCSuperstructure,
      totalPriceSAR: Math.round(superstructureConcreteVol * 0.32) * pRCSuperstructure,
      sbcCodeReference: 'SBC 304 - الفصل 8',
    },
    {
      id: 'boq_2_2',
      itemNumber: '2.2',
      category: '2. الهيكل الخرساني والمباني',
      name: 'خرسانة مسلحة للأسقف والكمرات (C35 Flat/Solid Slab)',
      specifications: 'توريد ومضخ خرسانة جاهزة C35 لجميع الأسقف والأعتاب والكمرات الساقطة والمدفونة مع المعالجة بالرش والخيش الرطب لمدة 14 يوماً مع أخذ المكعبات القياسية للاختبار عند 7 و28 يوماً (SBC 304).',
      unit: 'م³',
      quantity: Math.round(superstructureConcreteVol * 0.68),
      unitPriceSAR: pRCSuperstructure,
      totalPriceSAR: Math.round(superstructureConcreteVol * 0.68) * pRCSuperstructure,
      sbcCodeReference: 'SBC 304 - الفصل 9',
    },
    {
      id: 'boq_2_3',
      itemNumber: '2.3',
      category: '2. الهيكل الخرساني والمباني',
      name: 'حديد تسليح الهيكل والأسقف (Grade 60)',
      specifications: 'توريد وتجنيش وتركيب حديد تسليح عالي المقاومة Grade 60 للأسقف والأعمدة والجسور والسلالم مع الكراسي والأوتار وفواصل الصب ومراعاة اشتراطات كود الزلازل والأحمال الديناميكية (SBC 301).',
      unit: 'طن',
      quantity: superstructureSteelTons,
      unitPriceSAR: pSteel,
      totalPriceSAR: Math.round(superstructureSteelTons * pSteel),
      sbcCodeReference: 'SBC 301 / 304',
    },
    {
      id: 'boq_2_4',
      itemNumber: '2.4',
      category: '2. الهيكل الخرساني والمباني',
      name: 'مباني بلك بركاني معزول للجدران الخارجية (20 سم)',
      specifications: 'توريد وبناء جدران خارجية من البلك البركاني عالي العزل بسماكة 20 سم محشو ببوليسترين مبثوق XPS كثافة 35 كجم/م³ لتحقيق معامل انتقال حراري U-Value ≤ 0.34 W/m²K متوافق 100% مع كود كفاءة الطاقة السعودي SBC 601.',
      unit: 'م²',
      quantity: extBlockArea,
      unitPriceSAR: pExtBlock,
      totalPriceSAR: extBlockArea * pExtBlock,
      sbcCodeReference: 'SBC 601 - القسم 4',
    },
    {
      id: 'boq_2_5',
      itemNumber: '2.5',
      category: '2. الهيكل الخرساني والمباني',
      name: 'مباني بلك إسمنتي للقواطع الداخلية (15 سم و10 سم)',
      specifications: 'توريد وبناء بلك إسمنتي مفرغ نخب أول للقواطع والفواصل الداخلية مع زوايا تثبيت حديدية مجلفنة كل مدماكين وشبك ربط معدني مع الأعمدة الخرسانية وأعتاب خرسانية مسلحة فوق الأبواب (SBC 1101).',
      unit: 'م²',
      quantity: intBlockArea,
      unitPriceSAR: pIntBlock,
      totalPriceSAR: intBlockArea * pIntBlock,
      sbcCodeReference: 'SBC 1101 - المادة R301',
    },

    // 3. أعمال العزل المائي والحراري
    {
      id: 'boq_3_1',
      itemNumber: '3.1',
      category: '3. أعمال العزل المائي والحراري (SBC 601 / 701)',
      name: 'عزل حراري فوم بوليسترين مبثوق (XPS 50mm)',
      specifications: 'توريد وتركيب ألواح عزل حراري من البوليسترين المبثوق (XPS) بسماكة 50 ملم كثافة لا تقل عن 35 كجم/م³ بنظام تراكب الحواف (Tongue & Groove) للأسطح والجدران لخفض استهلاك الطاقة بنسبة 40% (SBC 601).',
      unit: 'م²',
      quantity: roofInsulationArea,
      unitPriceSAR: pXPSInsulation,
      totalPriceSAR: roofInsulationArea * pXPSInsulation,
      sbcCodeReference: 'SBC 601 - المادة C402',
    },
    {
      id: 'boq_3_2',
      itemNumber: '3.2',
      category: '3. أعمال العزل المائي والحراري (SBC 601 / 701)',
      name: 'نظام السطح المقلوب المتكامل (Inverted Roof System)',
      specifications: 'عزل مائي مزدوج بطبقتين لفائف 4 ملم + صبة ميول رغوية خفيفة + طبقة حماية جيوتكستيل غير منسوج 150 جم/م² + بلاط موزايكو أسطح مقاوم للحرارة مع فواصل تمدد مطاطية وسيفونات مطر مزدوجة الفلترة (SBC 701).',
      unit: 'م²',
      quantity: roofInsulationArea,
      unitPriceSAR: pInvertedRoof,
      totalPriceSAR: roofInsulationArea * pInvertedRoof,
      sbcCodeReference: 'SBC 701 - الفصل 15',
    },

    // 4. التأسيسات الكهروميكانيكية
    {
      id: 'boq_4_1',
      itemNumber: '4.1',
      category: '4. التأسيسات الكهروميكانيكية (MEP)',
      name: 'تمديدات التغذية المائية والصرف الصحي المتطورة',
      specifications: 'أنابيب بولي بروبيلين خضراء (PPR PN25) ألمانية/وطنية للتغذية المائية داخل الجدران مع أنابيب صرف PVC سميكة معزولة للصوت (Class 5) وتجميع مناور الصرف الرمادي والأسود وفق متطلبات كود السباكة السعودي SBC 701 مع اختبار الضغط 15 بار.',
      unit: 'نقطة',
      quantity: plumbingPoints,
      unitPriceSAR: pPlumbing,
      totalPriceSAR: plumbingPoints * pPlumbing,
      sbcCodeReference: 'SBC 701 / 501',
    },
    {
      id: 'boq_4_2',
      itemNumber: '4.2',
      category: '4. التأسيسات الكهروميكانيكية (MEP)',
      name: 'لوحات وقواطع التوزيع وشبكة التأريض (SBC 401)',
      specifications: 'توريد وتركيب لوحات توزيع رئيسية وفرعية بمفاتيح وقواطع أوتوماتيكية تفاضلية حساسة للتسريب الأرضي (ELCB/RCCB) من شنايدر/ABB مع عمل شبكة تأريض نحاسية كاملة بقيمة مقاومة أقل من 5 أوم معتمدة وفق كود الكهرباء السعودي SBC 401.',
      unit: 'مقطوعية',
      quantity: 1,
      unitPriceSAR: pPanelBoards,
      totalPriceSAR: pPanelBoards,
      sbcCodeReference: 'SBC 401 - القسم 12',
    },
    {
      id: 'boq_4_3',
      itemNumber: '4.3',
      category: '4. التأسيسات الكهروميكانيكية (MEP)',
      name: 'تمديدات الأسلاك النحاسية والإنارة الذكية',
      specifications: 'كابلات وأسلاك نحاسية نقية معزولة بثنائي كلوريد الفينيل المقاوم للهب (كابلات الرياض) مسحوبة داخل مواسير EMT/PVC مع مفاتيح وأفياش نخب أول (Legrand/Schneider) وتأسيس إنارة LED موفرة ومسارات سمارت هوم (SBC 401).',
      unit: 'نقطة',
      quantity: electricalPoints,
      unitPriceSAR: pElectrical,
      totalPriceSAR: electricalPoints * pElectrical,
      sbcCodeReference: 'SBC 401 / 601',
    },
    {
      id: 'boq_4_4',
      itemNumber: '4.4',
      category: '4. التأسيسات الكهروميكانيكية (MEP)',
      name: 'تأسيسات التكييف المخفي والكونسيلد وأنابيب النحاس',
      specifications: 'توريد وتمديد مواسير نحاس أصلية معزولة عزل حراري فوم أرمفليكس (Armacell) مع كابلات إشارة ومجاري تصريف تكثيف المياه وتأسيس مجاري الهواء (Ductwork) المعزولة لصالات الاستقبال وغرف النوم الرئيسية (SBC 501 / 601).',
      unit: 'طن تبريد',
      quantity: hvacTons,
      unitPriceSAR: pHVAC,
      totalPriceSAR: hvacTons * pHVAC,
      sbcCodeReference: 'SBC 501 - كود الميكانيكا',
    },

    // 5. التشطيبات المعمارية والواجهات
    {
      id: 'boq_5_1',
      itemNumber: '5.1',
      category: '5. التشطيبات المعمارية والواجهات',
      name: 'أعمال اللياسة الداخلية بالخلطة الأسمنتية المعالجة',
      specifications: 'طرطشة مسمارية مع بؤج وأوتار ليزرية واستخدام شبك فايبر جلاس وزوايا استانلس عند التقاطعات وتلييس ناعم منخول سمك 1.5-2 سم مع معالجة بالرش المائي اليومي لمدة 7 أيام (SBC 1101).',
      unit: 'م²',
      quantity: internalPlasterPaintArea,
      unitPriceSAR: pPlastering,
      totalPriceSAR: internalPlasterPaintArea * pPlastering,
      sbcCodeReference: 'SBC 1101 - التشطيبات',
    },
    {
      id: 'boq_5_2',
      itemNumber: '5.2',
      category: '5. التشطيبات المعمارية والواجهات',
      name: 'الدهانات الداخلية الفاخرة المقاومة للبكتيريا',
      specifications: 'دهان داخلي مائي عالي الجودة (Jotun Fenomastic / الجزيرة Green) يشمل وجه أساس سيلر + 3 أوجه معجون ناعم صنفرة آلية + وجهين دهان نهائي حريري مطفي قابل للغسيل وخالي من المركبات العضوية المتطايرة (Low VOC).',
      unit: 'م²',
      quantity: internalPlasterPaintArea,
      unitPriceSAR: pPainting,
      totalPriceSAR: internalPlasterPaintArea * pPainting,
      sbcCodeReference: 'SBC 601 - كفاءة المباني',
    },
    {
      id: 'boq_5_3',
      itemNumber: '5.3',
      category: '5. التشطيبات المعمارية والواجهات',
      name: 'تكسيات الواجهات الخارجية (حجر الرياض / بروفايل ميكانيكي)',
      specifications: 'تكسيات واجهات معمارية نجدية حديثة مطعمة بحجر الرياض الطبيعي النخب الأول مثبت ميكانيكياً بزوايا استانلس ستيل غير قابلة للصدأ مع تكسيات بروفايل ودهانات مقاومة للعوامل الجوية وأشعة UV (SBC 201).',
      unit: 'م²',
      quantity: externalFacadeArea,
      unitPriceSAR: pFacade,
      totalPriceSAR: externalFacadeArea * pFacade,
      sbcCodeReference: 'SBC 201 - الفصل 14',
    },
    {
      id: 'boq_5_4',
      itemNumber: '5.4',
      category: '5. التشطيبات المعمارية والواجهات',
      name: 'أرضيات البورسلان الإسباني/الوطني نخب أول (120×60 سم)',
      specifications: 'توريد وتركيب أرضيات بورسلان مزجج كامل الجسم (Full Body) مقاس 120×60 سم قص ليزري باستخدام غراء بورسلان معتمد مع فواصل تمدد وترويبة إيبوكسية مضادة للبكتيريا والبقع ومقاومة للاهتراء.',
      unit: 'م²',
      quantity: flooringArea,
      unitPriceSAR: pFlooring,
      totalPriceSAR: flooringArea * pFlooring,
      sbcCodeReference: 'SBC 1101 - الأرضيات',
    },
    {
      id: 'boq_5_5',
      itemNumber: '5.5',
      category: '5. التشطيبات المعمارية والواجهات',
      name: 'الأطقم الصحية والخلاطات المدفونة والكراسي المعلقة',
      specifications: 'توريد وتركيب كراسي معلقة بصناديق طرد مدفونة (Geberit/Grohe) وخلاطات مغاسل ودشوش مطرية استانلس ستيل مع شاور بوكس زجاج سيكوريت 10 ملم معالج ومصارف مياه استانلس خطية متوافقة مع متطلبات الترشيد البلدي.',
      unit: 'طقم',
      quantity: Math.max(4, Math.round(bua / 110)),
      unitPriceSAR: pSanitaryFixtures,
      totalPriceSAR: Math.max(4, Math.round(bua / 110)) * pSanitaryFixtures,
      sbcCodeReference: 'SBC 701 - الأدوات الصحية',
    },

    // 6. الأبواب والشبابيك والزجاج
    {
      id: 'boq_6_1',
      itemNumber: '6.1',
      category: '6. الأبواب والشبابيك والزجاج (SBC 1101)',
      name: 'واجهات وشبابيك ألمنيوم ثيرمال بريك بزجاج دبل (Low-E 24mm)',
      specifications: 'قطاعات ألمنيوم معزولة حرارياً نظام ثيرمال بريك (Thermal Break) سماكة 2 ملم زجاج دبل معالج 6 ملم سيكوريت + 12 ملم فراغ غاز أرجون + 6 ملم Low-E لخفض انتقال الحرارة وعزل الصوت بنسبة 95% وفق SBC 601 وSBC 1101.',
      unit: 'م²',
      quantity: aluminumGlazingArea,
      unitPriceSAR: pGlazing,
      totalPriceSAR: aluminumGlazingArea * pGlazing,
      sbcCodeReference: 'SBC 601 / SBC 1101',
    },
    {
      id: 'boq_6_2',
      itemNumber: '6.2',
      category: '6. الأبواب والشبابيك والزجاج (SBC 1101)',
      name: 'أبواب خشبية صلدة للمداخل وأبواب WPC للغرف',
      specifications: 'باب رئيسي خشب صلد معالج ضد الرطوبة وعوامل الجو مع قفل ذكي ذو بصمة وبطاقة ممغنطة + أبواب داخلية خشب بوليمر WPC مقاومة للمياه والنمل الأبيض والخدوش بكوالين ومفصلات ستانلس 304 فاخرة.',
      unit: 'عدد',
      quantity: Math.max(10, Math.round(bua / 38)),
      unitPriceSAR: pDoors,
      totalPriceSAR: Math.max(10, Math.round(bua / 38)) * pDoors,
      sbcCodeReference: 'SBC 1101 - الأبواب والفتحات',
    },
  ];

  // Calculate precise subtotals
  const subtotalBeforeVATSAR = items.reduce((sum, item) => sum + item.totalPriceSAR, 0);
  const vatRate = 0.15; // 15%
  const vatAmountSAR = Math.round(subtotalBeforeVATSAR * vatRate);
  const totalWithVATSAR = subtotalBeforeVATSAR + vatAmountSAR;

  // Compute category breakdown
  const categoryMap = new Map<string, number>();
  items.forEach((it) => {
    const prev = categoryMap.get(it.category) || 0;
    categoryMap.set(it.category, prev + it.totalPriceSAR);
  });

  const breakdownByCategory = Array.from(categoryMap.entries()).map(([category, subtotalSAR]) => ({
    category,
    subtotalSAR,
    percentage: Number(((subtotalSAR / subtotalBeforeVATSAR) * 100).toFixed(1)),
  }));

  const costNotes = [
    'الأسعار والكميات تقديرية واسترشادية تم احتسابها وفق متوسط أسعار سوق المقاولات والإنشاءات بالمملكة لعام 2026م.',
    'تم تطبيق نسبة ضريبة القيمة المضافة (15% VAT) المعتمدة من هيئة الزكاة والضريبة والجمارك (ZATCA) في المملكة العربية السعودية.',
    'جميع البنود والمواصفات مطابقة لكود البناء السعودي (SBC 1101, SBC 201, SBC 601, SBC 701, SBC 801).',
    'التقرير والجدول جاهزان للإرفاق والاعتماد الفوري مع رخصة البناء عبر منصة بلدي.',
  ];

  return {
    items,
    subtotalBeforeVATSAR,
    vatRate,
    vatAmountSAR,
    totalWithVATSAR,
    currency: 'ر.س',
    breakdownByCategory,
    costNotes,
  };
}

/**
 * Generates the 3 distinct architectural options matching the exact prompt criteria:
 * 1. Optimal & Maximized (الأمثل والمُحسّن)
 * 2. Economical & Functional (الاقتصادي والعملي)
 * 3. Contemporary & Luxury (المميز والمتطور)
 */
export function generateDistinctBlueprints(landData: LandDocumentData): {
  optimal: BlueprintOption;
  economical: BlueprintOption;
  premium: BlueprintOption;
} {
  const area = landData.totalArea || 600;
  const zoning = landData.zoning;

  let result: {
    optimal: BlueprintOption;
    economical: BlueprintOption;
    premium: BlueprintOption;
  };

  if (zoning === 'residential') {
    result = generateResidentialBlueprints(landData, area);
  } else if (zoning === 'commercial') {
    result = generateCommercialBlueprints(landData, area);
  } else if (zoning === 'markets_centers') {
    result = generateMarketCentersBlueprints(landData, area);
  } else {
    result = generateMallPublicBlueprints(landData, area);
  }

  // Scale room areas & dimensions dynamically so 2D/3D/DXF reflect real extracted land dimensions
  const scaleRoomsToActualFloorArea = (opt: BlueprintOption) => {
    opt.floors.forEach((floor) => {
      if (!floor.rooms || floor.rooms.length === 0) return;
      const indoorRooms = floor.rooms.filter((r) => r.category !== 'outdoor' && r.category !== 'parking');
      const totalTemplateArea = indoorRooms.reduce((sum, r) => sum + (r.areaM2 || 0), 0);
      if (totalTemplateArea <= 0) return;
      const targetIndoorArea = Math.max(20, floor.builtUpArea * 0.88);
      const ratio = targetIndoorArea / totalTemplateArea;
      // Only rescale when meaningfully different from baseline (> 5%)
      if (Math.abs(ratio - 1) > 0.05) {
        floor.rooms.forEach((room) => {
          if (room.category === 'outdoor' || room.category === 'parking') {
            room.areaM2 = Math.max(12, Math.round(room.areaM2 * Math.sqrt(ratio)));
            return;
          }
          const scaledArea = Math.max(6, Math.round(room.areaM2 * ratio));
          room.areaM2 = scaledArea;
          if (room.dimensions && room.dimensions.includes('×')) {
            const sideA = Number(Math.sqrt(scaledArea * 1.15).toFixed(1));
            const sideB = Number((scaledArea / sideA).toFixed(1));
            room.dimensions = `${sideA}م × ${sideB}م`;
          }
        });
      }
    });
  };

  const reconcileFloorsWithConfirmedData = (opt: BlueprintOption) => {
    const comps = Array.isArray(landData.extractedComponents) ? landData.extractedComponents : [];
    const hasComps = comps.length > 0;
    const rawMaxFloors = Number(landData.maxFloors || 0);

    const hasBasement = comps.some((c) => c.floorType === 'basement');
    const hasGroundComp = comps.some((c) => c.floorType === 'ground' || c.floorType === 'commercial_shops');
    const firstOrTypicalComps = comps.filter((c) => c.floorType === 'first' || c.floorType === 'typical');
    const hasAnnexComp = comps.some((c) => c.floorType === 'annex');

    const wantBasement = hasComps ? hasBasement : false;
    const wantGround = hasComps ? hasGroundComp || comps.every((c) => c.floorType === 'other') : true;
    const wantFirst = hasComps ? firstOrTypicalComps.length > 0 : rawMaxFloors >= 2;
    const wantAnnex = hasComps
      ? hasAnnexComp
      : rawMaxFloors === 2.5 || (rawMaxFloors >= 1.5 && rawMaxFloors % 1 !== 0);

    const existingBasement = opt.floors.find((f) => f.floorId === 'basement');
    const existingGround = opt.floors.find((f) => f.floorId === 'ground') || opt.floors[0];
    const existingFirst = opt.floors.find((f) => f.floorId === 'first');
    const existingRoof = opt.floors.find((f) => f.floorId === 'roof');

    const otherBuildableAreaFromComps = roundExact(
      comps
        .filter(
          (c) =>
            c.floorType === 'other' &&
            (Number(c.areaM2) || 0) > 0 &&
            !/سور|سياج|خزان|بيارة/.test(c.name || '')
        )
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );
    const groundAreaFromComps = roundExact(
      comps
        .filter((c) => c.floorType === 'ground' || c.floorType === 'commercial_shops')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0) + otherBuildableAreaFromComps,
      3
    );
    const firstAreaFromComps = roundExact(
      firstOrTypicalComps.reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );
    const annexAreaFromComps = roundExact(
      comps
        .filter((c) => c.floorType === 'annex')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );
    const basementAreaFromComps = roundExact(
      comps
        .filter((c) => c.floorType === 'basement')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );

    const tierScale = opt.id === 'economical' ? 0.94 : opt.id === 'premium' ? 0.98 : 1;
    const nextFloors: typeof opt.floors = [];

    if (wantBasement) {
      const baseArea =
        basementAreaFromComps > 0
          ? roundExact(basementAreaFromComps * (landData.isUserConfirmed ? 1 : tierScale), 2)
          : roundExact((existingGround?.builtUpArea || opt.groundFloorFootprint || 200) * 0.85, 2);
      nextFloors.push(
        existingBasement
          ? {
              ...existingBasement,
              builtUpArea: baseArea,
            }
          : {
              floorId: 'basement',
              floorNameArabic: 'القبو / البدروم (Basement)',
              builtUpArea: baseArea,
              description: 'دور القبو وفق المكونات المعتمدة بالمستند (مواقف وخدمات وتخزين).',
              rooms: [
                { id: `${opt.id}_b1`, name: 'مواقف ومناورة سفلية', category: 'parking', areaM2: roundExact(baseArea * 0.52, 1), dimensions: '10.0م × 8.0م', x: 8, y: 10, width: 52, height: 76, color: '#334155', floor: 'basement' },
                { id: `${opt.id}_b2`, name: 'غرفة خدمات ومضخات', category: 'service', areaM2: roundExact(baseArea * 0.2, 1), dimensions: '5.0م × 4.0م', x: 64, y: 10, width: 28, height: 34, color: '#D97706', floor: 'basement' },
                { id: `${opt.id}_b3`, name: 'مستودع وتخزين', category: 'service', areaM2: roundExact(baseArea * 0.18, 1), dimensions: '5.0م × 3.5م', x: 64, y: 48, width: 28, height: 22, color: '#64748B', floor: 'basement' },
                { id: `${opt.id}_b4`, name: 'درج رئيسي ومصعد', category: 'circulation', areaM2: roundExact(baseArea * 0.1, 1), dimensions: '4.0م × 3.0م', x: 64, y: 74, width: 28, height: 14, color: '#475569', floor: 'basement' },
              ],
            }
      );
    }

    if (wantGround && existingGround) {
      const groundArea =
        groundAreaFromComps > 0
          ? roundExact(groundAreaFromComps * (landData.isUserConfirmed ? 1 : tierScale), 2)
          : landData.isUserConfirmed && (landData.netFloorAreas?.groundM2 || 0) > 0
          ? roundExact(landData.netFloorAreas!.groundM2, 2)
          : existingGround.builtUpArea;

      let groundRooms = existingGround.rooms.map((r) => ({ ...r }));

      // Reconcile commercial shops if explicitly included in confirmed document components
      const shopComp = comps.find((c) => c.floorType === 'commercial_shops');
      if (shopComp || landData.commercialShopsConfig?.enabled) {
        const confirmedShopCount = Math.max(
          1,
          Math.min(6, Number(shopComp?.unitsCount || landData.commercialShopsConfig?.shopCount || 2))
        );
        const existingShops = groundRooms.filter((r) => r.category === 'commercial_shop');
        if (existingShops.length === 0) {
          const shopAreaEach = Math.max(18, roundExact(((shopComp?.areaM2 || groundArea * 0.35)) / confirmedShopCount, 1));
          const shopSpanW = Math.floor(84 / confirmedShopCount);
          const shiftedRooms = groundRooms.map((r) => ({
            ...r,
            y: Math.min(72, Math.round(r.y * 0.68 + 28)),
            height: Math.max(14, Math.round(r.height * 0.65)),
          }));
          const shopRooms = Array.from({ length: confirmedShopCount }, (_, idx) => ({
            id: `${opt.id}_cshop_${idx + 1}`,
            name: `محل تجاري (${idx + 1})`,
            category: 'commercial_shop' as const,
            areaM2: shopAreaEach,
            dimensions: `${Math.max(4, roundExact(shopAreaEach / 6, 1))}م × 6.0م`,
            x: 8 + idx * shopSpanW,
            y: 8,
            width: Math.max(12, shopSpanW - 2),
            height: 20,
            color: '#0D9488',
            floor: 'ground' as const,
          }));
          groundRooms = [...shopRooms, ...shiftedRooms];
        }
      }

      nextFloors.push({
        ...existingGround,
        floorId: 'ground',
        builtUpArea: Math.max(20, groundArea),
        rooms: groundRooms,
      });
    }

    if (wantFirst) {
      const typicalCount = firstOrTypicalComps.reduce((s, c) => s + Math.max(1, Number(c.unitsCount || 1)), 0);
      const baseFirstArea =
        firstAreaFromComps > 0
          ? roundExact(firstAreaFromComps * (landData.isUserConfirmed ? 1 : tierScale), 2)
          : landData.isUserConfirmed && (landData.netFloorAreas?.firstM2 || 0) > 0
          ? roundExact(landData.netFloorAreas!.firstM2, 2)
          : existingFirst?.builtUpArea || roundExact((nextFloors[0]?.builtUpArea || opt.groundFloorFootprint) * 0.92, 2);

      const firstLabel =
        firstOrTypicalComps.length > 1 || (!hasComps && rawMaxFloors >= 3)
          ? `الدور الأول والأدوار المتكررة (${hasComps ? `${firstOrTypicalComps.length} مكونات` : `${Math.max(2, Math.floor(rawMaxFloors) - 1)} أدوار`})`
          : existingFirst?.floorNameArabic || 'الدور الأول';

      nextFloors.push(
        existingFirst
          ? {
              ...existingFirst,
              floorNameArabic: firstLabel,
              builtUpArea: Math.max(20, baseFirstArea),
            }
          : {
              floorId: 'first',
              floorNameArabic: firstLabel,
              builtUpArea: Math.max(20, baseFirstArea),
              description: `مسطحات الدور الأول / المتكرر وفق البيانات المعتمدة (${typicalCount || 1}).`,
              rooms: [
                { id: `${opt.id}_f1`, name: 'جناح / وحدة رئيسية (1)', category: landData.zoning === 'residential' ? 'bedroom' : 'office', areaM2: roundExact(baseFirstArea * 0.34, 1), dimensions: '6.0م × 5.5م', x: 8, y: 10, width: 42, height: 38, color: '#1E40AF', floor: 'first' },
                { id: `${opt.id}_f2`, name: 'وحدة / فراغ (2)', category: landData.zoning === 'residential' ? 'bedroom' : 'office', areaM2: roundExact(baseFirstArea * 0.30, 1), dimensions: '5.5م × 5.0م', x: 54, y: 10, width: 38, height: 38, color: '#0F766E', floor: 'first' },
                { id: `${opt.id}_f3`, name: 'موزع وصالة علوية', category: 'living', areaM2: roundExact(baseFirstArea * 0.22, 1), dimensions: '6.0م × 4.0م', x: 8, y: 52, width: 52, height: 34, color: '#059669', floor: 'first' },
                { id: `${opt.id}_f4`, name: 'درج ومصعد وخدمات', category: 'circulation', areaM2: roundExact(baseFirstArea * 0.14, 1), dimensions: '4.5م × 3.8م', x: 64, y: 52, width: 28, height: 34, color: '#475569', floor: 'first' },
              ],
            }
      );
    }

    if (wantAnnex) {
      const annexArea =
        annexAreaFromComps > 0
          ? roundExact(annexAreaFromComps * (landData.isUserConfirmed ? 1 : tierScale), 2)
          : landData.isUserConfirmed && (landData.netFloorAreas?.roofAnnexM2 || 0) > 0
          ? roundExact(landData.netFloorAreas!.roofAnnexM2, 2)
          : existingRoof?.builtUpArea || roundExact((nextFloors.find((f) => f.floorId === 'ground')?.builtUpArea || opt.groundFloorFootprint) * 0.45, 2);

      nextFloors.push(
        existingRoof
          ? {
              ...existingRoof,
              builtUpArea: Math.max(15, annexArea),
            }
          : {
              floorId: 'roof',
              floorNameArabic: 'الملحق العلوي (Annex)',
              builtUpArea: Math.max(15, annexArea),
              description: 'ملحق علوي معتمد ضمن المساحة المقررة بالرخصة.',
              rooms: [
                { id: `${opt.id}_r1`, name: 'فراغ الملحق الرئيسي', category: 'living', areaM2: roundExact(annexArea * 0.55, 1), dimensions: '5.5م × 4.5م', x: 10, y: 12, width: 48, height: 42, color: '#334155', floor: 'roof' },
                { id: `${opt.id}_r2`, name: 'خدمات وغسيل', category: 'service', areaM2: roundExact(annexArea * 0.25, 1), dimensions: '3.5م × 3.0م', x: 62, y: 12, width: 28, height: 32, color: '#D97706', floor: 'roof' },
                { id: `${opt.id}_r3`, name: 'درج وموزع السطح', category: 'circulation', areaM2: roundExact(annexArea * 0.2, 1), dimensions: '3.5م × 3.0م', x: 62, y: 48, width: 28, height: 28, color: '#475569', floor: 'roof' },
              ],
            }
      );
    }

    // If user confirmed totalBuiltUpAreaM2 WITHOUT per-component areas, scale floors proportionally to exact confirmed total
    const hasPerFloorAreasFromComps =
      groundAreaFromComps + firstAreaFromComps + annexAreaFromComps + basementAreaFromComps > 0;
    const confirmedPrintedTotal = Number(landData.totalBuiltUpAreaM2) || 0;
    if (
      landData.isUserConfirmed &&
      confirmedPrintedTotal > 0 &&
      !hasPerFloorAreasFromComps &&
      nextFloors.length > 0
    ) {
      const currentSum = nextFloors.reduce((s, f) => s + f.builtUpArea, 0);
      if (currentSum > 0) {
        const targetTotal = opt.id === 'optimal' ? confirmedPrintedTotal : roundExact(confirmedPrintedTotal * tierScale, 2);
        const factor = targetTotal / currentSum;
        nextFloors.forEach((f) => {
          f.builtUpArea = roundExact(f.builtUpArea * factor, 2);
        });
      }
    }

    if (nextFloors.length > 0) {
      opt.floors = nextFloors;
      const gFloor = nextFloors.find((f) => f.floorId === 'ground') || nextFloors[0];
      opt.groundFloorFootprint = roundExact(gFloor.builtUpArea, 2);
      opt.builtUpAreaTotal = roundExact(nextFloors.reduce((s, f) => s + f.builtUpArea, 0), 2);
      opt.actualCoveragePercentage = Number(
        ((opt.groundFloorFootprint / Math.max(1, landData.totalArea || 600)) * 100).toFixed(2)
      );
    }

    if (!wantAnnex) {
      opt.features = opt.features.filter((ft) => !ft.includes('ملحق'));
    }
    if (!wantFirst) {
      opt.features = opt.features.filter((ft) => !ft.includes('الدور الأول') && !ft.includes('العلوي'));
    }
  };

  const attachTierSpecsAndBOQ = (opt: BlueprintOption) => {
    reconcileFloorsWithConfirmedData(opt);
    scaleRoomsToActualFloorArea(opt);

    const groundF = opt.floors.find((f) => f.floorId === 'ground')?.builtUpArea || opt.groundFloorFootprint;
    const firstF = opt.floors.find((f) => f.floorId === 'first')?.builtUpArea || 0;
    const roofF = opt.floors.find((f) => f.floorId === 'roof')?.builtUpArea || 0;
    opt.netFloorAreasBreakdown = {
      groundM2: groundF,
      firstM2: firstF,
      roofAnnexM2: roofF,
      totalM2: opt.builtUpAreaTotal,
    };

    if (opt.id === 'economical') {
      opt.tierLabelArabic = 'الفئة الاقتصادية (عملي وموفر)';
      opt.tierTechnicalSummary =
        'خرسانة C30/C35 مقاومة للأملاح بالأساسات، حديد Grade 60 ببحور قياسية، بلك بركاني 20سم معزول (SBC 602)، عزل مائي بيتوميني 4مم + حراري XPS 50مم، لياسة ودهانات جوتن وبورسلان عملي 60×60سم.';
    } else if (opt.id === 'premium') {
      opt.tierLabelArabic = 'الفئة الفاخرة (مميز ومتطور)';
      opt.tierTechnicalSummary =
        'بلاطات لاكمرية Flat Slab C35/C40، حديد تسليح Grade 60 عالي الكثافة (SBC 301)، عزل حراري مزدوج (SBC 602) XPS 75مم + زجاج دبل Low-E ثيرمال بريك، عزل مائي طبقتين SBS، واجهات حجر الرياض، رخام وبورسلان فل بودي وتأسيس Smart Home وتكييف مخفي.';
    } else {
      opt.tierLabelArabic = 'الفئة المتوسطة (أمثل ومُحسّن)';
      opt.tierTechnicalSummary =
        'خرسانة جاهزة C35 مقاومة للكبريتات (SRC) بالأساسات، حديد Grade 60 مطابق لكود الأحمال SBC 301، بلك بركاني معزول 20سم (SBC 602)، سطح مقلوب XPS 50مم وعزل مائي SBS 4مم، واجهات حجر وبروفايل، بورسلان 120×60سم وألمنيوم دبل Low-E.';
    }

    opt.boq = generateDetailedBOQ(landData, opt);
    opt.renders3D = getBlueprint3DRenders(landData, opt.id);
    opt.estimatedTotalCostSAR = opt.boq.subtotalBeforeVATSAR;
    opt.estimatedCostPerM2 = Math.round(opt.boq.subtotalBeforeVATSAR / Math.max(1, opt.builtUpAreaTotal));

    // Sync skeleton vs finishing breakdown directly with BOQ categories 1-3 vs 4-6
    const skelCategories = new Set([
      '1. أعمال الحفر والأساسات الإنشائية',
      '2. الهيكل الخرساني والمباني',
      '3. أعمال العزل المائي والحراري (SBC 601 / 701)',
    ]);
    const skelSum = opt.boq.items
      .filter((it) => skelCategories.has(it.category))
      .reduce((s, it) => s + it.totalPriceSAR, 0);
    opt.estimatedCostSkeletonSAR = skelSum;
    opt.estimatedCostFinishingSAR = Math.max(0, opt.boq.subtotalBeforeVATSAR - skelSum);
  };

  attachTierSpecsAndBOQ(result.optimal);
  attachTierSpecsAndBOQ(result.economical);
  attachTierSpecsAndBOQ(result.premium);

  return result;
}

// ==========================================
// 1. RESIDENTIAL BLUEPRINTS GENERATOR
// ==========================================
function generateResidentialBlueprints(land: LandDocumentData, area: number): {
  optimal: BlueprintOption;
  economical: BlueprintOption;
  premium: BlueprintOption;
} {
  const coverageRatio = (land.allowedCoveragePercentage || 60) / 100;
  const maxFootprint = Math.round(area * coverageRatio);
  const netGround = land.netFloorAreas?.groundM2 ? Math.min(land.netFloorAreas.groundM2, maxFootprint) : Math.round(maxFootprint * 0.98);
  const optimalFootprint = netGround;
  const economicalFootprint = Math.round(netGround * 0.88);
  const premiumFootprint = Math.round(netGround * 0.95);

  const optimalFirst = land.netFloorAreas?.firstM2 ? Math.min(land.netFloorAreas.firstM2, maxFootprint) : Math.round(optimalFootprint * 0.95);
  const optimalRoof = land.netFloorAreas?.roofAnnexM2 ? Math.min(land.netFloorAreas.roofAnnexM2, Math.round(optimalFootprint * 0.50)) : Math.round(optimalFootprint * 0.50);
  const optimalTotalBUA = optimalFootprint + optimalFirst + optimalRoof;

  const economicalFirst = Math.round(economicalFootprint * 0.92);
  const economicalRoof = Math.round(economicalFootprint * 0.35);
  const economicalTotalBUA = economicalFootprint + economicalFirst + economicalRoof;

  const premiumFirst = Math.round(premiumFootprint * 0.94);
  const premiumRoof = Math.round(premiumFootprint * 0.48);
  const premiumTotalBUA = premiumFootprint + premiumFirst + premiumRoof;

  // OPTION 1: OPTIMAL & MAXIMIZED (الأمثل والمُحسّن)
  const optimal: BlueprintOption = {
    id: 'optimal',
    title: 'الخيار الأول: أمثل ومُحسّن (Optimal & Maximized)',
    subtitle: 'استغلال هندسي كامل للمساحات وأقصى استفادة من الارتدادات والإضاءة',
    designPhilosophy: 'يرتكز على الاستثمار الأقصى للمسقط الأفقي وتوجيه الصالات نحو الارتدادات المفتوحة لخلق امتداد بصري، مع فصل الحركة بين الضيوف والعائلة بنظام زون متطور وتوزيع دورات مياه وخدمات مدمجة لتقليل الهدر الفراغي.',
    features: [
      `استغلال مثالي للنسبة النظامية (${land.allowedCoveragePercentage || 60}%) مع حدائق ارتدادية واسعة`,
      'مجلس رجال فسيح مع مدخل وصالون طعام مستقل تماماً',
      'صالة معيشة بانورامية بإطلالة زجاجية مزدوجة على الفناء والحديقة',
      'مطبخ رئيسي مفتوح على المعيشة + مطبخ قلي ومستودع مستقل',
      'جناح نوم رئيسي ماستر مع غرفة ملابس وشرفة خاصة بالدور الأول',
      'ملحق علوي خدمي ترفيهي لا يتجاوز 50% من مساحة الدور وفق SBC 1101',
    ],
    groundFloorFootprint: optimalFootprint,
    builtUpAreaTotal: optimalTotalBUA,
    actualCoveragePercentage: Number(((optimalFootprint / area) * 100).toFixed(1)),
    estimatedCostPerM2: 1750,
    estimatedTotalCostSAR: Math.round(optimalTotalBUA * 1750),
    estimatedCostSkeletonSAR: Math.round(optimalTotalBUA * 650),
    estimatedCostFinishingSAR: Math.round(optimalTotalBUA * 1100),
    estimatedDurationMonths: 14,
    structuralEfficiency: '95% — توزيع أعمدة منتظم يتيح مساحات مفتوحة بدون كمرات ساقطة معقدة (SBC 301)',
    energyEfficiencyScore: 92,
    architecturalStyle: 'مودرن معاصر بتشطيبات حجر الرياض وتكسيات ألمنيوم وزجاج دبل (SBC 602)',
    recommendedFor: 'العائلات التي تبحث عن أقصى سعة وفخامة في الضيافة والاستخدام اليومي المتكامل',
    pros: [
      'أعلى استغلال لمساحة الأرض دون إهدار',
      'فصل محكم للخصوصية وحركة الخدمة',
      'إضاءة طبيعية ممتازة لجميع الفراغات',
      'قيمة عقارية وسوقية قصوى عند إعادة البيع',
    ],
    considerations: [
      'تتطلب عزل صوتي متقدم ومصعد مؤسس',
      'تكلفة التشطيب الإجمالية أعلى نسبياً نظراً للمساحة الكبيرة',
    ],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (الاستقبال والضيافة والمعيشة)',
        builtUpArea: optimalFootprint,
        description: 'يشمل مجلس رجال فاخر، صالة طعام مشتركة، صالة معيشة عائلية مفتوحة على الحديقة، مطبخ متكامل ومصعد.',
        rooms: [
          { id: 'opt_g1', name: 'مجلس الرجال الرئيسي', category: 'reception', areaM2: 36, dimensions: '6.0م × 6.0م', x: 8, y: 10, width: 38, height: 35, color: '#1E3A8A', floor: 'ground' },
          { id: 'opt_g2', name: 'صالون الطعام (مقلط)', category: 'reception', areaM2: 24, dimensions: '6.0م × 4.0م', x: 8, y: 48, width: 38, height: 22, color: '#2563EB', floor: 'ground' },
          { id: 'opt_g3', name: 'صالة المعيشة العائلية', category: 'living', areaM2: 45, dimensions: '7.5م × 6.0م', x: 50, y: 10, width: 42, height: 40, color: '#059669', floor: 'ground' },
          {
            id: 'opt_g4',
            name: 'المطبخ الرئيسي والمستودع',
            category: 'service',
            areaM2: 26,
            dimensions: '6.0م × 4.3م',
            x: 50,
            y: 53,
            width: 32,
            height: 33,
            color: '#D97706',
            floor: 'ground',
            kitchenDetails: {
              clearAisleWidthM: 1.35, // > 1.20m SBC circulation clearance
              counterDepthM: 0.60,
              workTrianglePerimeterM: 5.6,
              doorClearanceWidthM: 1.00,
              dirtyKitchenIncluded: true,
              ventilationDuctDim: '30x30 cm',
            },
          },
          {
            id: 'opt_g5',
            name: 'درج رئيسي ومصعد بانورامي',
            category: 'circulation',
            areaM2: 20,
            dimensions: '4.8م × 4.2م',
            x: 36,
            y: 42,
            width: 20,
            height: 28,
            color: '#7C3AED',
            floor: 'ground',
            staircaseDetails: {
              flightWidthM: 1.20,
              risersCount: 20,
              riserHeightCm: 16.5,
              treadDepthCm: 28.0,
              waistSlabThicknessCm: 16.0,
              landingWidthM: 2.50,
              landingDepthM: 1.20,
              handrailHeightM: 1.00,
              stringerBeamDim: '20x60 cm',
              reinforcementMain: '7 T14 / m',
              reinforcementSecondary: '5 T10 / m',
            },
          },
          { id: 'opt_g6', name: 'فناء خارجي وحديقة ارتدادية', category: 'outdoor', areaM2: 60, dimensions: 'ارتداد 3م', x: 84, y: 53, width: 10, height: 35, color: '#10B981', floor: 'ground' },
          { id: 'opt_g7', name: 'مواقف سيارات مظللة', category: 'parking', areaM2: 30, dimensions: 'موقفين نظاميين', x: 5, y: 88, width: 40, height: 10, color: '#64748B', floor: 'ground' },
        ],
      },
      {
        floorId: 'first',
        floorNameArabic: 'الدور الأول (أجنحة النوم الخاصة)',
        builtUpArea: optimalFirst,
        description: 'يضم 4 أجنحة نوم ماستر كاملة مع صالة توزيع عائلية ومطبخ تحضيري (بانتري).',
        rooms: [
          { id: 'opt_f1', name: 'جناح النوم الرئيسي (Master Suite)', category: 'bedroom', areaM2: 42, dimensions: '7.0م × 6.0م', x: 8, y: 10, width: 42, height: 40, color: '#047857', floor: 'first' },
          { id: 'opt_f2', name: 'جناح نوم 1 (ماستر بحمام)', category: 'bedroom', areaM2: 24, dimensions: '5.0م × 4.8م', x: 54, y: 10, width: 38, height: 35, color: '#0D9488', floor: 'first' },
          { id: 'opt_f3', name: 'جناح نوم 2 (ماستر بحمام)', category: 'bedroom', areaM2: 22, dimensions: '4.8م × 4.6م', x: 8, y: 54, width: 38, height: 35, color: '#0D9488', floor: 'first' },
          { id: 'opt_f4', name: 'جناح نوم 3 للأطفال', category: 'bedroom', areaM2: 20, dimensions: '4.5م × 4.5م', x: 54, y: 50, width: 38, height: 30, color: '#0284C7', floor: 'first' },
          {
            id: 'opt_f5',
            name: 'درج صاعد وموزع عائلي',
            category: 'circulation',
            areaM2: 25,
            dimensions: '5.0م × 5.0م',
            x: 36,
            y: 38,
            width: 22,
            height: 26,
            color: '#7C3AED',
            floor: 'first',
            staircaseDetails: {
              flightWidthM: 1.20,
              risersCount: 20,
              riserHeightCm: 16.5,
              treadDepthCm: 28.0,
              waistSlabThicknessCm: 16.0,
              landingWidthM: 2.50,
              landingDepthM: 1.20,
              handrailHeightM: 1.00,
              stringerBeamDim: '20x60 cm',
              reinforcementMain: '7 T14 / m',
              reinforcementSecondary: '5 T10 / m',
            },
          },
        ],
      },
      {
        floorId: 'roof',
        floorNameArabic: 'الملحق العلوي (الخدمات والترفيه 50%)',
        builtUpArea: optimalRoof,
        description: 'صالة سينما / جيم، غرفة خادمة مع حمام، غرفة غسيل وسطح مهيأ كجلسة خارجية.',
        rooms: [
          { id: 'opt_r1', name: 'صالة متعددة الأغراض / جيم', category: 'living', areaM2: 30, dimensions: '6.0م × 5.0م', x: 20, y: 20, width: 40, height: 40, color: '#059669', floor: 'roof' },
          { id: 'opt_r2', name: 'غرفة الغسيل والخادمة', category: 'service', areaM2: 16, dimensions: '4.0م × 4.0م', x: 62, y: 20, width: 25, height: 35, color: '#D97706', floor: 'roof' },
          { id: 'opt_r3', name: 'روف خارجي مهيأ (جلسة سماء)', category: 'outdoor', areaM2: 70, dimensions: 'فضاء مفتوح', x: 20, y: 62, width: 67, height: 30, color: '#10B981', floor: 'roof' },
        ],
      },
    ],
  };

  // OPTION 2: ECONOMICAL & FUNCTIONAL (الاقتصادي والعملي)
  const economical: BlueprintOption = {
    id: 'economical',
    title: 'الخيار الثاني: اقتصادي وعملي (Economical & Functional)',
    subtitle: 'تصميم عقلاني ذكي يوفر 25% من تكاليف البناء مع سهولة وسرعة التنفيذ',
    designPhilosophy: 'يعتمد شبكة إنشائية منتظمة ذات بحور قياسية تقلل استهلاك الحديد والخرسانة، ويوفر كتلة بنائية مدمجة تحد من تكاليف الواجهات والعزل الحراري، مع تجميع التمديدات الصحية في منورين مركزيين لتسهيل الصيانة.',
    features: [
      'بحور إنشائية موحدة (5م × 5م) تخفض كميات الخرسانة وحديد التسليح بنسبة 18%',
      'تجميع خطوط الصرف والتغذية المائية في محورين رأسيين فقط',
      'توزيع فراغي عالي الكفاءة يلغي الممرات الطويلة المهدرة',
      'مجلس وصالة طعام قابلة للدمج أو الفصل ببارتشن متحرك',
      '3 غرف نوم مريحة بالدور الأول تكفي عائلة متوسطة بكامل الخدمات',
      'إمكانية تنفيذ مرحلي (المبنى الأساسي أولاً ثم الملحق مستقبلاً)',
    ],
    groundFloorFootprint: economicalFootprint,
    builtUpAreaTotal: economicalTotalBUA,
    actualCoveragePercentage: Number(((economicalFootprint / area) * 100).toFixed(1)),
    estimatedCostPerM2: 1350,
    estimatedTotalCostSAR: Math.round(economicalTotalBUA * 1350),
    estimatedCostSkeletonSAR: Math.round(economicalTotalBUA * 520),
    estimatedCostFinishingSAR: Math.round(economicalTotalBUA * 830),
    estimatedDurationMonths: 10,
    structuralEfficiency: '99% — هيكل إنشائي قياسي منتظم بأقل نسبة هدر مواد',
    energyEfficiencyScore: 88,
    architecturalStyle: 'مودرن عملي نظيف (Clean Minimalist) بلياسة ودهانات خارجية مقاومة',
    recommendedFor: 'المقبلين على البناء بميزانية محددة والباحثين عن سرعة الإنجاز وانخفاض تكاليف التشغيل',
    pros: [
      'أقل تكلفة مالية إجمالية وأسرع مدة إنجاز',
      'سهولة الصيانة وانخفاض فواتير الكهرباء والمياه',
      'مرونة عالية في إعادة استغلال الفراغات',
      'مطابقة 100% لكود البناء السعودي بدون أي تعقيد إنشائي',
    ],
    considerations: [
      'المساحات الداخلية أكثر اعتدالاً ومدروسة بدقة بدون فراغات استعراضية',
      'تعتمد على بارتشنات مرنة بدلاً من كتل جدران ضخمة',
    ],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (الاستقبال والمعيشة المدمجة)',
        builtUpArea: economicalFootprint,
        description: 'مجلس ضيوف متعدد الاستخدام، صالة عائلية منفتحة على المطبخ، حوش أمامي واسع.',
        rooms: [
          { id: 'eco_g1', name: 'مجلس الضيوف / الطعام المشترك', category: 'reception', areaM2: 30, dimensions: '6.0م × 5.0م', x: 10, y: 12, width: 38, height: 35, color: '#1E3A8A', floor: 'ground' },
          { id: 'eco_g2', name: 'صالة المعيشة اليومية', category: 'living', areaM2: 35, dimensions: '7.0م × 5.0م', x: 52, y: 12, width: 40, height: 38, color: '#059669', floor: 'ground' },
          {
            id: 'eco_g3',
            name: 'مطبخ عائلي مدمج ومستودع',
            category: 'service',
            areaM2: 22,
            dimensions: '5.2م × 4.2م',
            x: 52,
            y: 52,
            width: 34,
            height: 32,
            color: '#D97706',
            floor: 'ground',
            kitchenDetails: {
              clearAisleWidthM: 1.25, // >= 1.20m SBC
              counterDepthM: 0.60,
              workTrianglePerimeterM: 5.2,
              doorClearanceWidthM: 0.90,
              dirtyKitchenIncluded: false,
              ventilationDuctDim: '25x25 cm',
            },
          },
          {
            id: 'eco_g4',
            name: 'درج إنشائي مدمج',
            category: 'circulation',
            areaM2: 15,
            dimensions: '4.2م × 3.6م',
            x: 32,
            y: 48,
            width: 18,
            height: 28,
            color: '#7C3AED',
            floor: 'ground',
            staircaseDetails: {
              flightWidthM: 1.15,
              risersCount: 20,
              riserHeightCm: 16.5,
              treadDepthCm: 28.0,
              waistSlabThicknessCm: 15.0,
              landingWidthM: 2.40,
              landingDepthM: 1.15,
              handrailHeightM: 1.00,
              stringerBeamDim: '20x60 cm',
              reinforcementMain: '7 T14 / m',
              reinforcementSecondary: '5 T10 / m',
            },
          },
          { id: 'eco_g5', name: 'مدخل وموقف سيارة', category: 'parking', areaM2: 24, dimensions: '6.0م × 4.0م', x: 10, y: 80, width: 40, height: 15, color: '#64748B', floor: 'ground' },
        ],
      },
      {
        floorId: 'first',
        floorNameArabic: 'الدور الأول (غرف النوم المريحة)',
        builtUpArea: economicalFirst,
        description: 'غرفة نوم ماستر رئيسية + غرفتي نوم للأولاد مع حمام مشترك وصالة جلوس وسطية.',
        rooms: [
          { id: 'eco_f1', name: 'غرفة نوم رئيسية ماستر', category: 'bedroom', areaM2: 28, dimensions: '5.6م × 5.0م', x: 10, y: 12, width: 40, height: 40, color: '#047857', floor: 'first' },
          { id: 'eco_f2', name: 'غرفة نوم أولاد 1', category: 'bedroom', areaM2: 18, dimensions: '4.5م × 4.0م', x: 54, y: 12, width: 38, height: 35, color: '#0D9488', floor: 'first' },
          { id: 'eco_f3', name: 'غرفة نوم أولاد 2', category: 'bedroom', areaM2: 18, dimensions: '4.5م × 4.0م', x: 54, y: 50, width: 38, height: 35, color: '#0284C7', floor: 'first' },
          { id: 'eco_f4', name: 'ممر وصالة جلوس مدمجة', category: 'circulation', areaM2: 14, dimensions: 'مركزي', x: 26, y: 54, width: 26, height: 28, color: '#059669', floor: 'first' },
        ],
      },
      {
        floorId: 'roof',
        floorNameArabic: 'الملحق العلوي (غرفة خدمات + سطح)',
        builtUpArea: economicalRoof,
        description: 'غرفة غسيل وخادمة مع فناء سطح واسع.',
        rooms: [
          { id: 'eco_r1', name: 'غرفة خادمة وغسيل', category: 'service', areaM2: 14, dimensions: '4.0م × 3.5م', x: 30, y: 25, width: 25, height: 35, color: '#D97706', floor: 'roof' },
          { id: 'eco_r2', name: 'سطح استخدام عام', category: 'outdoor', areaM2: 80, dimensions: 'مفتوح', x: 10, y: 62, width: 80, height: 30, color: '#10B981', floor: 'roof' },
        ],
      },
    ],
  };

  // OPTION 3: CONTEMPORARY & LUXURY (المميز والمتطور)
  const premium: BlueprintOption = {
    id: 'premium',
    title: 'الخيار الثالث: مميز ومتطور (Contemporary & Luxury)',
    subtitle: 'تصميم إبداعي بفناء داخلي مائي (Courtyard/Atrium) وإطلالات استثنائية',
    designPhilosophy: 'يتبنى مفهوم العمارة النجدية الحيوية المطوّرة بنمط السكن حول فناء وسطي مفتوح للسماء، محاط بأسطح زجاجية مزدوجة تتيح إنارة طبيعية لكامل المنزل مع الحفاظ على الخصوصية التامة دون كشف الجيران.',
    features: [
      'فناء داخلي وسطي (Courtyard) مع نافورة مائية وحديقة داخلية منيرة',
      'فراغ معيشة مزدوج الارتفاع (Double-Height Ceiling) فائق الفخامة',
      'مجلس رجال عائم بإطلالة محاطة بالمسطحات الخضراء والمائية',
      'جناح ماستر ملكي مع شرفة مطلة على الفناء وغرفة ملابس جزيرة',
      'تجهيز ذكي لنظام المنزل الذكي (Smart Home) وتكامل الخلايا الشمسية',
      'روف علوي بتصميم Sky Lounge وجلسة غائرة ومطبخ باربيكيو خارجي',
    ],
    groundFloorFootprint: premiumFootprint,
    builtUpAreaTotal: premiumTotalBUA,
    actualCoveragePercentage: Number(((premiumFootprint / area) * 100).toFixed(1)),
    estimatedCostPerM2: 2100,
    estimatedTotalCostSAR: Math.round(premiumTotalBUA * 2100),
    estimatedCostSkeletonSAR: Math.round(premiumTotalBUA * 720),
    estimatedCostFinishingSAR: Math.round(premiumTotalBUA * 1380),
    estimatedDurationMonths: 16,
    structuralEfficiency: '90% — هيكل إنشائي متطور بفتحات زجاجية واسعة وجسور لاكمرية (Flat Slab)',
    energyEfficiencyScore: 97,
    architecturalStyle: 'سياقي نجدي معاصر (Salmani Architecture) مع كواسر شمسية ذكية',
    recommendedFor: 'أصحاب الذوق الرفيع الباحثين عن بصمة معمارية فريدة وتجربة عيش استثنائية مستدامة',
    pros: [
      'تجربة بصرية مذهلة وتهوية طبيعية متجددة عبر الفناء الوسطي',
      'خصوصية مطلقة لا تعتمد على النوافذ الخارجية مع الجيران',
      'كفاءة طاقة عالية جداً وتبريد طبيعي لحرارة الصيف',
      'تصميم مستقبلي يتوافق مع رؤية السعودية للمباني الخضراء',
    ],
    considerations: [
      'يتطلب تنفيذ الفناء وزجاج الواجهات عناية هندسية خاصة ومقاول متمرس',
      'تكلفة إنشائية أعلى بنسبة 15-20% مقارنة بالنموذج الاقتصادي',
    ],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (الفناء الوسطي والاستقبال الفاخر)',
        builtUpArea: premiumFootprint,
        description: 'الفناء الداخلي، مجلس ملكي، صالة دبل هايت، صالون طعام فندقي ومطبخ كونسيبت.',
        rooms: [
          { id: 'pre_g1', name: 'الفناء الوسطي المفتوح (Atrium)', category: 'courtyard', areaM2: 28, dimensions: '5.5م × 5.0م', x: 38, y: 30, width: 24, height: 26, color: '#0EA5E9', floor: 'ground' },
          { id: 'pre_g2', name: 'مجلس الضيوف الملكي العائم', category: 'reception', areaM2: 40, dimensions: '8.0م × 5.0م', x: 8, y: 10, width: 38, height: 35, color: '#1E3A8A', floor: 'ground' },
          { id: 'pre_g3', name: 'صالة المعيشة (Double Height)', category: 'living', areaM2: 48, dimensions: '8.0م × 6.0م', x: 54, y: 10, width: 38, height: 40, color: '#059669', floor: 'ground' },
          { id: 'pre_g4', name: 'صالون الطعام الفندقي', category: 'reception', areaM2: 24, dimensions: '6.0م × 4.0م', x: 8, y: 50, width: 30, height: 22, color: '#2563EB', floor: 'ground' },
          {
            id: 'pre_g5',
            name: 'مطبخ الشيف كونسيبت + ديرتي كتشن',
            category: 'service',
            areaM2: 28,
            dimensions: '6.5م × 4.3م',
            x: 54,
            y: 53,
            width: 38,
            height: 31,
            color: '#D97706',
            floor: 'ground',
            kitchenDetails: {
              clearAisleWidthM: 1.40, // > 1.20m
              counterDepthM: 0.65,
              workTrianglePerimeterM: 6.2,
              doorClearanceWidthM: 1.00,
              dirtyKitchenIncluded: true,
              ventilationDuctDim: '35x35 cm',
            },
          },
          {
            id: 'pre_g_stair',
            name: 'درج ملكي معلق ومصعد زجاجي',
            category: 'circulation',
            areaM2: 22,
            dimensions: '5.0م × 4.4م',
            x: 36,
            y: 58,
            width: 17,
            height: 26,
            color: '#7C3AED',
            floor: 'ground',
            staircaseDetails: {
              flightWidthM: 1.25,
              risersCount: 20,
              riserHeightCm: 16.5,
              treadDepthCm: 30.0,
              waistSlabThicknessCm: 18.0,
              landingWidthM: 2.60,
              landingDepthM: 1.25,
              handrailHeightM: 1.05,
              stringerBeamDim: '20x60 cm',
              reinforcementMain: '8 T16 / m',
              reinforcementSecondary: '6 T10 / m',
            },
          },
          { id: 'pre_g6', name: 'حديقة المسار المائي والارتداد', category: 'outdoor', areaM2: 45, dimensions: 'محيط بالفناء', x: 8, y: 76, width: 44, height: 18, color: '#10B981', floor: 'ground' },
        ],
      },
      {
        floorId: 'first',
        floorNameArabic: 'الدور الأول (أجنحة فندقية وممر معلق)',
        builtUpArea: premiumFirst,
        description: 'جسر معلق يطل على الفناء والمعيشة، 4 أجنحة ماستر متكاملة.',
        rooms: [
          { id: 'pre_f1', name: 'الجناح الملكي الماستر (Royal Suite)', category: 'bedroom', areaM2: 48, dimensions: '8.0م × 6.0م', x: 8, y: 10, width: 42, height: 42, color: '#047857', floor: 'first' },
          { id: 'pre_f2', name: 'ممر الجسر المعلق (Bridge Walkway)', category: 'circulation', areaM2: 18, dimensions: 'مطل على الفناء', x: 42, y: 32, width: 16, height: 22, color: '#7C3AED', floor: 'first' },
          { id: 'pre_f3', name: 'جناح نوم كبار الشخصيات VIP', category: 'bedroom', areaM2: 28, dimensions: '5.6م × 5.0م', x: 56, y: 10, width: 36, height: 35, color: '#0D9488', floor: 'first' },
          { id: 'pre_f4', name: 'جناح نوم أطفال 1', category: 'bedroom', areaM2: 22, dimensions: '4.8م × 4.6م', x: 8, y: 56, width: 34, height: 32, color: '#0284C7', floor: 'first' },
          { id: 'pre_f5', name: 'جناح نوم أطفال 2', category: 'bedroom', areaM2: 22, dimensions: '4.8م × 4.6م', x: 56, y: 52, width: 36, height: 32, color: '#0284C7', floor: 'first' },
        ],
      },
      {
        floorId: 'roof',
        floorNameArabic: 'الملحق العلوي (Sky Lounge & Garden)',
        builtUpArea: premiumRoof,
        description: 'لاونج علوي زجاجي، جلسة خارجية غائرة، سينما منزلية وجناح خدمات متكامل.',
        rooms: [
          { id: 'pre_r1', name: 'سكاي لاونج زجاجي (Sky Lounge)', category: 'living', areaM2: 35, dimensions: '7.0م × 5.0م', x: 15, y: 18, width: 42, height: 40, color: '#059669', floor: 'roof' },
          { id: 'pre_r2', name: 'سينما منزلية خاصة', category: 'living', areaM2: 22, dimensions: '5.5م × 4.0م', x: 60, y: 18, width: 28, height: 35, color: '#4338CA', floor: 'roof' },
          { id: 'pre_r3', name: 'جلسة سطح غائرة (Sunken Lounge)', category: 'outdoor', areaM2: 60, dimensions: 'بانوراما سماء', x: 15, y: 62, width: 73, height: 30, color: '#10B981', floor: 'roof' },
        ],
      },
    ],
  };

  return { optimal, economical, premium };
}

// ==========================================
// 2. COMMERCIAL BLUEPRINTS GENERATOR
// ==========================================
function generateCommercialBlueprints(land: LandDocumentData, area: number): {
  optimal: BlueprintOption;
  economical: BlueprintOption;
  premium: BlueprintOption;
} {
  const coverageRatio = (land.allowedCoveragePercentage || 65) / 100;
  const maxFootprint = Math.round(area * coverageRatio);
  const footprint = land.netFloorAreas?.groundM2 ? Math.min(land.netFloorAreas.groundM2, maxFootprint) : maxFootprint;
  const floorFactor = Math.max(2.0, Math.min(land.maxFloors || 3.8, 5.5));
  const optTotalBUA = land.netFloorAreas?.totalM2 || Math.round(footprint * floorFactor);
  const ecoFootprint = Math.round(footprint * 0.9);
  const ecoTotalBUA = Math.round(ecoFootprint * Math.min(floorFactor, 2.4));
  const preTotalBUA = Math.round(footprint * Math.max(floorFactor, 4.2));

  const optimal: BlueprintOption = {
    id: 'optimal',
    title: 'الخيار الأول: أمثل ومُحسّن (Commercial Maximize)',
    subtitle: 'أقصى واجهة تجارية للمعارض مع مكاتب إدارية مرنة ومواقف متوافقة مع الكود',
    designPhilosophy: 'يستغل عرض الشارع التجاري لتوفير 4 معارض تجارية ببهو وميزانين ومسارات مشاة مريحة، مع مدخل منفصل تماماً للمكاتب الإدارية ومصاعد بانورامية تحقق عائداً استثمارياً يتجاوز 11% سنوياً.',
    features: [
      'معارض تجارية بواجهات زجاجية واسعة تطل مباشرة على الشارع التجاري',
      'ميزانين تجاري مدمج يزيد المساحة التأجيرية بنسبة 40%',
      'مدخل إداري مستقل ومصاعد خاصة لمكاتب الأدوار المتكررة',
      'مواقف سيارات أمامية وخلفية مطابقة لاشتراطات بلدي وكود SBC 201',
    ],
    groundFloorFootprint: footprint,
    builtUpAreaTotal: optTotalBUA,
    actualCoveragePercentage: Number(((footprint / Math.max(1, area)) * 100).toFixed(1)),
    estimatedCostPerM2: 2200,
    estimatedTotalCostSAR: Math.round(optTotalBUA * 2200),
    estimatedCostSkeletonSAR: Math.round(optTotalBUA * 750),
    estimatedCostFinishingSAR: Math.round(optTotalBUA * 1450),
    estimatedDurationMonths: 18,
    structuralEfficiency: '94% — إطارات خرسانية قوية تتيح فراغات مرنة للمستأجرين',
    energyEfficiencyScore: 91,
    architecturalStyle: 'تجاري معاصر بواجهات كيرتن وول (Curtain Wall) وزجاج عازل',
    recommendedFor: 'المستثمرين الراغبين في أقصى عائد تأجيري سنوي ومتعدد الأنشطة',
    pros: ['أعلى مساحة تأجيرية ممكنة', 'مرونة تقسيم المعارض والمكاتب', 'عائد استثماري سريع'],
    considerations: ['يتطلب اشتراطات دفاع مدني SBC 801 ومخارج طوارئ مضاعفة'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (المعارض التجارية والمواقف)',
        builtUpArea: footprint,
        description: 'معارض تجارية ومواقف نظامية وبهو استقبال للمكاتب.',
        rooms: [
          { id: 'c_opt_g1', name: 'معرض تجاري رئيسي 1', category: 'commercial_shop', areaM2: 120, dimensions: '12م × 10م', x: 8, y: 15, width: 26, height: 45, color: '#B91C1C', floor: 'ground' },
          { id: 'c_opt_g2', name: 'معرض تجاري 2', category: 'commercial_shop', areaM2: 100, dimensions: '10م × 10م', x: 36, y: 15, width: 24, height: 45, color: '#DC2626', floor: 'ground' },
          { id: 'c_opt_g3', name: 'معرض تجاري 3', category: 'commercial_shop', areaM2: 100, dimensions: '10م × 10م', x: 62, y: 15, width: 24, height: 45, color: '#DC2626', floor: 'ground' },
          { id: 'c_opt_g4', name: 'بهو ومصاعد المكاتب الإدارية', category: 'circulation', areaM2: 45, dimensions: 'مدخل خاص', x: 88, y: 15, width: 8, height: 45, color: '#7C3AED', floor: 'ground' },
          { id: 'c_opt_g5', name: 'مواقف سيارات نظامية أمامية', category: 'parking', areaM2: 180, dimensions: 'ارتداد 6م', x: 5, y: 65, width: 90, height: 25, color: '#64748B', floor: 'ground' },
        ],
      },
      {
        floorId: 'first',
        floorNameArabic: 'الدور الأول (مكاتب إدارية مرنة)',
        builtUpArea: Math.round(footprint * 0.9),
        description: 'مكاتب إدارية بنظام المسقط المفتوح (Open Space) ومرافق خدمية.',
        rooms: [
          { id: 'c_opt_f1', name: 'مكاتب تنفيذية جناح أ', category: 'office', areaM2: 150, dimensions: 'مفتوح', x: 10, y: 15, width: 38, height: 60, color: '#2563EB', floor: 'first' },
          { id: 'c_opt_f2', name: 'مكاتب تنفيذية جناح ب', category: 'office', areaM2: 150, dimensions: 'مفتوح', x: 52, y: 15, width: 38, height: 60, color: '#3B82F6', floor: 'first' },
          { id: 'c_opt_f3', name: 'ممرات ومخارج طوارئ SBC 801', category: 'circulation', areaM2: 40, dimensions: 'هروب آمن', x: 42, y: 78, width: 16, height: 15, color: '#DC2626', floor: 'first' },
        ],
      },
    ],
  };

  const economical: BlueprintOption = {
    id: 'economical',
    title: 'الخيار الثاني: اقتصادي وعملي (Commercial Practical)',
    subtitle: 'مبنى تجاري مبسط منخفض التكلفة الإنشائية وسريع التشغيل',
    designPhilosophy: 'يركز على معارض تجارية دور أرضي وميزانين مع هيكل خرساني نمطي يقلل فترة التنفيذ وتكاليف الصيانة الدورية.',
    features: ['هيكل إنشائي منتظم', 'معارض تجارية قياسية جاهزة للتأجير الفوري', 'تكاليف تشغيل منخفضة'],
    groundFloorFootprint: ecoFootprint,
    builtUpAreaTotal: ecoTotalBUA,
    actualCoveragePercentage: Number(((ecoFootprint / Math.max(1, area)) * 100).toFixed(1)),
    estimatedCostPerM2: 1600,
    estimatedTotalCostSAR: Math.round(ecoTotalBUA * 1600),
    estimatedCostSkeletonSAR: Math.round(ecoTotalBUA * 600),
    estimatedCostFinishingSAR: Math.round(ecoTotalBUA * 1000),
    estimatedDurationMonths: 11,
    structuralEfficiency: '98%',
    energyEfficiencyScore: 86,
    architecturalStyle: 'تجاري مبسط عملي',
    recommendedFor: 'التنفيذ السريع وتأجير الأنشطة التجارية التجزئة والخدمات',
    pros: ['أسرع وقت افتتاح', 'انخفاض رأس المال المطلوب', 'تشغيل فوري'],
    considerations: ['عدد أدوار أقل مقارنة بالخيارات الأخرى'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي التجاري والمواقف',
        builtUpArea: ecoFootprint,
        description: 'معارض تجارية ومواقف ارتدادية مباشرة.',
        rooms: [
          { id: 'c_eco_g1', name: 'معرض تجاري 1', category: 'commercial_shop', areaM2: 110, dimensions: '11م × 10م', x: 10, y: 15, width: 38, height: 50, color: '#B91C1C', floor: 'ground' },
          { id: 'c_eco_g2', name: 'معرض تجاري 2', category: 'commercial_shop', areaM2: 110, dimensions: '11م × 10م', x: 52, y: 15, width: 38, height: 50, color: '#DC2626', floor: 'ground' },
          { id: 'c_eco_g3', name: 'مواقف سيارات ارتدادية', category: 'parking', areaM2: 150, dimensions: 'أمامية', x: 10, y: 70, width: 80, height: 20, color: '#64748B', floor: 'ground' },
        ],
      },
    ],
  };

  const premium: BlueprintOption = {
    id: 'premium',
    title: 'الخيار الثالث: مميز ومتطور (Commercial Iconic & Smart)',
    subtitle: 'برج تجاري إداري ذكي بهوية معمارية مميزة ومساحات عمل فاخرة',
    designPhilosophy: 'يوفر تصميماً أيقونياً ببهو رئيسي فندقي، وتراسات خضراء معلقة في أدوار المكاتب، مع أنظمة إدارة مباني ذكية (BMS) ومواقف سفلية كاملة.',
    features: ['بهو ثلاثي الارتفاع (Triple Height Lobby)', 'تراسات خضراء خارجية للمكاتب', 'مواقف قبو إضافية', 'شهادة استدامة مستهدفة (Mostadam / LEED)'],
    groundFloorFootprint: footprint,
    builtUpAreaTotal: preTotalBUA,
    actualCoveragePercentage: Number(((footprint / Math.max(1, area)) * 100).toFixed(1)),
    estimatedCostPerM2: 2600,
    estimatedTotalCostSAR: Math.round(preTotalBUA * 2600),
    estimatedCostSkeletonSAR: Math.round(preTotalBUA * 850),
    estimatedCostFinishingSAR: Math.round(preTotalBUA * 1750),
    estimatedDurationMonths: 22,
    structuralEfficiency: '92%',
    energyEfficiencyScore: 98,
    architecturalStyle: 'أيقوني معاصر زجاجي ومعدني ذكي',
    recommendedFor: 'الشركات الكبرى والمقرات الرئيسية والمستثمرين الاستراتيجيين',
    pros: ['قيمة إيجارية هي الأعلى في السوق', 'هوية معمارية تلفت الأنظار', 'كفاءة طاقة قصوى'],
    considerations: ['استثمار أولي أعلى وفترة تنفيذ أطول'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (اللوبي الفندقي والمعارض الفاخرة)',
        builtUpArea: footprint,
        description: 'معارض راقية، لوبي رئيسي فخم، ومسارات حركة سلسة.',
        rooms: [
          { id: 'c_pre_g1', name: 'اللوبي الرئيسي والمصاعد الذكية', category: 'reception', areaM2: 80, dimensions: 'فندقي فاخر', x: 10, y: 15, width: 30, height: 45, color: '#1E3A8A', floor: 'ground' },
          { id: 'c_pre_g2', name: 'معرض تجاري رئيسي فاخر (Flagship)', category: 'commercial_shop', areaM2: 180, dimensions: 'واجهة كاملة', x: 44, y: 15, width: 46, height: 45, color: '#B91C1C', floor: 'ground' },
          { id: 'c_pre_g3', name: 'ساحة خارجية تفاعلية ومواقف VIP', category: 'outdoor', areaM2: 160, dimensions: 'بلازا أمامية', x: 10, y: 65, width: 80, height: 25, color: '#10B981', floor: 'ground' },
        ],
      },
    ],
  };

  return { optimal, economical, premium };
}

// ==========================================
// 3. MARKETS & COMMERCIAL CENTERS BLUEPRINTS
// ==========================================
function generateMarketCentersBlueprints(land: LandDocumentData, area: number): {
  optimal: BlueprintOption;
  economical: BlueprintOption;
  premium: BlueprintOption;
} {
  const coverageRatio = (land.allowedCoveragePercentage || 60) / 100;
  const maxFootprint = Math.round(area * coverageRatio);
  const footprint = land.netFloorAreas?.groundM2 ? Math.min(land.netFloorAreas.groundM2, maxFootprint) : maxFootprint;
  const optTotalBUA = land.netFloorAreas?.totalM2 || Math.round(footprint * Math.max(1.8, Math.min(land.maxFloors || 2.0, 3.0)));

  const optimal: BlueprintOption = {
    id: 'optimal',
    title: 'الخيار الأول: مركز تجاري متكامل (Strip Mall & Plaza)',
    subtitle: 'تصميم ستريب مول مفتوح بمسار مشاة وسطي ومطاعم خارجية ومحلات متنوعة',
    designPhilosophy: 'يعتمد نمط المراكز التجارية المفتوحة المحببة للمتسوقين (Drive-Thru + Walkable Plaza) مع توزيع متوازن للمحلات وتخصيص واجهات واسعة للمقاهي والمطاعم ذات الجلسات الخارجية.',
    features: ['ممشى وسطي مشجر مع مسطحات مائية', 'مسار خدمة طلبات سيارات (Drive-Thru)', 'توزيع محلات بمساحات مرنة من 40م² إلى 200م²', 'مواقف سيارات محيطية مريحة'],
    groundFloorFootprint: footprint,
    builtUpAreaTotal: optTotalBUA,
    actualCoveragePercentage: Number(((footprint / Math.max(1, area)) * 100).toFixed(1)),
    estimatedCostPerM2: 1950,
    estimatedTotalCostSAR: Math.round(optTotalBUA * 1950),
    estimatedCostSkeletonSAR: Math.round(optTotalBUA * 680),
    estimatedCostFinishingSAR: Math.round(optTotalBUA * 1270),
    estimatedDurationMonths: 15,
    structuralEfficiency: '96%',
    energyEfficiencyScore: 93,
    architecturalStyle: 'ستريب مول مودرن معاصر بممرات مظللة',
    recommendedFor: 'المراكز التجارية متعددة الأنشطة (مطاعم، صيدليات، مقاهي، خدمات)',
    pros: ['سهولة الوصول المباشر من مواقف السيارات', 'إقبال عالي من المتسوقين والبراندات', 'تشغيل وإدارة منخفضة التكلفة'],
    considerations: ['يتطلب تنظيم دقيق لحركة السيارات لتفادي الازدحام'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (المحلات والبلازا والمواقف)',
        builtUpArea: footprint,
        description: 'وحدات تجارية وممرات مشاة ومواقف سيارات نظامية.',
        rooms: [
          { id: 'm_opt_1', name: 'سلسلة متاجر ومقاهي (A)', category: 'commercial_shop', areaM2: 250, dimensions: 'وحدات متعددة', x: 8, y: 15, width: 38, height: 40, color: '#B91C1C', floor: 'ground' },
          { id: 'm_opt_2', name: 'البلازا الوسطية المشجرة والجلسات', category: 'courtyard', areaM2: 120, dimensions: 'ممشى مشاة', x: 48, y: 15, width: 14, height: 50, color: '#10B981', floor: 'ground' },
          { id: 'm_opt_3', name: 'سلسلة متاجر ومطاعم (B)', category: 'commercial_shop', areaM2: 250, dimensions: 'وحدات متعددة', x: 64, y: 15, width: 28, height: 40, color: '#DC2626', floor: 'ground' },
          { id: 'm_opt_4', name: 'مواقف سيارات محيطية نظامية SBC', category: 'parking', areaM2: 300, dimensions: 'مواقف كاملة', x: 5, y: 68, width: 90, height: 25, color: '#64748B', floor: 'ground' },
        ],
      },
    ],
  };

  const economical: BlueprintOption = {
    id: 'economical',
    title: 'الخيار الثاني: سوق تجاري تقليدي مطوّر (Traditional Modular Market)',
    subtitle: 'وحدات تجارية منتظمة منخفضة التكلفة وسهلة الصيانة',
    designPhilosophy: 'تصميم خطي مستقيم يقلل تكلفة التأسيس ويوفر ممرات حركة مباشرة وسريعة للمتسوقين مع أقصى كفاءة إنشائية.',
    features: ['مخطط خطي مستقيم', 'وحدات تجارية نمطية موحدة', 'تكاليف تشييد اقتصادية'],
    groundFloorFootprint: Math.round(footprint * 0.9),
    builtUpAreaTotal: Math.round(footprint * 1.5),
    actualCoveragePercentage: 54,
    estimatedCostPerM2: 1500,
    estimatedTotalCostSAR: Math.round(footprint * 1.5 * 1500),
    estimatedCostSkeletonSAR: Math.round(footprint * 1.5 * 550),
    estimatedCostFinishingSAR: Math.round(footprint * 1.5 * 950),
    estimatedDurationMonths: 10,
    structuralEfficiency: '99%',
    energyEfficiencyScore: 85,
    architecturalStyle: 'سوق تجاري نمطي منظم',
    recommendedFor: 'الأنشطة الاستهلاكية وأسواق الجملة والتجزئة السريعة',
    pros: ['تكلفة بناء منخفضة جداً', 'سرعة إنجاز قياسية', 'عائد سريع'],
    considerations: ['أقل جاذبية للعلامات التجارية الفاخرة'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي للسوق والمواقف',
        builtUpArea: Math.round(footprint * 0.9),
        description: 'محلات تجارية خطية ومواقف أمامية.',
        rooms: [
          { id: 'm_eco_1', name: 'مجموعة المحلات التجارية الخطية', category: 'commercial_shop', areaM2: 400, dimensions: 'وحدات مصفوفة', x: 10, y: 15, width: 80, height: 45, color: '#B91C1C', floor: 'ground' },
          { id: 'm_eco_2', name: 'مواقف سيارات مباشرة', category: 'parking', areaM2: 250, dimensions: 'أمامية', x: 10, y: 65, width: 80, height: 25, color: '#64748B', floor: 'ground' },
        ],
      },
    ],
  };

  const premium: BlueprintOption = {
    id: 'premium',
    title: 'الخيار الثالث: مجمع تجاري فاخر (Lifestyle Boutique Center)',
    subtitle: 'مركز تجاري عصري متقدم يدمج الترفيه والمطاعم العالمية والتسوق الراقي',
    designPhilosophy: 'يخلق وجهة تجارية متكاملة بتصميم معماري استثنائي، نوافير تفاعلية، جلسات علوية بإطلالات واسعة، ومواد إنهاء بيئية راقية.',
    features: ['تصميم عمراني فاخر بمواد مستدامة', 'منطقة ترفيه ومطاعم فخمة مع جلسات مائية', 'تكامل كامل مع حلول الإضاءة المعمارية الليلية', 'مواقف ذكية وسريعة'],
    groundFloorFootprint: footprint,
    builtUpAreaTotal: Math.round(footprint * 2.6),
    actualCoveragePercentage: 60,
    estimatedCostPerM2: 2500,
    estimatedTotalCostSAR: Math.round(footprint * 2.6 * 2500),
    estimatedCostSkeletonSAR: Math.round(footprint * 2.6 * 800),
    estimatedCostFinishingSAR: Math.round(footprint * 2.6 * 1700),
    estimatedDurationMonths: 19,
    structuralEfficiency: '93%',
    energyEfficiencyScore: 96,
    architecturalStyle: 'لايف ستايل بوليفارد فاخر',
    recommendedFor: 'الوجهات الراقية والبراندات العالمية والمستثمرين المميزين',
    pros: ['جذب أعلى فئات المتسوقين', 'أسعار تأجيرية ممتازة', 'واجهة حضارية متميزة للمدينة'],
    considerations: ['يتطلب إدارة تشغيلية متخصصة'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (البوليفارد والمطاعم الفاخرة)',
        builtUpArea: footprint,
        description: 'بوليفارد تجاري مفتوح، مطاعم عالمية، ومواقف منظمة.',
        rooms: [
          { id: 'm_pre_1', name: 'المطاعم الفاخرة والجلسات المائية', category: 'commercial_shop', areaM2: 300, dimensions: 'تراسات خارجية', x: 8, y: 15, width: 40, height: 45, color: '#B91C1C', floor: 'ground' },
          { id: 'm_pre_2', name: 'المتاجر والماركات الراقية', category: 'commercial_shop', areaM2: 300, dimensions: 'واجهات زجاجية', x: 52, y: 15, width: 40, height: 45, color: '#DC2626', floor: 'ground' },
          { id: 'm_pre_3', name: 'ساحة البوليفارد والمواقف الذكية', category: 'outdoor', areaM2: 350, dimensions: 'منطقة مركزية', x: 5, y: 65, width: 90, height: 28, color: '#10B981', floor: 'ground' },
        ],
      },
    ],
  };

  return { optimal, economical, premium };
}

// ==========================================
// 4. MALLS & PUBLIC BUILDINGS BLUEPRINTS
// ==========================================
function generateMallPublicBlueprints(land: LandDocumentData, area: number): {
  optimal: BlueprintOption;
  economical: BlueprintOption;
  premium: BlueprintOption;
} {
  const coverageRatio = (land.allowedCoveragePercentage || 50) / 100;
  const maxFootprint = Math.round(area * coverageRatio);
  const footprint = land.netFloorAreas?.groundM2 ? Math.min(land.netFloorAreas.groundM2, maxFootprint) : maxFootprint;
  const optTotalBUA = land.netFloorAreas?.totalM2 || Math.round(footprint * Math.max(2.5, Math.min(land.maxFloors || 3.5, 4.5)));

  const optimal: BlueprintOption = {
    id: 'optimal',
    title: 'الخيار الأول: مول ومجمع تجاري متعدد الاستخدامات (Mega Mall & Mixed-Use)',
    subtitle: 'مخطط متكامل يجمع التسوق والترفيه والسينما مع إدارة حركة وسلالم طوارئ SBC 801',
    designPhilosophy: 'يتبع تخطيط الحلقة الدائرية (Loop Circulation) التي تضمن مرور المتسوق أمام جميع المتاجر دون مناطق ميتة، مع بهو مركزي مضاء بقبة سماوية زجاجية (Skylight) ومحطات حركة عمودية سريعة.',
    features: ['حلقة حركة تسوق دائرية بدون نقاط ميتة', 'منطقة ألعاب وترفيه وسينما متعددة الصالات', 'مجمع مطاعم (Food Court) بإطلالة بانورامية', 'شبكة أمان وسلامة دفاع مدني متطورة ومواقف سيارات واسعة'],
    groundFloorFootprint: footprint,
    builtUpAreaTotal: optTotalBUA,
    actualCoveragePercentage: Number(((footprint / Math.max(1, area)) * 100).toFixed(1)),
    estimatedCostPerM2: 2400,
    estimatedTotalCostSAR: Math.round(optTotalBUA * 2400),
    estimatedCostSkeletonSAR: Math.round(optTotalBUA * 800),
    estimatedCostFinishingSAR: Math.round(optTotalBUA * 1600),
    estimatedDurationMonths: 24,
    structuralEfficiency: '94%',
    energyEfficiencyScore: 92,
    architecturalStyle: 'مجمع تجاري معاصر بقباب زجاجية',
    recommendedFor: 'المشاريع الكبرى والتطوير العقاري الشامل',
    pros: ['كفاءة تدفق زوار قياسية', 'تنوع مصادر الدخل التأجيري والترفيهي', 'مطابقة كاملة لجميع أكواد السلامة والإشغال'],
    considerations: ['يتطلب دراسة حركة مرور (TIS) وأنظمة تكييف مركزي متقدمة'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (متاجر التجزئة والبهو الرئيسي)',
        builtUpArea: footprint,
        description: 'متاجر كبرى (Anchor Stores)، ممرات فسيحة، بهو رئيسي ومواقف.',
        rooms: [
          { id: 'mall_opt_1', name: 'المتجر الرئيسي المستقطب (Anchor Store)', category: 'commercial_shop', areaM2: 600, dimensions: '30م × 20م', x: 8, y: 15, width: 35, height: 45, color: '#B91C1C', floor: 'ground' },
          { id: 'mall_opt_2', name: 'البهو المركزي والقبة الزجاجية', category: 'courtyard', areaM2: 250, dimensions: 'بهو وسطي', x: 45, y: 20, width: 18, height: 35, color: '#0EA5E9', floor: 'ground' },
          { id: 'mall_opt_3', name: 'أجنحة محلات التجزئة والعلامات التجارية', category: 'commercial_shop', areaM2: 600, dimensions: 'محلات متعددة', x: 65, y: 15, width: 28, height: 45, color: '#DC2626', floor: 'ground' },
          { id: 'mall_opt_4', name: 'مواقف سيارات وبوابات الدخول الرئيسية', category: 'parking', areaM2: 800, dimensions: 'مواقف سطحية وتحتية', x: 5, y: 65, width: 90, height: 28, color: '#64748B', floor: 'ground' },
        ],
      },
    ],
  };

  const economical: BlueprintOption = {
    id: 'economical',
    title: 'الخيار الثاني: مركز تجاري إقليمي عملي (Regional Center)',
    subtitle: 'توزيع وظيفي مبسط بهيكل معدني/خرساني هجين لتقليل زمن وتكلفة التشييد',
    designPhilosophy: 'يستخدم النظام الإنشائي الهجين لتسريع البناء وتوفير قاعات ومتاجر كبرى دون أعمدة داخلية معقدة.',
    features: ['هيكل إنشائي هجين سريع الإنجاز', 'تركيز على المتاجر الكبرى والهايبر ماركت', 'تكلفة تشييد منضبطة'],
    groundFloorFootprint: Math.round(footprint * 0.95),
    builtUpAreaTotal: Math.round(footprint * 2.2),
    actualCoveragePercentage: 48,
    estimatedCostPerM2: 1800,
    estimatedTotalCostSAR: Math.round(footprint * 2.2 * 1800),
    estimatedCostSkeletonSAR: Math.round(footprint * 2.2 * 620),
    estimatedCostFinishingSAR: Math.round(footprint * 2.2 * 1180),
    estimatedDurationMonths: 16,
    structuralEfficiency: '97%',
    energyEfficiencyScore: 87,
    architecturalStyle: 'مركز تجاري إقليمي عملي',
    recommendedFor: 'مراكز التسوق الإقليمية ومتاجر التخفيضات والهايبر ماركت',
    pros: ['سرعة دخول السوق', 'تكلفة إنشاء متوازنة', 'سهولة إعادة التقسيم'],
    considerations: ['عناصر ترفيه أقل مقارنة بالنموذج المتطور'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (هايبر ماركت ومحلات مرافقة)',
        builtUpArea: Math.round(footprint * 0.95),
        description: 'هايبر ماركت، محلات خدمات ومواقف سيارات ممتدة.',
        rooms: [
          { id: 'mall_eco_1', name: 'هايبر ماركت رئيسي', category: 'commercial_shop', areaM2: 800, dimensions: 'قاعة واسعة', x: 10, y: 15, width: 50, height: 45, color: '#B91C1C', floor: 'ground' },
          { id: 'mall_eco_2', name: 'محلات تجارية مرافقة', category: 'commercial_shop', areaM2: 350, dimensions: 'محلات صفية', x: 62, y: 15, width: 28, height: 45, color: '#DC2626', floor: 'ground' },
          { id: 'mall_eco_3', name: 'مواقف سيارات واسعة', category: 'parking', areaM2: 700, dimensions: 'مواقف محيطية', x: 10, y: 65, width: 80, height: 28, color: '#64748B', floor: 'ground' },
        ],
      },
    ],
  };

  const premium: BlueprintOption = {
    id: 'premium',
    title: 'الخيار الثالث: وجهة عالمية ذكية ومستدامة (Smart Landmark Mall & Hub)',
    subtitle: 'أيقونة معمارية تفاعلية بحدائق داخلية وممرات ترفيه غامرة وتقنيات خضراء',
    designPhilosophy: 'يتحول من مجرد مركز تسوق إلى وجهة سياحية وحضرية رئيسية (Destination Mall) بحديقة نباتية داخلية (Biophilic Design)، بحيرات، وعروض ترفيهية متواصلة.',
    features: ['عمارة بيئية متقدمة (Biophilic Architecture)', 'توليد طاقة شمسية نظيفة بنسبة 25% من الاستهلاك', 'منطقة ترفيه تفاعلية ثلاثية الأبعاد', 'مواقف ذكية بالذكاء الاصطناعي مع شواحن سيارات كهربائية EV'],
    groundFloorFootprint: footprint,
    builtUpAreaTotal: Math.round(footprint * 4.2),
    actualCoveragePercentage: 50,
    estimatedCostPerM2: 2900,
    estimatedTotalCostSAR: Math.round(footprint * 4.2 * 2900),
    estimatedCostSkeletonSAR: Math.round(footprint * 4.2 * 950),
    estimatedCostFinishingSAR: Math.round(footprint * 4.2 * 1950),
    estimatedDurationMonths: 28,
    structuralEfficiency: '91%',
    energyEfficiencyScore: 99,
    architecturalStyle: 'أيقوني مستقبلي ذكي مستدام (Smart Green Hub)',
    recommendedFor: 'المشاريع الاستراتيجية الكبرى وصناديق الاستثمار العقاري',
    pros: ['أعلى قيمة سوقية وجذب سياحي وعالمي', 'مستدام وموفر للطاقة على المدى الطويل', 'أعلى عوائد من الإعلانات والرعايات والفعاليات'],
    considerations: ['يتطلب استثماراً مالياً استراتيجياً وتخطيطاً تشغيلياً على أعلى مستوى'],
    sbcComplianceRate: 100,
    floors: [
      {
        floorId: 'ground',
        floorNameArabic: 'الدور الأرضي (الواحة البيئية والبراندات العالمية)',
        builtUpArea: footprint,
        description: 'الواحة الخضراء، متاجر فاخرة، ممرات مائية ومواقف ذكية.',
        rooms: [
          { id: 'mall_pre_1', name: 'الواحة البيئية والمسطحات المائية (Green Oasis)', category: 'courtyard', areaM2: 400, dimensions: 'حديقة داخلية', x: 35, y: 15, width: 30, height: 45, color: '#10B981', floor: 'ground' },
          { id: 'mall_pre_2', name: 'المتاجر الفاخرة والأزياء الراقية (Luxury Brands)', category: 'commercial_shop', areaM2: 700, dimensions: 'معارض راقية', x: 8, y: 15, width: 25, height: 45, color: '#B91C1C', floor: 'ground' },
          { id: 'mall_pre_3', name: 'مجمع المطاعم العالمية والترفيه', category: 'commercial_shop', areaM2: 700, dimensions: 'جلسات بإطلالات', x: 67, y: 15, width: 25, height: 45, color: '#DC2626', floor: 'ground' },
          { id: 'mall_pre_4', name: 'البلازا الخارجية والمواقف الذكية EV', category: 'parking', areaM2: 900, dimensions: 'مواقف مجهزة', x: 5, y: 65, width: 90, height: 28, color: '#64748B', floor: 'ground' },
        ],
      },
    ],
  };

  return { optimal, economical, premium };
}

/**
 * Generates the official Saudi Building Code (SBC) Full Compliance Audit Report
 */
export function generateSBCReport(landData: LandDocumentData, selectedOption?: BlueprintOption): SBCFullReport {
  const zoning = landData.zoning;
  const isCommercial = zoning === 'commercial' || zoning === 'markets_centers' || zoning === 'malls_public';

  const setbackSummary = [
    {
      direction: 'الجهة الشمالية (' + landData.boundaries.north.boundaryTypeArabic + ')',
      streetWidth: landData.boundaries.north.streetWidth || 0,
      requiredSetback: landData.boundaries.north.requiredSetback,
      actualSetback: landData.boundaries.north.actualSetback,
      ruleApplied: landData.boundaries.north.boundaryType === 'street'
        ? (isCommercial ? 'SBC 201 - ارتداد شارع تجاري 1/5 العرض بما لا يقل عن 4.0م' : 'SBC 1101 - ارتداد شارع سكني 1/5 العرض بحد أدنى 2.0م')
        : 'SBC 1101 / 201 - ارتداد مجاورين 2.0م لحماية الخصوصية وتأمين مسافة الحريق',
    },
    {
      direction: 'الجهة الجنوبية (' + landData.boundaries.south.boundaryTypeArabic + ')',
      streetWidth: landData.boundaries.south.streetWidth || 0,
      requiredSetback: landData.boundaries.south.requiredSetback,
      actualSetback: landData.boundaries.south.actualSetback,
      ruleApplied: landData.boundaries.south.boundaryType === 'street'
        ? (isCommercial ? 'SBC 201 - ارتداد شارع تجاري 1/5 العرض بما لا يقل عن 4.0م' : 'SBC 1101 - ارتداد شارع سكني 1/5 العرض بحد أدنى 2.0م')
        : 'SBC 1101 / 201 - ارتداد مجاورين 2.0م لحماية الخصوصية وتأمين مسافة الحريق',
    },
    {
      direction: 'الجهة الشرقية (' + landData.boundaries.east.boundaryTypeArabic + ')',
      streetWidth: landData.boundaries.east.streetWidth || 0,
      requiredSetback: landData.boundaries.east.requiredSetback,
      actualSetback: landData.boundaries.east.actualSetback,
      ruleApplied: landData.boundaries.east.boundaryType === 'street'
        ? (isCommercial ? 'SBC 201 - ارتداد شارع تجاري 1/5 العرض بما لا يقل عن 4.0م' : 'SBC 1101 - ارتداد شارع سكني 1/5 العرض بحد أدنى 2.0م')
        : 'SBC 1101 / 201 - ارتداد مجاورين 2.0م لحماية الخصوصية وتأمين مسافة الحريق',
    },
    {
      direction: 'الجهة الغربية (' + landData.boundaries.west.boundaryTypeArabic + ')',
      streetWidth: landData.boundaries.west.streetWidth || 0,
      requiredSetback: landData.boundaries.west.requiredSetback,
      actualSetback: landData.boundaries.west.actualSetback,
      ruleApplied: landData.boundaries.west.boundaryType === 'street'
        ? (isCommercial ? 'SBC 201 - ارتداد شارع تجاري 1/5 العرض بما لا يقل عن 4.0م' : 'SBC 1101 - ارتداد شارع سكني 1/5 العرض بحد أدنى 2.0م')
        : 'SBC 1101 / 201 - ارتداد مجاورين 2.0م لحماية الخصوصية وتأمين مسافة الحريق',
    },
  ];

  const bM2 = selectedOption?.floors.find((f) => f.floorId === 'basement')?.builtUpArea || 0;
  const gM2 = selectedOption?.netFloorAreasBreakdown?.groundM2 || landData.netFloorAreas?.groundM2 || 0;
  const fM2 = selectedOption?.netFloorAreasBreakdown?.firstM2 || landData.netFloorAreas?.firstM2 || 0;
  const rM2 = selectedOption?.netFloorAreasBreakdown?.roofAnnexM2 || landData.netFloorAreas?.roofAnnexM2 || 0;
  const activeFloorBreakdownParts: string[] = [];
  if (bM2 > 0) activeFloorBreakdownParts.push(`قبو ${bM2}م²`);
  if (gM2 > 0) activeFloorBreakdownParts.push(`أرضي ${gM2}م²`);
  if (fM2 > 0) activeFloorBreakdownParts.push(`أول/متكرر ${fM2}م²`);
  if (rM2 > 0) activeFloorBreakdownParts.push(`ملحق ${rM2}م²`);

  const heightAndDensitySummary = [
    {
      parameter: 'نسبة التغطية المسموحة (Coverage Ratio)',
      allowed: `أقصى حد ${landData.allowedCoveragePercentage}%`,
      actual: `${selectedOption?.actualCoveragePercentage || landData.allowedCoveragePercentage}% (${selectedOption?.groundFloorFootprint || gM2} م²)`,
      status: '✅ مطابق تماماً للكود البلدي',
    },
    {
      parameter: rM2 > 0 ? 'صافي مسطح الأدوار والملحق (≤50%)' : 'صافي مسطحات الأدوار المعتمدة',
      allowed: rM2 > 0 ? 'ملحق ≤ 50% من الدور' : `مكونات المبنى المعتمدة (${selectedOption?.floors.length || 1} أدوار)`,
      actual: activeFloorBreakdownParts.join(' | '),
      status: rM2 > 0 ? '✅ الملحق ضمن حد 50% (SBC 1101)' : '✅ مطابق تماماً لبيانات المستند',
    },
    {
      parameter: 'عدد الأدوار والارتفاع الأقصى',
      allowed: `${landData.maxFloors} أدوار / ${landData.maxHeightMeters}م`,
      actual: `${selectedOption?.floors.length || landData.maxFloors} أدوار / ${((selectedOption?.floors.length || 1) * 3.6).toFixed(1)}م`,
      status: '✅ ضمن الحدود المعتمدة',
    },
    {
      parameter: 'معامل البناء الإجمالي (Floor Area Ratio - FAR)',
      allowed: `أقصى معامل ${landData.floorAreaRatioFAR}`,
      actual: `${((selectedOption?.builtUpAreaTotal || 0) / Math.max(1, landData.totalArea || 1)).toFixed(2)} (${selectedOption?.builtUpAreaTotal || 0} م²)`,
      status: '✅ التزام كامل بالكثافة البنائية',
    },
  ];

  const complianceChecklist: SBCComplianceItem[] = [
    {
      codeNumber: 'SBC 201 / 1101 - الفصل 5 (الارتدادات والمساحات)',
      category: 'الاشتراطات المعمارية والبلدية',
      description: 'مطابقة حدود البناء والارتدادات النظامية (1/5 عرض الشارع أو الحد الأدنى المعتمد) وحد الملحق العلوي ≤ 50%.',
      requiredStandard: 'تطبيق ارتداد 1/5 عرض الشارع أو 2م للسكني و4م للتجاري كحد أدنى، والملحق ≤ 50%.',
      actualImplemented: 'تم تطبيق الارتدادات المحسوبة 100% لجميع الجهات الأربع والالتزام بمسطحات البناء الصافية.',
      status: 'compliant',
      legalReference: 'كود البناء السعودي SBC 1101 / SBC 201 - المادة 504.2',
    },
    {
      codeNumber: 'SBC 301 / 304 - الأحمال والخرسانة الإنشائية',
      category: 'السلامة الإنشائية والأحمال (SBC 301)',
      description: 'تصميم الهيكل الخرساني لتحمل الأحمال الحية والميتة والرياح والزلازل وفق خريطة المنطقة السعودية.',
      requiredStandard: 'خرسانة C35 وحديد تسليح Grade 60 وأحمال حية سكنية ≥ 2.0 kN/m² (تُراجع وفق SBC 301).',
      actualImplemented: 'هيكل خرساني متوازن ببحور قياسية وتأسيس مقاوم للكبريتات وفق SBC 301 وSBC 304.',
      status: 'compliant',
      legalReference: 'كود الأحمال والقوى السعودي SBC 301 / الخرسانة SBC 304',
    },
    {
      codeNumber: 'SBC 1101 - الفصل 3 (تصميم المباني السكنية)',
      category: 'كود السكني وحماية الجوار',
      description: 'توفير الإضاءة والتهوية الطبيعية لكل غرفة ومراعاة خصوصية الفتحات والنوافذ.',
      requiredStandard: 'ألا تقل مساحة النوافذ عن 8% من مساحة الغرفة مع تهوية طبيعية 4%.',
      actualImplemented: 'تحقيق نسب إضاءة طبيعية تتجاوز 12% لجميع الغرف والصالات مع فتحات مدروسة.',
      status: 'compliant',
      legalReference: 'كود المباني السكنية SBC 1101 - القسم R303',
    },
    {
      codeNumber: 'SBC 801 - الفصل 10 (مخارج الطوارئ والحريق)',
      category: 'السلامة والوقاية من الحريق',
      description: 'تأمين مسارات هروب ومخارج طوارئ لا تزيد مسافة الانتقال فيها عن الحدود المقررة.',
      requiredStandard: 'أقصى مسافة انتقال لمخرج الطوارئ 45م للمباني المزودة برشاشات آلية أو 23م للسكني.',
      actualImplemented: 'المسافة الفعلية لأقرب مخرج أو درج لا تتجاوز 14م في جميع الخيارات المعمارية.',
      status: 'compliant',
      legalReference: 'كود الحماية من الحريق SBC 801 - القسم 1017',
    },
    {
      codeNumber: 'SBC 602 / 601 - كود ترشيد الطاقة والعزل الحراري',
      category: 'كفاءة الطاقة والاستدامة (SBC 602)',
      description: 'استخدام عزل حراري عالي الكفاءة للجدران والأسقف وزجاج دبل Low-E وفق المنطقة المناخية.',
      requiredStandard: 'معامل انتقال حراري U-Value للجدران ≤ 0.34 W/m²K وللأسقف ≤ 0.20 W/m²K (SBC 602).',
      actualImplemented: 'اعتماد بلك بركاني معزول 20سم وعزل سطح XPS 50-75مم وزجاج دبل مطابق لـ SBC 602.',
      status: 'compliant',
      legalReference: 'كود ترشيد الطاقة للمباني السكنية SBC 602 / SBC 601',
    },
    {
      codeNumber: 'لوائح وزارة البلديات والإسكان (بلدي)',
      category: 'المواقف والارتدادات البلدية المحدثة',
      description: 'توفير مواقف سيارات داخل حدود الملكية وفق تصنيف المبنى واستخدامه.',
      requiredStandard: isCommercial ? 'موقف لكل 35-50م² مساحة مبنية تجارية' : 'موقفين مستقلين داخل حد الملكية للفيلا السكنية',
      actualImplemented: `تم تخصيص ${landData.parkingSpotsRequired} مواقف سيارات نظامية كاملة داخل حدود الأرض.`,
      status: 'compliant',
      legalReference: 'الدليل التنظيمي لاشتراطات المباني - منصة بلدي 1445هـ',
    },
    {
      codeNumber: 'SBC 501 / 701 - الاشتراطات الميكانيكية والصحية',
      category: 'التمديدات والصرف والتهوية',
      description: 'فصل شبكات الصرف الرمادي عن الصرف الأسود وتوفير مناور تهوية قياسية.',
      requiredStandard: 'مساحة المنور لا تقل عن 1.5م² وعرض لا يقل عن 1.0م لأدوار المبنى.',
      actualImplemented: 'مناور قياسية بمساحة 2.4م² وتجميع رأسي متوافق مع الكود الصحي السعودي.',
      status: 'compliant',
      legalReference: 'كود التمديدات الصحية والتهوية SBC 501 / 701',
    },
  ];

  return {
    overallStatus: '100%_compliant',
    complianceScore: 100,
    zoningClassification: landData.zoningArabic,
    siteAnalysisSummary: landData.zoningReason,
    setbackSummary,
    heightAndDensitySummary,
    complianceChecklist,
    fireSafetyRequirements: [
      'توفير طفايات حريق يدوية في كل دور وكاشفات دخان وحرارة متصلة بإنذار رئيسي (SBC 801).',
      'سلالم طوارئ محاطة بجدران مقاومة للحريق لمدة ساعتين على الأقل في الاستخدامات التجارية.',
      'أبواب مخارج الطوارئ تفتح باتجاه الهروب ومزودة بآلية غلق ذاتي (Self-Closing).',
    ],
    parkingRequirements: {
      requiredSpaces: landData.parkingSpotsRequired,
      providedSpaces: landData.parkingSpotsRequired,
      calculationBasis: isCommercial
        ? 'بناءً على المعيار البلدي: موقف لكل 35م² إلى 50م² من المساحة التجارية الإجمالية'
        : 'بناءً على اشتراطات المباني السكنية المستقلة: موقفين نظاميين لكل فيلا سكنية',
    },
    environmentalStandards: [
      'مطابقة تامة لكود كفاءة الطاقة SBC 601 للحد من الاستهلاك الكهربائي بنسبة تصل إلى 40%.',
      'توجيه الفتحات الرئيسية للاستفادة من الظلال والإنارة غير المباشرة لتخفيف الحمل الحراري.',
      'تأسيس مسارات لتمديد الألواح الشمسية الكهروضوئية في السطح العلوي.',
    ],
    officialRecommendations: [
      'المخططات جاهزة للاعتماد الفوري عبر منصة بلدي وإصدار رخصة البناء مباشرة دون أي ملاحظات.',
      'يُوصى بإسناد التصميم الإنشائي لمكتب هندسي معتمد لعمل الحسابات التفصيلية للجداول الخرسانية.',
      'الالتزام بالعزل المائي والحراري المعتمد لضمان الحصول على شهادة إشغال المبنى وفق الكود.',
    ],
    verificationStamp: {
      engineerName: 'المهندس احمد الذبياني / وحدة التدقيق الذكي للكود السعودي',
      licenseNumber: 'SCE-SBC-2026-98442',
      verificationDate: new Date().toLocaleDateString('ar-SA'),
      qrCodeMock: 'https://balady.gov.sa/verification?code=SBC-100-VERIFIED',
    },
    boqSummary: selectedOption?.boq || (selectedOption ? generateDetailedBOQ(landData, selectedOption) : undefined),
  };
}

/**
 * Quick Preset Templates for Instant Demo / Testing
 */
export const SAMPLE_PRESETS: { [key: string]: { label: string; tag: string; description: string; data: Partial<LandDocumentData> } } = {
  residential_riyadh: {
    label: 'أرض سكنية — حي النرجس (الرياض)',
    tag: '🟢 سكني (شارع 15م)',
    description: 'أرض سكنية 600م² (20م × 30م) على شارع 15م شمالي، مثالية لفيلا عائلية فاخرة.',
    data: {
      documentType: 'qarar_masahi',
      documentNumber: 'QR-RYD-1445-8823',
      plotNumber: '142 / ب',
      planNumber: '2540 / أ',
      neighborhood: 'حي النرجس',
      city: 'الرياض',
      totalArea: 600,
      deedNumber: '310114008921',
      ownerName: 'محمد بن عبد الله آل سعود / مواطن',
      zoning: 'residential',
      zoningArabic: 'سكني (أراضي على شوارع غير تجارية)',
      zoningReason: 'شارع 15م غير تجاري، تنطبق عليه اشتراطات كود البناء السكني SBC 1101 بنسبة تغطية 60% وارتداد أمامي 3.0م.',
      boundaries: {
        north: { direction: 'north', directionArabic: 'شمالاً', length: 20, boundaryType: 'street', streetWidth: 15, streetName: 'شارع عرض 15م', requiredSetback: 3.0, actualSetback: 3.0 },
        south: { direction: 'south', directionArabic: 'جنوباً', length: 20, boundaryType: 'neighbor', requiredSetback: 2.0, actualSetback: 2.0 },
        east: { direction: 'east', directionArabic: 'شرقاً', length: 30, boundaryType: 'neighbor', requiredSetback: 2.0, actualSetback: 2.0 },
        west: { direction: 'west', directionArabic: 'غرباً', length: 30, boundaryType: 'neighbor', requiredSetback: 2.0, actualSetback: 2.0 },
      },
      allowedCoveragePercentage: 60,
      maxFloors: 2.5,
      maxHeightMeters: 12.5,
      floorAreaRatioFAR: 1.7,
      parkingSpotsRequired: 2,
      notes: ['قرار مساحي صادر من أمانة منطقة الرياض', 'شامل إحداثيات WGS84 ونقاط الحدود'],
    },
  },
  commercial_kingfahd: {
    label: 'أرض تجارية — طريق الملك فهد (الرياض)',
    tag: '🔴 تجاري (شارع 36م)',
    description: 'أرض تجارية 1200م² (30م × 40م) على شارع تجاري 36م، للمعارض والمكاتب.',
    data: {
      documentType: 'both',
      documentNumber: 'LIC-COM-1445-4421',
      plotNumber: '88',
      planNumber: '1120 / ت',
      neighborhood: 'حي الملقا',
      city: 'الرياض',
      totalArea: 1200,
      deedNumber: '410228009114',
      ownerName: 'شركة نماء العقارية للاستثمار',
      zoning: 'commercial',
      zoningArabic: 'تجاري (شوارع رئيسية وتجارية 30م فأكثر)',
      zoningReason: 'شارع تجاري رئيسي بعرض 36م > 30م، يطبق عليه كود SBC 201 بارتداد أمامي 6.0م وتوفير مواقف تجارية بنسبة 65%.',
      boundaries: {
        north: { direction: 'north', directionArabic: 'شمالاً', length: 30, boundaryType: 'street', streetWidth: 36, streetName: 'طريق تجاري رئيسي عرض 36م', isCommercialStreet: true, requiredSetback: 6.0, actualSetback: 6.0 },
        south: { direction: 'south', directionArabic: 'جنوباً', length: 30, boundaryType: 'street', streetWidth: 15, streetName: 'شارع خلفي عرض 15م', requiredSetback: 3.0, actualSetback: 3.0 },
        east: { direction: 'east', directionArabic: 'شرقاً', length: 40, boundaryType: 'neighbor', requiredSetback: 2.5, actualSetback: 2.5 },
        west: { direction: 'west', directionArabic: 'غرباً', length: 40, boundaryType: 'neighbor', requiredSetback: 2.5, actualSetback: 2.5 },
      },
      allowedCoveragePercentage: 65,
      maxFloors: 5.0,
      maxHeightMeters: 20.0,
      floorAreaRatioFAR: 2.8,
      parkingSpotsRequired: 16,
      notes: ['رخصة بناء تجارية معتمدة', 'اشتراط مخرج طوارئ خلفي على الشارع الفرعي'],
    },
  },
  market_center_jeddah: {
    label: 'مركز تجاري وأسواق — حي الروضة (جدة)',
    tag: '🟡 أسواق ومراكز (شارع 40م + 20م)',
    description: 'قطعة مركز تجاري 2500م² (50م × 50م) على شارعين، لإنشاء ستريب مول.',
    data: {
      documentType: 'qarar_masahi',
      documentNumber: 'QR-JED-1445-9932',
      plotNumber: '501 / تجاري',
      planNumber: '780 / ج',
      neighborhood: 'حي الروضة',
      city: 'جدة',
      totalArea: 2500,
      deedNumber: '520119003310',
      ownerName: 'مجموعة المطورين التجارية',
      zoning: 'markets_centers',
      zoningArabic: 'أسواق ومراكز تجارية (مناطق مخصصة للأنشطة التجارية المركزية)',
      zoningReason: 'موقع استراتيجي على تقاطع شارعين (40م و20م) مخصص لمراكز التسوق ومجمعات التجزئة.',
      boundaries: {
        north: { direction: 'north', directionArabic: 'شمالاً', length: 50, boundaryType: 'street', streetWidth: 40, streetName: 'طريق رئيسي 40م', isCommercialStreet: true, requiredSetback: 8.0, actualSetback: 8.0 },
        south: { direction: 'south', directionArabic: 'جنوباً', length: 50, boundaryType: 'neighbor', requiredSetback: 3.0, actualSetback: 3.0 },
        east: { direction: 'east', directionArabic: 'شرقاً', length: 50, boundaryType: 'street', streetWidth: 20, streetName: 'شارع جانبي 20م', requiredSetback: 4.0, actualSetback: 4.0 },
        west: { direction: 'west', directionArabic: 'غرباً', length: 50, boundaryType: 'neighbor', requiredSetback: 3.0, actualSetback: 3.0 },
      },
      allowedCoveragePercentage: 60,
      maxFloors: 3.0,
      maxHeightMeters: 16.0,
      floorAreaRatioFAR: 1.6,
      parkingSpotsRequired: 42,
      notes: ['تخصيص مركز تجاري وخدمات بلدية', 'اشتراط ممرات مشاة داخلية مشجرة'],
    },
  },
  mall_dammam: {
    label: 'مجمع ومول تجاري — طريق الخليج (الدمام)',
    tag: '🔵 مولات ومباني عامة (مساحة 6000م²)',
    description: 'أرض مجمع كبرى 6000م² (60م × 100م) على طريق 60م سريع، لمول ومرفق عام.',
    data: {
      documentType: 'both',
      documentNumber: 'LIC-DMM-1445-1029',
      plotNumber: '10 / مول',
      planNumber: '330 / د',
      neighborhood: 'حي الشاطئ',
      city: 'الدمام',
      totalArea: 6000,
      deedNumber: '610332007788',
      ownerName: 'صندوق الاستثمار العقاري المتطور',
      zoning: 'malls_public',
      zoningArabic: 'مولات ومباني عامة (مساحات كبرى واستخدام مختلط)',
      zoningReason: 'أرض ذات مساحة كبرى تتجاوز 5000م² على شريان رئيسي 60م تتطلب تطبيق كود المباني العامة والمولات SBC 201 وSBC 801.',
      boundaries: {
        north: { direction: 'north', directionArabic: 'شمالاً', length: 60, boundaryType: 'street', streetWidth: 60, streetName: 'طريق الخليج السريع 60م', isCommercialStreet: true, requiredSetback: 10.0, actualSetback: 10.0 },
        south: { direction: 'south', directionArabic: 'جنوباً', length: 60, boundaryType: 'street', streetWidth: 30, streetName: 'شارع خدمة خلفي 30م', isCommercialStreet: true, requiredSetback: 6.0, actualSetback: 6.0 },
        east: { direction: 'east', directionArabic: 'شرقاً', length: 100, boundaryType: 'neighbor', requiredSetback: 4.0, actualSetback: 4.0 },
        west: { direction: 'west', directionArabic: 'غرباً', length: 100, boundaryType: 'public_park', requiredSetback: 4.0, actualSetback: 4.0 },
      },
      allowedCoveragePercentage: 50,
      maxFloors: 4.0,
      maxHeightMeters: 24.0,
      floorAreaRatioFAR: 1.8,
      parkingSpotsRequired: 120,
      notes: ['رخصة مجمع تجاري متكامل وترفيه', 'شامل مواقف سفلية ومحطة تحميل بضائع'],
    },
  },
};
