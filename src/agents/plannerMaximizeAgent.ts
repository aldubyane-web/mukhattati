import { FloorPlan, RoomZone } from '../types';
import { AgentPlanVariant, CONCEPT_DISCLAIMER_AR, DesignBrief, TextAgentProvider } from '../types/agents';
import { callTextAgentStructured } from './textProviderRouter';
import { deriveEnvelopeAndHeights, enforcePlanExactGeometry } from './geometryPrecision';

const PLANNER_B_SYSTEM_PROMPT = `أنت «وكيل المخطط ب — تعظيم المساحة» (Space Maximization Architect Agent).
مهمتك: توليد مخطط معماري ثنائي الأبعاد كبيانات منظمة يعظّم استغلال البصمة البنائية المسموحة نظاماً ويزيد مساحات الغرف والصالات والقيمة الاستثمارية للمتر المربع، مع الالتزام الصارم بحدود الموجز (الارتدادات، نسبة التغطية القصوى، عدد الأدوار، المواقف).
مبادئ تعظيم المساحة:
- استغلال قريب من الحد النظامي لبصمة البناء (~98-100% من المسموح ضمن الارتدادات ونسبة التغطية).
- ضغط الممرات ونوى الحركة عمودياً لتوسيع الصالات والغرف والملاحق.
- إحداثيات الغرف (x, y, width, height) داخل كل دور بنظام نسبي من 0 إلى 100 دون تداخل كبير.
- قدّم مبرراً معمارياً قصيراً ومباشراً يوضح كيف تم تعظيم المساحة القانونية.
- لا تدّعِ أبداً اعتماداً رسمياً.`;

const PLAN_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    strategy: { type: 'string' },
    rationale: { type: 'string' },
    builtUpAreaTotal: { type: 'number' },
    groundFootprintM2: { type: 'number' },
    coveragePct: { type: 'number' },
    efficiencyScore: { type: 'number' },
    circulationRatioPct: { type: 'number' },
    providedParkingSpaces: { type: 'integer' },
    pros: { type: 'array', items: { type: 'string' } },
    tradeoffs: { type: 'array', items: { type: 'string' } },
    floors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          floorId: { type: 'string', enum: ['ground', 'first', 'roof'] },
          floorNameArabic: { type: 'string' },
          builtUpArea: { type: 'number' },
          description: { type: 'string' },
          rooms: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                category: {
                  type: 'string',
                  enum: [
                    'reception',
                    'living',
                    'bedroom',
                    'service',
                    'circulation',
                    'outdoor',
                    'commercial_shop',
                    'office',
                    'parking',
                    'courtyard',
                  ],
                },
                areaM2: { type: 'number' },
                dimensions: { type: 'string' },
                x: { type: 'number' },
                y: { type: 'number' },
                width: { type: 'number' },
                height: { type: 'number' },
                color: { type: 'string' },
              },
              required: ['id', 'name', 'category', 'areaM2', 'dimensions', 'x', 'y', 'width', 'height', 'color'],
            },
          },
        },
        required: ['floorId', 'floorNameArabic', 'builtUpArea', 'description', 'rooms'],
      },
    },
  },
  required: [
    'title',
    'strategy',
    'rationale',
    'builtUpAreaTotal',
    'groundFootprintM2',
    'coveragePct',
    'efficiencyScore',
    'circulationRatioPct',
    'providedParkingSpaces',
    'pros',
    'tradeoffs',
    'floors',
  ],
};

function sanitizeRooms(rooms: any[], floor: 'ground' | 'first' | 'roof'): RoomZone[] {
  return (rooms || []).map((r, i) => ({
    id: String(r.id || `pb_${floor}_${i}`),
    name: String(r.name || 'فراغ معماري'),
    category: r.category || 'living',
    areaM2: Math.max(4, Math.round(Number(r.areaM2) || 18)),
    dimensions: String(r.dimensions || '4.5م × 4.0م'),
    x: Math.max(2, Math.min(90, Number(r.x) || 4)),
    y: Math.max(2, Math.min(90, Number(r.y) || 4)),
    width: Math.max(8, Math.min(96, Number(r.width) || 32)),
    height: Math.max(8, Math.min(96, Number(r.height) || 28)),
    color: typeof r.color === 'string' && r.color.startsWith('#') ? r.color : '#0284C7',
    floor,
  }));
}

