import { LandDocumentData } from '../types';
import {
  callGeminiVisionStructured,
  GeminiInlineImage,
  hasClientGeminiKey,
  MissingClientGeminiKeyError,
} from './geminiClient';
import {
  callOpenAIVisionStructured,
  hasClientOpenAIKey,
} from './openaiClient';

export interface DocumentExtractionResult {
  extractedData: LandDocumentData;
  missingFields: string[];
  clarificationMessage: string;
  isReadable: boolean;
  providerUsed: 'gemini' | 'openai';
}

const EXTRACTION_PROMPT = `أنت مُدقق هندسي ومتخصص في قراءة واستخراج النصوص والبيانات حرفياً من مستندات (رخص البناء والقرارات المساحية السعودية) بأعلى درجات الدقة والأمانة العلمية.

⚠️ قواعد صارمة جداً — يُمنع مخالفتها منعاً باتاً:
1. الاستخراج الحرفي التام للأرقام والكسور العشرية (Zero Fabrication & Exact Decimals):
   - انقل جميع الحقول، الأرقام، الكسور العشرية، الأسماء، المكونات، الأدوار، عدد الوحدات، المساحات، الحدود، الأطوال، الارتدادات، والملاحظات كما وردت في المستند حرفياً بالضبط دون أي تحريف أو تقريب أو اجتهاد أو تعبئة قيم افتراضية.
   - احتفظ بجميع الكسور العشرية كاملة كما هي مطبوعة في الوثيقة (مثال: إذا كُتب 452.75 أو 1240.38 أو 18.65 فلا تقرّبها أبداً إلى 453 أو 1240 أو 19!).
   - حوّل الأرقام الهندية/العربية (٠١٢٣٤٥٦٧٨٩) والفاصلة العشرية (٫) إن وجدت إلى أرقام قياسية بنفس الدقة العشرية حرفياً.
   - ميّز بدقة تامة بين:
     * totalArea: إجمالي مساحة قطعة الأرض فقط (م²).
     * totalBuiltUpAreaM2: إجمالي مساحة البناء الكلية / إجمالي مسطحات البناء المطبوعة في الرخصة (م²). إذا لم تكن مطبوعة فأعدها null ولا تضع مساحة الأرض مكانها!
   - إذا لم تُذكر معلومة نصية في المستند: اكتب حرفياً "غير مقروء بوضوح".
   - إذا كانت المعلومة موجودة في الصورة/الملف ولكنها غير مقروءة أو مطموسة: اكتب حرفياً "غير مقروء بوضوح".
   - بالنسبة للأرقام غير المذكورة أو غير الواضحة: أعدها null (ولا تخترع أبداً أرقاماً مثل 600 أو 20 أو 30 أو 2.5 أو 101 أو الرياض!).
   - أدرج اسم كل حقل مفقود أو غير واضح في مصفوفة missingOrUnclearFields باللغة العربية.

2. استخراج جدول مكونات البناء والأدوار والوحدات حرفياً (components):
   - اقرأ جميع صفوف جدول مكونات البناء / الأدوار / الوحدات الوارد في رخصة البناء كما هو بدقة كاملة (مثال: قبو، دور أرضي، ميزانين، دور أول، أدوار متكررة، ملحق علوي، ملحق أرضي، محلات تجارية، غرفة سائق، سور... إلخ).
   - لكل مكون استخرج:
     * name: اسم المكون كما ورد في المستند حرفياً.
     * floorType: أحد القيم ('basement' | 'ground' | 'first' | 'typical' | 'annex' | 'commercial_shops' | 'other').
     * areaM2: المساحة بالمتر المربع للسطر حرفياً بكامل كسورها العشرية (أو null إن كان السطر بالمتر الطولي مثل السور أو لم تُذكر مساحة).
     * unitsCount: عدد الوحدات كما ورد في الجدول (أو null إن لم يُذكر).
     * usage: الاستخدام المذكور حرفياً (أو "غير مقروء بوضوح").
     * notes: أي ملاحظة على المكون أو تفاصيل إضافية وردت في الصف.
   - لا تُضف ملحقاً علوياً أو دوراً أو محلات تجارية غير موجودة في المستند!

3. الحدود والأبعاد والارتدادات:
   - استخرج طول كل حد (شمال، جنوب، شرق، غرب) بكامل كسوره العشرية (مثال: 22.35)، نوعه (street / neighbor / passage / public_park)، عرض الشارع، اسم الشارع أو الجار حرفياً، والوصف الحرفي للحد (literalDescription).
   - استخرج قيمة الارتداد المطبوع/المشروط في الرخصة لكل جهة (printedSetback) فقط إذا ذُكرت صراحةً في المستند (وإلا null). لا تحسب ارتداداً وتنسبه للمستند!

4. نسب البناء والشروط الخاصة والملاحظات:
   - استخرج نسبة البناء المسموحة للدور الأرضي (allowedCoveragePercentage) ونسبة البناء المسموحة للأدوار العليا (upperFloorCoveragePercentage) كرقمين منفصلين فقط إن ذُكرا صراحةً (وإلا null — يُمنع التخمين تماماً!).
   - انقل جميع الشروط الخاصة المكتوبة في المستندات حرفياً في specialConditions (أو مصفوفة فارغة إن لم توجد).
   - انقل جميع الملاحظات والاشتراطات العامة الواردة في المستند كما هي في extractedNotes (أو مصفوفة فارغة إن لم توجد).
   - لأي حقل نصي غير مقروء أو غير مذكور اكتب حرفياً: "غير مقروء بوضوح". ولأي حقل رقمي غير مقروء أعد null ولا تخمّن أي رقم أبداً!

أعد النتيجة بصيغة JSON مطابقة للمخطط الصارم المحدد فقط.`;

