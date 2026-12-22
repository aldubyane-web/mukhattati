import { LandDocumentData } from '../types';
import {
  ClientRequirements,
  CONCEPT_DISCLAIMER_AR,
  DesignBrief,
  getBudgetTierArabic,
  TargetRoomRequirement,
  TextAgentProvider,
} from '../types/agents';
import { callTextAgentStructured } from './textProviderRouter';
import { runDocumentConsistencyChecks } from '../utils/documentConsistencyChecks';

const ORCHESTRATOR_SYSTEM_PROMPT = `أنت المنسّق المعماري الرئيسي (Orchestrator Agent) ضمن فريق تصميم متعدد الوكلاء لمشاريع البناء في المملكة العربية السعودية وفق إطار كود البناء السعودي (SBC).
مهمتك: دمج بيانات القرار المساحي ورخصة البناء المؤكدة من المستخدم مع نموذج متطلبات العميل، وإنتاج «موجز تصميم واحد موحّد» (Design Brief) يكون المصدر الوحيد للحقيقة لجميع الوكلاء اللاحقين.
قواعد صارمة لا تقبل الاستثناء:
- البيانات المؤكدة من المستخدم هي المصدر الوحيد للحقيقة — حافظ على الأرقام الحرفية للأرض والحدود والارتدادات ونسبة الدور الأرضي ونسبة الأدوار العليا والارتفاع وعدد المواقف والشروط الخاصة دون تغيير.
- يُمنع تماماً تخمين أو اختراع أي رقم لأي حقل غير مقروء أو مفقود أو موسوم بعبارة «غير مقروء بوضوح».
- إذا كان أحد الحقول موسومًا «غير مقروء بوضوح» أو ظهرت تحذيرات اتساق داخلي، اذكر ذلك بوضوح في constraintsNotes ليراجعه المستخدم قبل الاعتماد.
- لا تدّعِ أبداً أي اعتماد رسمي أو رخصة صادرة؛ هذا موجز أولي للمفاهيم فقط.
- اكتب جميع النصوص بعربية هندسية واضحة ومختصرة.`;

const ORCHESTRATOR_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    projectTitle: { type: 'string' },
    summary: { type: 'string' },
    targetFloors: { type: 'integer' },
    maxGroundFootprintM2: { type: 'number' },
    estimatedMaxBUAM2: { type: 'number' },
    parkingRequired: { type: 'integer' },
    targetRooms: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          floor: { type: 'string', enum: ['ground', 'first', 'roof', 'basement'] },
          approxAreaM2: { type: 'number' },
          priority: { type: 'string', enum: ['essential', 'recommended', 'optional'] },
        },
        required: ['name', 'floor', 'approxAreaM2', 'priority'],
      },
    },
    constraintsNotes: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'projectTitle',
    'summary',
    'targetFloors',
    'maxGroundFootprintM2',
    'estimatedMaxBUAM2',
    'parkingRequired',
    'targetRooms',
    'constraintsNotes',
  ],
};