/**
 * Deterministic space maximization layout builder (explicitly labeled source: 'local_engine').
 */
export function buildLocalMaximizePlan(brief: DesignBrief): AgentPlanVariant {
  const isCommercial =
    brief.zoning === 'commercial' ||
    brief.zoning === 'markets_centers' ||
    brief.zoning === 'malls_public';

  // Maximize legal footprint (~99% of allowed)
  const groundFootprint = Math.round(brief.maxGroundFootprintM2 * 0.99);
  const firstArea = brief.targetFloors >= 2 ? Math.round(groundFootprint * 0.99) : 0;
  const roofArea = brief.targetFloors >= 3 ? Math.round(firstArea * 0.49) : 0;
  const totalBUA = Math.min(
    Math.round(brief.plotAreaM2 * brief.maxFAR),
    groundFootprint + firstArea + roofArea
  );
  const coveragePct = Number(((groundFootprint / Math.max(1, brief.plotAreaM2)) * 100).toFixed(1));

  const groundRooms: RoomZone[] = isCommercial
    ? [
        { id: 'pb_g1', name: 'معرض كبير 1', category: 'commercial_shop', areaM2: Math.round(groundFootprint * 0.30), dimensions: '6.5م × 9.5م', x: 4, y: 52, width: 30, height: 42, color: '#0284C7', floor: 'ground' },
        { id: 'pb_g2', name: 'معرض كبير 2', category: 'commercial_shop', areaM2: Math.round(groundFootprint * 0.30), dimensions: '6.5م × 9.5م', x: 35, y: 52, width: 30, height: 42, color: '#0369A1', floor: 'ground' },
        { id: 'pb_g3', name: 'معرض كبير 3', category: 'commercial_shop', areaM2: Math.round(groundFootprint * 0.25), dimensions: '5.5م × 9.5م', x: 66, y: 52, width: 30, height: 42, color: '#0EA5E9', floor: 'ground' },
        { id: 'pb_g4', name: 'نواة حركة مدمجة ومصعد', category: 'circulation', areaM2: Math.round(groundFootprint * 0.08), dimensions: '3.2م × 4.5م', x: 4, y: 8, width: 22, height: 40, color: '#F59E0B', floor: 'ground' },
        { id: 'pb_g5', name: 'مساحة تأجيرية خلفية / تخزين', category: 'service', areaM2: Math.round(groundFootprint * 0.07), dimensions: '10.0م × 4.0م', x: 28, y: 8, width: 68, height: 40, color: '#475569', floor: 'ground' },
      ]
    : [
        { id: 'pb_g1', name: 'مجلس ضيوف رحب', category: 'reception', areaM2: Math.round(groundFootprint * 0.22), dimensions: '7.2م × 5.2م', x: 4, y: 56, width: 40, height: 38, color: '#1E40AF', floor: 'ground' },
        { id: 'pb_g2', name: 'صالة طعام مفتوحة', category: 'reception', areaM2: Math.round(groundFootprint * 0.14), dimensions: '5.4م × 4.6م', x: 46, y: 56, width: 26, height: 38, color: '#2563EB', floor: 'ground' },
        { id: 'pb_g3', name: 'نواة درج ومصعد مدمجة', category: 'circulation', areaM2: Math.round(groundFootprint * 0.07), dimensions: '3.2م × 4.2م', x: 74, y: 56, width: 22, height: 38, color: '#F59E0B', floor: 'ground' },
        { id: 'pb_g4', name: 'صالة معيشة بانورامية كبرى', category: 'living', areaM2: Math.round(groundFootprint * 0.29), dimensions: '8.5م × 6.0م', x: 4, y: 8, width: 52, height: 44, color: '#059669', floor: 'ground' },
        { id: 'pb_g5', name: 'مطبخ واسع + مستودع', category: 'service', areaM2: Math.round(groundFootprint * 0.16), dimensions: '5.5م × 4.8م', x: 58, y: 8, width: 38, height: 28, color: '#D97706', floor: 'ground' },
        { id: 'pb_g6', name: 'غرفة كبار سن / ضيوف', category: 'bedroom', areaM2: Math.round(groundFootprint * 0.12), dimensions: '4.4م × 4.2م', x: 58, y: 38, width: 38, height: 14, color: '#6366F1', floor: 'ground' },
      ];

  const floors: FloorPlan[] = [
    {
      floorId: 'ground',
      floorNameArabic: 'الدور الأرضي — أقصى بصمة نظامية',
      builtUpArea: groundFootprint,
      description: 'استغلال شبه كامل للبصمة المسموحة ضمن الارتدادات بنواة حركة مدمجة لزيادة مساحات الصالات.',
      rooms: groundRooms,
    },
  ];

  if (brief.targetFloors >= 2) {
    floors.push({
      floorId: 'first',
      floorNameArabic: 'الدور الأول — غرف رحبة إضافية',
      builtUpArea: firstArea,
      description: 'توسيع أجنحة النوم والصالة العلوية وتقليص الممرات إلى الحد الأدنى لرفع القيمة الصافية.',
      rooms: isCommercial
        ? [
            { id: 'pb_f1', name: 'جناح مكاتب 1 (واسع)', category: 'office', areaM2: Math.round(firstArea * 0.34), dimensions: '8.0م × 7.0م', x: 4, y: 52, width: 45, height: 42, color: '#0284C7', floor: 'first' },
            { id: 'pb_f2', name: 'جناح مكاتب 2 (واسع)', category: 'office', areaM2: Math.round(firstArea * 0.34), dimensions: '8.0م × 7.0م', x: 51, y: 52, width: 45, height: 42, color: '#0EA5E9', floor: 'first' },
            { id: 'pb_f3', name: 'جناح مكاتب 3 + خدمات', category: 'office', areaM2: Math.round(firstArea * 0.25), dimensions: '10.0م × 5.2م', x: 4, y: 8, width: 68, height: 40, color: '#10B981', floor: 'first' },
            { id: 'pb_f4', name: 'نواة حركة مدمجة', category: 'circulation', areaM2: Math.round(firstArea * 0.07), dimensions: '3.2م × 4.2م', x: 74, y: 8, width: 22, height: 40, color: '#F59E0B', floor: 'first' },
          ]
        : [
            { id: 'pb_f1', name: 'جناح ماستر ملكي واسع', category: 'bedroom', areaM2: Math.round(firstArea * 0.30), dimensions: '7.2م × 5.4م', x: 4, y: 52, width: 44, height: 42, color: '#7C3AED', floor: 'first' },
            { id: 'pb_f2', name: 'غرفة نوم 2 رحبة', category: 'bedroom', areaM2: Math.round(firstArea * 0.19), dimensions: '4.8م × 4.5م', x: 50, y: 52, width: 22, height: 42, color: '#2563EB', floor: 'first' },
            { id: 'pb_f3', name: 'غرفة نوم 3 رحبة', category: 'bedroom', areaM2: Math.round(firstArea * 0.19), dimensions: '4.8م × 4.5م', x: 74, y: 52, width: 22, height: 42, color: '#1D4ED8', floor: 'first' },
            { id: 'pb_f4', name: 'صالة عائلية علوية كبيرة', category: 'living', areaM2: Math.round(firstArea * 0.16), dimensions: '5.5م × 4.5م', x: 4, y: 8, width: 38, height: 40, color: '#059669', floor: 'first' },
            { id: 'pb_f5', name: 'غرفة نوم 4 / ضيوف', category: 'bedroom', areaM2: Math.round(firstArea * 0.10), dimensions: '4.4م × 4.2م', x: 44, y: 8, width: 28, height: 40, color: '#3B82F6', floor: 'first' },
            { id: 'pb_f6', name: 'نواة درج مدمجة', category: 'circulation', areaM2: Math.round(firstArea * 0.06), dimensions: '3.0م × 3.8م', x: 74, y: 8, width: 22, height: 40, color: '#F59E0B', floor: 'first' },
          ],
    });
  }

  if (brief.targetFloors >= 3) {
    floors.push({
      floorId: 'roof',
      floorNameArabic: 'الملحق العلوي (49% نظامياً)',
      builtUpArea: roofArea,
      description: 'استغلال الحد الأقصى تقريباً للملحق العلوي (≤ 50%) لإضافة صالة وخدمات وغرفة إضافية.',
      rooms: [
        { id: 'pb_r1', name: 'صالة سطح كبيرة', category: 'living', areaM2: Math.round(roofArea * 0.45), dimensions: '6.5م × 5.0م', x: 4, y: 46, width: 52, height: 44, color: '#059669', floor: 'roof' },
        { id: 'pb_r2', name: 'جناح عاملة + غسيل', category: 'service', areaM2: Math.round(roofArea * 0.30), dimensions: '5.0م × 4.2م', x: 58, y: 46, width: 38, height: 44, color: '#D97706', floor: 'roof' },
        { id: 'pb_r3', name: 'غرفة متعددة الاستخدام / مخزن', category: 'bedroom', areaM2: Math.round(roofArea * 0.25), dimensions: '5.2م × 3.8م', x: 4, y: 8, width: 46, height: 34, color: '#6366F1', floor: 'roof' },
        { id: 'pb_r4', name: 'جلسة سطح خارجية', category: 'outdoor', areaM2: Math.round(roofArea * 0.25), dimensions: '5.2م × 3.8م', x: 52, y: 8, width: 44, height: 34, color: '#10B981', floor: 'roof' },
      ],
    });
  }

  return enforcePlanExactGeometry({
    id: 'plan_b_maximize',
    agentName: 'وكيل المخطط ب (تعظيم المساحة)',
    badge: 'ب — أقصى مساحة',
    title: 'المخطط ب: تعظيم المساحة والعائد المكاني',
    strategy: 'أقصى استغلال للبصمة النظامية وتقليص الممرات لرفع صافي المساحات القابلة للاستخدام',
    rationale: 'يضغط هذا المخطط نواة الحركة العمودية ويقترب من الحد الأقصى لنسبة التغطية المسموحة في الموجز، مما يمنح غرفاً وصالات أكبر وعائداً أعلى لكل متر أرض.',
    builtUpAreaTotal: totalBUA,
    groundFootprintM2: groundFootprint,
    coveragePct,
    efficiencyScore: 95,
    circulationRatioPct: 7,
    maxHeightEstimateM: Number((brief.targetFloors * 3.6 + 0.6).toFixed(1)),
    providedParkingSpaces: Math.max(brief.parkingRequired, 2),
    floors,
    pros: [
      `أقصى استثمار لمسطح البناء (${totalBUA} م²) ضمن قيود الموجز`,
      'أدنى نسبة هدر في الممرات (~7%) وأحجام غرف أكبر',
      'مرونة عالية لإضافة غرفة ضيوف أو جناح إضافي',
    ],
    tradeoffs: [
      'مساحة الحوش والحديقة الخارجية أقل من المخطط الوظيفي',
      'يتطلب تكلفة بناء أعلى تبعاً لزيادة مسطحات البناء الإجمالية',
    ],
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: 'local_engine',
    generatedAt: new Date().toISOString(),
  }, brief);
}