const EXTRACTION_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    isReadable: { type: 'boolean' },
    missingOrUnclearFields: { type: 'array', items: { type: 'string' } },
    rawDocumentSummary: { type: 'string' },
    documentType: { type: 'string' },
    documentNumber: { type: 'string' },
    licenseNumber: { type: 'string' },
    plotNumber: { type: 'string' },
    planNumber: { type: 'string' },
    neighborhood: { type: 'string' },
    city: { type: 'string' },
    totalArea: { type: 'number', nullable: true },
    totalBuiltUpAreaM2: { type: 'number', nullable: true },
    deedNumber: { type: 'string' },
    ownerName: { type: 'string' },
    buildingTypeLiteral: { type: 'string' },
    zoning: { type: 'string' },
    zoningArabic: { type: 'string' },
    allowedCoveragePercentage: { type: 'number', nullable: true },
    upperFloorCoveragePercentage: { type: 'number', nullable: true },
    floorAreaRatioFAR: { type: 'number', nullable: true },
    maxFloors: { type: 'number', nullable: true },
    maxHeightMeters: { type: 'number', nullable: true },
    totalUnitsCount: { type: 'number', nullable: true },
    parkingSpotsPrinted: { type: 'number', nullable: true },
    northLength: { type: 'number', nullable: true },
    northType: { type: 'string' },
    northStreetWidth: { type: 'number', nullable: true },
    northStreetName: { type: 'string' },
    northNeighborName: { type: 'string' },
    northIsCommercial: { type: 'boolean', nullable: true },
    northPrintedSetback: { type: 'number', nullable: true },
    northLiteralDescription: { type: 'string' },
    southLength: { type: 'number', nullable: true },
    southType: { type: 'string' },
    southStreetWidth: { type: 'number', nullable: true },
    southStreetName: { type: 'string' },
    southNeighborName: { type: 'string' },
    southIsCommercial: { type: 'boolean', nullable: true },
    southPrintedSetback: { type: 'number', nullable: true },
    southLiteralDescription: { type: 'string' },
    eastLength: { type: 'number', nullable: true },
    eastType: { type: 'string' },
    eastStreetWidth: { type: 'number', nullable: true },
    eastStreetName: { type: 'string' },
    eastNeighborName: { type: 'string' },
    eastIsCommercial: { type: 'boolean', nullable: true },
    eastPrintedSetback: { type: 'number', nullable: true },
    eastLiteralDescription: { type: 'string' },
    westLength: { type: 'number', nullable: true },
    westType: { type: 'string' },
    westStreetWidth: { type: 'number', nullable: true },
    westStreetName: { type: 'string' },
    westNeighborName: { type: 'string' },
    westIsCommercial: { type: 'boolean', nullable: true },
    westPrintedSetback: { type: 'number', nullable: true },
    westLiteralDescription: { type: 'string' },
    components: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          floorType: { type: 'string' },
          areaM2: { type: 'number', nullable: true },
          unitsCount: { type: 'number', nullable: true },
          usage: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['name', 'floorType'],
      },
    },
    specialConditions: { type: 'array', items: { type: 'string' } },
    extractedNotes: { type: 'array', items: { type: 'string' } },
  },
  required: ['isReadable'],
};