function buildBaseRooms(
  landData: LandDocumentData,
  req: ClientRequirements,
  maxFootprint: number
): TargetRoomRequirement[] {
  const isCommercial =
    landData.zoning === 'commercial' ||
    landData.zoning === 'markets_centers' ||
    landData.zoning === 'malls_public';

  if (isCommercial) {
    const rooms: TargetRoomRequirement[] = [
      {
        name: 'معارض / محلات تجارية أمامية',
        floor: 'ground',
        approxAreaM2: Math.round(maxFootprint * 0.62),
        priority: 'essential',
      },
      {
        name: 'بهو ومدخل خدمات ومصاعد',
        floor: 'ground',
        approxAreaM2: Math.round(maxFootprint * 0.14),
        priority: 'essential',
      },
      {
        name: 'خدمات ومستودع ومواقف أمامية',
        floor: 'ground',
        approxAreaM2: Math.round(maxFootprint * 0.24),
        priority: 'essential',
      },
      {
        name: 'أجنحة مكتبية / وحدات متكررة',
        floor: 'first',
        approxAreaM2: Math.round(maxFootprint * 0.85),
        priority: 'essential',
      },
    ];
    if (req.targetFloors >= 3) {
      rooms.push({
        name: 'ملحق خدمات / مكاتب تنفيذية',
        floor: 'roof',
        approxAreaM2: Math.round(maxFootprint * 0.45),
        priority: 'recommended',
      });
    }
    return rooms;
  }

  const rooms: TargetRoomRequirement[] = [];
  if (req.majlisType === 'men_only' || req.majlisType === 'men_and_women') {
    rooms.push({ name: 'مجلس رجال ومغاسل', floor: 'ground', approxAreaM2: 34, priority: 'essential' });
    rooms.push({ name: 'صالة طعام ضيوف (مقلط)', floor: 'ground', approxAreaM2: 24, priority: 'essential' });
  }
  if (req.majlisType === 'men_and_women') {
    rooms.push({ name: 'مجلس نساء مستقل', floor: 'ground', approxAreaM2: 28, priority: 'recommended' });
  }
  rooms.push(
    { name: 'صالة عائلية معيشة يومية', floor: 'ground', approxAreaM2: 38, priority: 'essential' },
    { name: 'مطبخ رئيسي + تحضيري', floor: 'ground', approxAreaM2: 24, priority: 'essential' }
  );
  if (req.hasDriverRoom) {
    rooms.push({ name: 'غرفة سائق بدورة مياه', floor: 'ground', approxAreaM2: 14, priority: 'recommended' });
  }
  if (req.hasPool) {
    rooms.push({ name: 'مسبح عائلي وجلسة خارجية', floor: 'ground', approxAreaM2: 28, priority: 'optional' });
  }
  if (req.hasElevator) {
    rooms.push({ name: 'نواة مصعد رأسي', floor: 'ground', approxAreaM2: 4, priority: 'recommended' });
  }

  const beds = Math.max(2, Math.min(7, req.bedroomsCount || 4));
  rooms.push({ name: 'جناح نوم رئيسي (ماستر)', floor: 'first', approxAreaM2: 36, priority: 'essential' });
  for (let i = 1; i < beds; i++) {
    rooms.push({
      name: `غرفة نوم فرعية ${i}`,
      floor: 'first',
      approxAreaM2: 20,
      priority: 'essential',
    });
  }
  rooms.push({ name: 'صالة علوية عائلية', floor: 'first', approxAreaM2: 26, priority: 'recommended' });

  if (req.targetFloors >= 3 || req.hasMaidRoom) {
    rooms.push({ name: 'غرفة عاملة وغسيل وخدمات', floor: 'roof', approxAreaM2: 22, priority: 'recommended' });
    rooms.push({ name: 'صالة متعددة الاستخدام / سطح', floor: 'roof', approxAreaM2: 30, priority: 'optional' });
  }

  return rooms;
}

/**
 * Explicit local deterministic brief builder used when the user chooses local engine preview
 * or when VITE_GEMINI_API_KEY is not configured. Always tagged source: 'local_engine'.
 */