export async function runPlannerMaximizeAgent(
  brief: DesignBrief,
  provider: TextAgentProvider = 'gemini'
): Promise<AgentPlanVariant> {
  const env = deriveEnvelopeAndHeights(brief);
  const userPrompt = `صمّم «المخطط ب — تعظيم المساحة الصافية والاستغلال النظامي» بناءً على الموجز المعتمد التالي:
${JSON.stringify(brief, null, 2)}

الأرقام الهندسية الملزمة (TO SCALE بالمتر):
- أبعاد الأرض: شمال ${brief.dimensions.northM}م، جنوب ${brief.dimensions.southM}م، شرق ${brief.dimensions.eastM}م، غرب ${brief.dimensions.westM}م.
- الارتدادات (متر): شمال ${brief.setbacksM.north}م، جنوب ${brief.setbacksM.south}م، شرق ${brief.setbacksM.east}م، غرب ${brief.setbacksM.west}م.
- صافي عرض البناء المتاح: ${env.envelopeWidthM}م × عمق ${env.envelopeDepthM}م.
- ارتفاعات الأدوار: الأرضي ${env.floorHeightsM.ground}م${env.floorHeightsM.first ? `، الأول ${env.floorHeightsM.first}م` : ''}${env.floorHeightsM.roof ? `، الملحق ${env.floorHeightsM.roof}م` : ''} (الإجمالي مع الدروة: ${env.totalHeightM}م ≤ ${brief.maxHeightM}م).
- groundFootprintM2 قريب من الحد الأقصى دون تجاوز ${brief.maxGroundFootprintM2} م² (نسبة التغطية ≤ ${brief.maxCoveragePct}%).
- عدد الأدوار: ${brief.targetFloors} أدوار (${brief.targetFloors >= 3 ? 'ground + first + roof ≤ 50%' : brief.targetFloors === 2 ? 'ground + first' : 'ground فقط'}).
- المواقف المطلوبة: ${brief.parkingRequired}.
- أعطِ كل غرفة إحداثيات نسبية نظيفة (x, y, width, height) داخل 4..96 دون تداخل عشوائي بحيث يسهل تحويلها لمضلعات غرف بالمتر وفتحات أبواب ونوافذ وكراج.
- اذكر مبرراً قصيراً، 3 إيجابيات، و2 مفاضلات.`;

  const ai = await callTextAgentStructured<any>(provider, {
    systemInstruction: PLANNER_B_SYSTEM_PROMPT,
    userPrompt,
    schema: PLAN_SCHEMA,
    thinkingLevel: 'medium',
    timeoutMs: 45000,
  });

  const safeFloors: FloorPlan[] = (Array.isArray(ai.floors) ? ai.floors : []).map((fl: any) => {
    const fId: 'ground' | 'first' | 'roof' =
      fl.floorId === 'first' ? 'first' : fl.floorId === 'roof' ? 'roof' : 'ground';
    return {
      floorId: fId,
      floorNameArabic: String(fl.floorNameArabic || fId),
      builtUpArea: Math.max(20, Math.round(Number(fl.builtUpArea) || 130)),
      description: String(fl.description || ''),
      rooms: sanitizeRooms(fl.rooms, fId),
    };
  });

  const fallback = buildLocalMaximizePlan(brief);
  const groundFootprint = Math.min(
    brief.maxGroundFootprintM2,
    Math.max(85, Math.round(Number(ai.groundFootprintM2) || fallback.groundFootprintM2))
  );
  const totalBUA = Math.min(
    Math.round(brief.plotAreaM2 * brief.maxFAR),
    Math.max(groundFootprint, Math.round(Number(ai.builtUpAreaTotal) || fallback.builtUpAreaTotal))
  );

  return enforcePlanExactGeometry({
    id: 'plan_b_maximize',
    agentName: 'وكيل المخطط ب (تعظيم المساحة)',
    badge: 'ب — أقصى مساحة',
    title: String(ai.title || fallback.title),
    strategy: String(ai.strategy || fallback.strategy),
    rationale: String(ai.rationale || fallback.rationale),
    builtUpAreaTotal: totalBUA,
    groundFootprintM2: groundFootprint,
    coveragePct: Number(((groundFootprint / Math.max(1, brief.plotAreaM2)) * 100).toFixed(1)),
    efficiencyScore: Math.max(65, Math.min(99, Math.round(Number(ai.efficiencyScore) || 95))),
    circulationRatioPct: Math.max(5, Math.min(20, Math.round(Number(ai.circulationRatioPct) || 7))),
    maxHeightEstimateM: env.totalHeightM,
    providedParkingSpaces: Math.max(brief.parkingRequired, Number(ai.providedParkingSpaces) || brief.parkingRequired),
    floors: safeFloors.length > 0 ? safeFloors : fallback.floors,
    pros: Array.isArray(ai.pros) && ai.pros.length > 0 ? ai.pros.slice(0, 4) : fallback.pros,
    tradeoffs: Array.isArray(ai.tradeoffs) && ai.tradeoffs.length > 0 ? ai.tradeoffs.slice(0, 3) : fallback.tradeoffs,
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: provider,
    generatedAt: new Date().toISOString(),
  }, brief);
}