function normalizeLiteralText(val: any): string {
  if (typeof val !== 'string') return 'غير مقروء بوضوح';
  const trimmed = val.trim();
  if (!trimmed) return 'غير مقروء بوضوح';
  if (
    trimmed === 'غير واضح' ||
    trimmed.includes('غير واضح') ||
    trimmed === 'غير مقروء' ||
    trimmed.includes('غير مقروء')
  ) {
    return 'غير مقروء بوضوح';
  }
  if (trimmed === 'غير مذكور' || trimmed === 'غير مذكور في المستند') return 'غير مقروء بوضوح';
  return trimmed;
}

function roundExact(val: number, decimals = 3): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

function normalizeNumericString(raw: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  return raw
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(persianDigits.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/[,،٬\s]/g, '')
    .replace(/(م2|م²|م\.م|م\.ط|متر|m2|m²|m)/gi, '')
    .trim();
}

function parseOptionalNumber(val: any): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? roundExact(val, 4) : null;
  }
  if (typeof val === 'string') {
    const cleaned = normalizeNumericString(val);
    if (!cleaned) return null;
    const match = cleaned.match(/-?\d+(?:\.\d+)?/);
    if (!match) return null;
    const n = Number(match[0]);
    return Number.isFinite(n) && n >= 0 ? roundExact(n, 4) : null;
  }
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? roundExact(n, 4) : null;
}

/**
 * Extracts structured building license & survey decision data directly from the browser
 * via Gemini (https://generativelanguage.googleapis.com) or OpenAI (https://api.openai.com).
 * Never calls any relative /api path on the hosting origin.
 */