export function buildLocalDesignBrief(
  landData: LandDocumentData,
  requirements: ClientRequirements
): DesignBrief {
  const n = Number(landData.boundaries.north.length) || 20;
  const s = Number(landData.boundaries.south.length) || n;
  const e = Number(landData.boundaries.east.length) || 30;
  const w = Number(landData.boundaries.west.length) || e;
  const plotAreaM2 = Number(landData.totalArea) > 0 ? Number(landData.totalArea) : Math.round(((n + s) / 2) * ((e + w) / 2));

  const setbacksM = {
    north: Number(landData.boundaries.north.actualSetback || landData.boundaries.north.requiredSetback || 2),
    south: Number(landData.boundaries.south.actualSetback || landData.boundaries.south.requiredSetback || 2),
    east: Number(landData.boundaries.east.actualSetback || landData.boundaries.east.requiredSetback || 2),
    west: Number(landData.boundaries.west.actualSetback || landData.boundaries.west.requiredSetback || 2),
  };

  const maxCoveragePct = Number(landData.allowedCoveragePercentage) > 0 ? Number(landData.allowedCoveragePercentage) : 60;
  const maxFAR = Number(landData.floorAreaRatioFAR) > 0 ? Number(landData.floorAreaRatioFAR) : 1.8;
  const maxFloors = Number(landData.maxFloors) > 0 ? Number(landData.maxFloors) : 2.5;
  const maxHeightM = Number(landData.maxHeightMeters) > 0 ? Number(landData.maxHeightMeters) : 12;

  const netBuildableW = Math.max(4, (n + s) / 2 - setbacksM.east - setbacksM.west);
  const netBuildableD = Math.max(4, (e + w) / 2 - setbacksM.north - setbacksM.south);
  const footprintBySetbacks = Math.round(netBuildableW * netBuildableD);
  const footprintByCoverage = Math.round((plotAreaM2 * maxCoveragePct) / 100);
  const maxGroundFootprintM2 = Math.max(80, Math.min(footprintBySetbacks, footprintByCoverage));

  const targetFloors = Math.min(Math.max(1, requirements.targetFloors), Math.ceil(maxFloors));
  const annexFactor = targetFloors >= 3 ? 0.5 : 0;
  const fullFloors = targetFloors >= 3 ? targetFloors - 1 : targetFloors;
  const estimatedMaxBUAM2 = Math.round(
    Math.min(plotAreaM2 * maxFAR, maxGroundFootprintM2 * (fullFloors + annexFactor))
  );

  const parkingRequired = Math.max(
    Number(landData.parkingSpotsRequired) || 1,
    Number(requirements.parkingSpacesDesired) || 1
  );

  const notes: string[] = [];
  const consistency = runDocumentConsistencyChecks(landData);
  const unreadableFields: string[] = [];
  const isUnreadableText = (v?: string | null) =>
    !v || v.trim() === '' || v.includes('غير مقروء') || v.includes('غير مذكور') || v.includes('غير واضح');
  if (isUnreadableText(landData.plotNumber)) unreadableFields.push('رقم القطعة');
  if (isUnreadableText(landData.neighborhood)) unreadableFields.push('الحي');
  if (!Number(landData.totalArea)) unreadableFields.push('مساحة الأرض الإجمالية');
  if (!Number(landData.allowedCoveragePercentage)) unreadableFields.push('نسبة البناء للدور الأرضي');
  if (!Number(landData.upperFloorCoveragePercentage)) unreadableFields.push('نسبة البناء للأدوار العليا');
  if (!Number(landData.maxFloors)) unreadableFields.push('عدد الأدوار المسموح');
  if (!Number(landData.maxHeightMeters)) unreadableFields.push('أقصى ارتفاع');
  if (!Number(landData.parkingSpotsRequired)) unreadableFields.push('متطلبات المواقف');

  if (unreadableFields.length > 0) {
    notes.push(`حقول غير مقروءة بوضوح من المستند (تحتاج تحقق/إدخال من المستخدم): ${unreadableFields.join('، ')}`);
  }
  if (landData.missingOrUnclearFields && landData.missingOrUnclearFields.length > 0) {
    notes.push(`حقول تحتاج مراجعة من المستند: ${landData.missingOrUnclearFields.join('، ')}`);
  }
  for (const chk of consistency.checks) {
    if (chk.severity === 'error' || chk.severity === 'warning') {
      notes.push(`${chk.severity === 'error' ? 'تعارض اتساق' : 'تحذير اتساق'}: ${chk.title} — ${chk.detail}`);
    }
  }
  if (Array.isArray(landData.specialConditions) && landData.specialConditions.length > 0) {
    notes.push(`شروط خاصة من المستند: ${landData.specialConditions.join(' | ')}`);
  }
  notes.push(`الحد الأقصى لبصمة الدور الأرضي محسوب وفق الأقل بين الارتدادات (${footprintBySetbacks} م²) ونسبة التغطية (${footprintByCoverage} م²).`);
  notes.push(`الملحق العلوي (إن وُجد) مقيد بنسبة 50% من مساحة الدور أسفله وفق اشتراطات SBC 1101 / البلدية.`);
  if (requirements.notes.trim()) {
    notes.push(`ملاحظة العميل: ${requirements.notes.trim()}`);
  }

  return {
    projectTitle: `${landData.zoning === 'commercial' ? 'مبنى تجاري' : 'فيلا سكنية'} — ${landData.city || 'غير مقروء بوضوح'} / ${landData.neighborhood || 'غير مقروء بوضوح'}`,
    city: landData.city || 'غير مقروء بوضوح',
    neighborhood: landData.neighborhood || 'غير مقروء بوضوح',
    plotNumber: landData.plotNumber || 'غير مقروء بوضوح',
    planNumber: landData.planNumber || 'غير مقروء بوضوح',
    licenseNumber: landData.licenseNumber || landData.documentNumber || 'غير مقروء بوضوح',
    deedNumber: landData.deedNumber || 'غير مقروء بوضوح',
    zoning: landData.zoning,
    zoningArabic: landData.zoningArabic,
    plotAreaM2,
    dimensions: { northM: n, southM: s, eastM: e, westM: w },
    setbacksM,
    maxCoveragePct,
    upperFloorCoveragePct: landData.upperFloorCoveragePercentage ?? null,
    specialConditions: landData.specialConditions || [],
    maxFAR,
    maxFloors,
    maxHeightM,
    parkingRequired,
    targetFloors,
    maxGroundFootprintM2,
    estimatedMaxBUAM2,
    budgetTier: requirements.budgetTier,
    budgetTierArabic: getBudgetTierArabic(requirements.budgetTier),
    targetRooms: buildBaseRooms(landData, requirements, maxGroundFootprintM2),
    streetWidths: {
      north: Number(landData.boundaries.north.streetWidth) || 0,
      south: Number(landData.boundaries.south.streetWidth) || 0,
      east: Number(landData.boundaries.east.streetWidth) || 0,
      west: Number(landData.boundaries.west.streetWidth) || 0,
    },
    constraintsNotes: notes,
    summary: `موجز تصميم موحّد لأرض بمساحة ${plotAreaM2} م² (${landData.zoningArabic})، بأبعاد شمال ${n}م × جنوب ${s}م × شرق ${e}م × غرب ${w}م، بنسبة تغطية أرضي ${maxCoveragePct}%${landData.upperFloorCoveragePercentage ? ` وعليا ${landData.upperFloorCoveragePercentage}%` : ''} و${targetFloors} أدوار مستهدفة بفئة ميزانية (${getBudgetTierArabic(requirements.budgetTier)}).`,
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: 'local_engine',
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Orchestrator Gemini Agent: reads uploaded/extracted license & survey data + client requirements
 * and produces ONE unified DesignBrief for confirmation before any design generation.
 */
export async function runOrchestratorAgent(
  landData: LandDocumentData,
  requirements: ClientRequirements,
  provider: TextAgentProvider = 'gemini'
): Promise<DesignBrief> {
  const baseline = buildLocalDesignBrief(landData, requirements);

  const userPrompt = `بيانات القرار المساحي / رخصة البناء المستخرجة:
${JSON.stringify(
  {
    city: landData.city,
    neighborhood: landData.neighborhood,
    plotNumber: landData.plotNumber,
    planNumber: landData.planNumber,
    licenseNumber: landData.licenseNumber || landData.documentNumber,
    zoning: landData.zoning,
    zoningArabic: landData.zoningArabic,
    totalArea: landData.totalArea,
    boundaries: landData.boundaries,
    allowedCoveragePercentage: landData.allowedCoveragePercentage,
    upperFloorCoveragePercentage: landData.upperFloorCoveragePercentage ?? null,
    floorAreaRatioFAR: landData.floorAreaRatioFAR,
    maxFloors: landData.maxFloors,
    maxHeightMeters: landData.maxHeightMeters,
    parkingSpotsRequired: landData.parkingSpotsRequired,
    specialConditions: landData.specialConditions || [],
    extractedComponents: landData.extractedComponents || [],
    missingOrUnclearFields: landData.missingOrUnclearFields || [],
    notes: landData.notes || [],
  },
  null,
  2
)}

متطلبات العميل:
${JSON.stringify(requirements, null, 2)}

الحدود المرجعية المحسوبة أولياً:
- أقصى بصمة دور أرضي: ${baseline.maxGroundFootprintM2} م²
- أقصى مسطح بناء تقديري: ${baseline.estimatedMaxBUAM2} م²
- فئة الميزانية المستهدفة: ${baseline.budgetTierArabic}

المطلوب: صغ موجز تصميم موحداً واحداً يتضمن اسم المشروع، ملخصاً تنفيذياً قصيراً، قائمة الفراغات المستهدفة بمساحاتها التقريبية، وملاحظات القيود والتنبيهات لتأكيد المستخدم قبل التوليد.`;

  const aiResult = await callTextAgentStructured<{
    projectTitle: string;
    summary: string;
    targetFloors: number;
    maxGroundFootprintM2: number;
    estimatedMaxBUAM2: number;
    parkingRequired: number;
    targetRooms: TargetRoomRequirement[];
    constraintsNotes: string[];
  }>(provider, {
    systemInstruction: ORCHESTRATOR_SYSTEM_PROMPT,
    userPrompt,
    schema: ORCHESTRATOR_SCHEMA,
    thinkingLevel: 'low',
    timeoutMs: 35000,
  });

  // Preserve literal land boundaries/setbacks/area from survey & license, enrich narrative/program via Gemini
  return {
    ...baseline,
    projectTitle: aiResult.projectTitle?.trim() || baseline.projectTitle,
    summary: aiResult.summary?.trim() || baseline.summary,
    targetFloors: Math.max(1, Math.min(Math.ceil(baseline.maxFloors), Number(aiResult.targetFloors) || baseline.targetFloors)),
    maxGroundFootprintM2: Math.min(
      baseline.maxGroundFootprintM2,
      Math.max(80, Math.round(Number(aiResult.maxGroundFootprintM2) || baseline.maxGroundFootprintM2))
    ),
    estimatedMaxBUAM2: Math.min(
      Math.round(baseline.plotAreaM2 * baseline.maxFAR),
      Math.max(100, Math.round(Number(aiResult.estimatedMaxBUAM2) || baseline.estimatedMaxBUAM2))
    ),
    parkingRequired: Math.max(baseline.parkingRequired, Number(aiResult.parkingRequired) || baseline.parkingRequired),
    targetRooms:
      Array.isArray(aiResult.targetRooms) && aiResult.targetRooms.length > 0
        ? aiResult.targetRooms
        : baseline.targetRooms,
    constraintsNotes:
      Array.isArray(aiResult.constraintsNotes) && aiResult.constraintsNotes.length > 0
        ? aiResult.constraintsNotes
        : baseline.constraintsNotes,
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: provider,
    generatedAt: new Date().toISOString(),
  };
}