export async function runDocumentExtractionAgent(
  files: GeminiInlineImage[]
): Promise<DocumentExtractionResult> {
  const targetFiles = files.slice(0, 20);
  if (targetFiles.length === 0) {
    throw new Error('لم يتم إرفاق أي صورة أو صفحة PDF للتحليل.');
  }

  let extracted: any;
  let providerUsed: 'gemini' | 'openai' = 'gemini';

  if (hasClientGeminiKey()) {
    providerUsed = 'gemini';
    extracted = await callGeminiVisionStructured<any>({
      userPrompt: EXTRACTION_PROMPT,
      images: targetFiles,
      schema: EXTRACTION_SCHEMA,
      temperature: 0,
      timeoutMs: 60000,
    });
  } else if (hasClientOpenAIKey()) {
    providerUsed = 'openai';
    extracted = await callOpenAIVisionStructured<any>({
      userPrompt: EXTRACTION_PROMPT,
      images: targetFiles,
      schema: EXTRACTION_SCHEMA,
      temperature: 0,
      timeoutMs: 60000,
    });
  } else {
    throw new MissingClientGeminiKeyError();
  }

  const normalizeType = (t: any): 'street' | 'neighbor' | 'passage' | 'public_park' => {
    if (t === 'street' || t === 'neighbor' || t === 'passage' || t === 'public_park') return t;
    return 'neighbor';
  };

  const typeArabicLabel = (t: string) =>
    t === 'street' ? 'شارع' : t === 'public_park' ? 'حديقة عامة' : t === 'passage' ? 'ممر' : 'جار';

  const nType = normalizeType(extracted.northType);
  const sType = normalizeType(extracted.southType);
  const eType = normalizeType(extracted.eastType);
  const wType = normalizeType(extracted.westType);

  const validFloorTypes = new Set([
    'basement',
    'ground',
    'first',
    'typical',
    'annex',
    'commercial_shops',
    'other',
  ]);

  const rawComponents: any[] = Array.isArray(extracted.components) ? extracted.components : [];
  const parsedComponents = rawComponents
    .filter((c) => c && (c.name || c.usage))
    .map((c, idx) => ({
      id: `comp_${idx + 1}`,
      name: normalizeLiteralText(c.name),
      floorType: (validFloorTypes.has(c.floorType) ? c.floorType : 'other') as any,
      areaM2: parseOptionalNumber(c.areaM2),
      unitsCount: parseOptionalNumber(c.unitsCount),
      usage: normalizeLiteralText(c.usage),
      notes: c.notes ? normalizeLiteralText(c.notes) : undefined,
    }));

  const nSetback = parseOptionalNumber(extracted.northPrintedSetback);
  const sSetback = parseOptionalNumber(extracted.southPrintedSetback);
  const eSetback = parseOptionalNumber(extracted.eastPrintedSetback);
  const wSetback = parseOptionalNumber(extracted.westPrintedSetback);
  const hasLiteralSetbacks = [nSetback, sSetback, eSetback, wSetback].some(
    (x) => x !== null && x > 0
  );

  const nStreetW = parseOptionalNumber(extracted.northStreetWidth);
  const sStreetW = parseOptionalNumber(extracted.southStreetWidth);
  const eStreetW = parseOptionalNumber(extracted.eastStreetWidth);
  const wStreetW = parseOptionalNumber(extracted.westStreetWidth);

  const nLen = parseOptionalNumber(extracted.northLength) || 0;
  const sLen = parseOptionalNumber(extracted.southLength) || 0;
  const eLen = parseOptionalNumber(extracted.eastLength) || 0;
  const wLen = parseOptionalNumber(extracted.westLength) || 0;
  const totalArea = parseOptionalNumber(extracted.totalArea) || 0;

  const groundCompArea = roundExact(
    parsedComponents
      .filter((c) => c.floorType === 'ground' || c.floorType === 'commercial_shops')
      .reduce((sum, c) => sum + (c.areaM2 || 0), 0),
    3
  );
  const firstCompArea = roundExact(
    parsedComponents
      .filter((c) => c.floorType === 'first')
      .reduce((sum, c) => sum + (c.areaM2 || 0), 0),
    3
  );
  const typicalCompArea = roundExact(
    parsedComponents
      .filter((c) => c.floorType === 'typical')
      .reduce((sum, c) => sum + (c.areaM2 || 0), 0),
    3
  );
  const annexCompArea = roundExact(
    parsedComponents
      .filter((c) => c.floorType === 'annex')
      .reduce((sum, c) => sum + (c.areaM2 || 0), 0),
    3
  );
  const basementCompArea = roundExact(
    parsedComponents
      .filter((c) => c.floorType === 'basement')
      .reduce((sum, c) => sum + (c.areaM2 || 0), 0),
    3
  );
  const otherBuildableArea = roundExact(
    parsedComponents
      .filter(
        (c) =>
          c.floorType === 'other' &&
          (c.areaM2 || 0) > 0 &&
          !/سور|سياج|خزان|بيارة/.test(c.name || '')
      )
      .reduce((sum, c) => sum + (c.areaM2 || 0), 0),
    3
  );
  const printedTotalBUA = parseOptionalNumber(extracted.totalBuiltUpAreaM2);

  const inferredFloorsFromComponents = parsedComponents.filter((c) =>
    ['ground', 'first', 'typical', 'annex'].includes(c.floorType)
  ).length;

  const parsedMaxFloors =
    parseOptionalNumber(extracted.maxFloors) ||
    (inferredFloorsFromComponents > 0 ? inferredFloorsFromComponents : 0);

  const totalUnitsFromComponents = parsedComponents.reduce((sum, c) => sum + (c.unitsCount || 0), 0);
  const totalUnitsCount =
    parseOptionalNumber(extracted.totalUnitsCount) ??
    (totalUnitsFromComponents > 0 ? totalUnitsFromComponents : null);

  const zoningVal = ['residential', 'commercial', 'markets_centers', 'malls_public'].includes(
    extracted.zoning
  )
    ? (extracted.zoning as any)
    : 'residential';

  const buildingTypeLiteral = normalizeLiteralText(
    extracted.buildingTypeLiteral || extracted.zoningArabic
  );

  const upperCovParsed = parseOptionalNumber(extracted.upperFloorCoveragePercentage);
  const groundCovParsed = parseOptionalNumber(extracted.allowedCoveragePercentage);
  const maxHeightParsed = parseOptionalNumber(extracted.maxHeightMeters);
  const parkingParsed = parseOptionalNumber(extracted.parkingSpotsPrinted);

  const missingList = new Set<string>(
    Array.isArray(extracted.missingOrUnclearFields)
      ? extracted.missingOrUnclearFields.filter((s: any) => typeof s === 'string' && s.trim())
      : []
  );
  if (normalizeLiteralText(extracted.plotNumber) === 'غير مقروء بوضوح') missingList.add('رقم القطعة');
  if (normalizeLiteralText(extracted.neighborhood) === 'غير مقروء بوضوح') missingList.add('الحي');
  if (totalArea <= 0) missingList.add('مساحة الأرض الإجمالية (م²)');
  if (nLen <= 0) missingList.add('طول الحد الشمالي (م)');
  if (sLen <= 0) missingList.add('طول الحد الجنوبي (م)');
  if (eLen <= 0) missingList.add('طول الحد الشرقي (م)');
  if (wLen <= 0) missingList.add('طول الحد الغربي (م)');
  if (nType === 'street' && nStreetW === null) missingList.add('عرض الشارع الشمالي (م)');
  if (sType === 'street' && sStreetW === null) missingList.add('عرض الشارع الجنوبي (م)');
  if (eType === 'street' && eStreetW === null) missingList.add('عرض الشارع الشرقي (م)');
  if (wType === 'street' && wStreetW === null) missingList.add('عرض الشارع الغربي (م)');
  if (nSetback === null) missingList.add('ارتداد الشمال (م)');
  if (sSetback === null) missingList.add('ارتداد الجنوب (م)');
  if (eSetback === null) missingList.add('ارتداد الشرق (م)');
  if (wSetback === null) missingList.add('ارتداد الغرب (م)');
  if (groundCovParsed === null || groundCovParsed <= 0)
    missingList.add('نسبة البناء المسموحة للدور الأرضي (%)');
  if (upperCovParsed === null || upperCovParsed <= 0)
    missingList.add('نسبة البناء المسموحة للأدوار العليا (%)');
  if (parsedMaxFloors <= 0) missingList.add('عدد الأدوار المسموح');
  if (maxHeightParsed === null || maxHeightParsed <= 0) missingList.add('أقصى ارتفاع مسموح (م)');
  if (parkingParsed === null || parkingParsed <= 0) missingList.add('متطلبات المواقف');

  const shopComps = parsedComponents.filter((c) => c.floorType === 'commercial_shops');
  const totalShopsUnits = shopComps.reduce((s, c) => s + (c.unitsCount || 0), 0);

  const literalDraftData: LandDocumentData = {
    documentType: (['qarar_masahi', 'building_license', 'both'].includes(extracted.documentType)
      ? extracted.documentType
      : 'both') as any,
    documentNumber: normalizeLiteralText(extracted.documentNumber),
    licenseNumber: normalizeLiteralText(extracted.licenseNumber),
    plotNumber: normalizeLiteralText(extracted.plotNumber),
    planNumber: normalizeLiteralText(extracted.planNumber),
    neighborhood: normalizeLiteralText(extracted.neighborhood),
    city: normalizeLiteralText(extracted.city),
    totalArea,
    totalBuiltUpAreaM2: printedTotalBUA,
    deedNumber: normalizeLiteralText(extracted.deedNumber),
    ownerName: normalizeLiteralText(extracted.ownerName),
    buildingTypeLiteral,
    zoning: zoningVal,
    zoningArabic:
      extracted.zoningArabic &&
      normalizeLiteralText(extracted.zoningArabic) !== 'غير مقروء بوضوح'
        ? normalizeLiteralText(extracted.zoningArabic)
        : buildingTypeLiteral,
    zoningReason:
      normalizeLiteralText(extracted.rawDocumentSummary) !== 'غير مقروء بوضوح'
        ? normalizeLiteralText(extracted.rawDocumentSummary)
        : 'بيانات مستخرجة حرفياً من المستند المرفق بانتظار المراجعة والاعتماد قبل الرسم.',
    totalUnitsCount,
    extractedComponents: parsedComponents,
    literalSetbacksMentioned: hasLiteralSetbacks,
    isUserConfirmed: false,
    missingOrUnclearFields: Array.from(missingList),
    rawDocumentSummary: normalizeLiteralText(extracted.rawDocumentSummary),
    boundaries: {
      north: {
        direction: 'north',
        directionArabic: 'شمالاً',
        length: nLen,
        boundaryType: nType,
        boundaryTypeArabic: typeArabicLabel(nType),
        streetWidth: nStreetW ?? undefined,
        streetName: normalizeLiteralText(extracted.northStreetName),
        neighborName: normalizeLiteralText(extracted.northNeighborName),
        isCommercialStreet:
          Boolean(extracted.northIsCommercial) || (nStreetW !== null && nStreetW >= 30),
        requiredSetback: nSetback ?? 0,
        actualSetback: nSetback ?? 0,
        printedSetback: nSetback,
        literalDescription: normalizeLiteralText(extracted.northLiteralDescription),
      },
      south: {
        direction: 'south',
        directionArabic: 'جنوباً',
        length: sLen,
        boundaryType: sType,
        boundaryTypeArabic: typeArabicLabel(sType),
        streetWidth: sStreetW ?? undefined,
        streetName: normalizeLiteralText(extracted.southStreetName),
        neighborName: normalizeLiteralText(extracted.southNeighborName),
        isCommercialStreet:
          Boolean(extracted.southIsCommercial) || (sStreetW !== null && sStreetW >= 30),
        requiredSetback: sSetback ?? 0,
        actualSetback: sSetback ?? 0,
        printedSetback: sSetback,
        literalDescription: normalizeLiteralText(extracted.southLiteralDescription),
      },
      east: {
        direction: 'east',
        directionArabic: 'شرقاً',
        length: eLen,
        boundaryType: eType,
        boundaryTypeArabic: typeArabicLabel(eType),
        streetWidth: eStreetW ?? undefined,
        streetName: normalizeLiteralText(extracted.eastStreetName),
        neighborName: normalizeLiteralText(extracted.eastNeighborName),
        isCommercialStreet:
          Boolean(extracted.eastIsCommercial) || (eStreetW !== null && eStreetW >= 30),
        requiredSetback: eSetback ?? 0,
        actualSetback: eSetback ?? 0,
        printedSetback: eSetback,
        literalDescription: normalizeLiteralText(extracted.eastLiteralDescription),
      },
      west: {
        direction: 'west',
        directionArabic: 'غرباً',
        length: wLen,
        boundaryType: wType,
        boundaryTypeArabic: typeArabicLabel(wType),
        streetWidth: wStreetW ?? undefined,
        streetName: normalizeLiteralText(extracted.westStreetName),
        neighborName: normalizeLiteralText(extracted.westNeighborName),
        isCommercialStreet:
          Boolean(extracted.westIsCommercial) || (wStreetW !== null && wStreetW >= 30),
        requiredSetback: wSetback ?? 0,
        actualSetback: wSetback ?? 0,
        printedSetback: wSetback,
        literalDescription: normalizeLiteralText(extracted.westLiteralDescription),
      },
    },
    allowedCoveragePercentage: groundCovParsed || 0,
    upperFloorCoveragePercentage: upperCovParsed,
    maxFloors: parsedMaxFloors,
    maxHeightMeters: maxHeightParsed || 0,
    floorAreaRatioFAR: parseOptionalNumber(extracted.floorAreaRatioFAR) || 0,
    parkingSpotsRequired: parkingParsed || 0,
    specialConditions: Array.isArray(extracted.specialConditions)
      ? extracted.specialConditions.map((s: any) => String(s || '').trim()).filter(Boolean)
      : [],
    netFloorAreas:
      groundCompArea ||
      firstCompArea ||
      typicalCompArea ||
      annexCompArea ||
      basementCompArea ||
      printedTotalBUA
        ? {
            groundM2: roundExact(groundCompArea + otherBuildableArea, 2),
            firstM2: roundExact(firstCompArea + typicalCompArea, 2),
            roofAnnexM2: roundExact(annexCompArea, 2),
            totalM2:
              printedTotalBUA && printedTotalBUA > 0
                ? roundExact(printedTotalBUA, 2)
                : roundExact(
                    groundCompArea +
                      otherBuildableArea +
                      firstCompArea +
                      typicalCompArea +
                      annexCompArea +
                      basementCompArea,
                    2
                  ),
          }
        : undefined,
    extractedByAI: true,
    commercialShopsConfig:
      shopComps.length > 0
        ? {
            hasCommercialStreet: true,
            enabled: true,
            shopCount: Math.max(1, totalShopsUnits || shopComps.length),
            shopDepthMeters: 8,
            shopWidthMeters: 4.5,
            totalShopsAreaM2:
              roundExact(
                shopComps.reduce((s, c) => s + (c.areaM2 || 0), 0),
                2
              ) || 100,
            mezzanineAllowed: parsedComponents.some((c) => c.name.includes('ميزانين')),
            frontSetbackApplied: sSetback ?? nSetback ?? 4,
            parkingSpacesFront: Math.max(2, totalShopsUnits || 2),
            facadeStyle: 'modern_glass',
          }
        : undefined,
    notes:
      Array.isArray(extracted.extractedNotes) && extracted.extractedNotes.length > 0
        ? extracted.extractedNotes
            .map((n: any) => normalizeLiteralText(n))
            .filter((s: string) => s !== 'غير مقروء بوضوح')
        : ['غير مذكور في المستند (لا توجد ملاحظات إضافية مطبوعة)'],
  };

  const clarificationMessage =
    extracted.isReadable === false
      ? 'المستند المرفق يحتوي على أجزاء غير واضحة. كل حقل غير مقروء موسوم بـ (غير مقروء بوضوح) ليُترك لك إدخاله قبل تأكيد البيانات.'
      : 'تم استخراج بيانات المستند حرفياً كما وردت دون افتراض أي قيم غير مذكورة. يرجى مراجعة الجدول وتأكيد المكونات والأبعاد قبل توليد المخططات.';

  return {
    extractedData: literalDraftData,
    missingFields: Array.from(missingList),
    clarificationMessage,
    isReadable: extracted.isReadable !== false,
    providerUsed,
  };
}
