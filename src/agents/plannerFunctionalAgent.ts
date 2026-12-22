import { FloorPlan, RoomZone } from '../types';
import { AgentPlanVariant, CONCEPT_DISCLAIMER_AR, DesignBrief, TextAgentProvider } from '../types/agents';
import { callTextAgentStructured } from './textProviderRouter';
import { deriveEnvelopeAndHeights, enforcePlanExactGeometry } from './geometryPrecision';

const PLANNER_A_SYSTEM_PROMPT = `أنت «وكيل المخطط أ — التخطيط الوظيفي» (Functional Zoning Architect Agent).
مهمتك: توليد مخطط معماري ثنائي الأبعاد كبيانات منظمة يعتمد أولاً على جودة التخطيط الوظيفي والخصوصية والانسيابية الحركية وتوزيع الضوء الطبيعي والتهوية، مع الالتزام الصارم بحدود الموجز (الارتدادات، نسبة التغطية، عدد الأدوار، المواقف).
مبادئ التخطيط الوظيفي:
- فصل واضح بين نطاق الضيافة العام (مجلس، مقلط)، نطاق المعيشة اليومية العائلي، ونطاق الخدمة.
- تقليل المساحات الميتة والممرات المتقاطعة، ووضع المطبخ قريباً من غرفة الطعام والخدمة.
- إحداثيات الغرف (x, y, width, height) داخل كل دور بنظام نسبي من 0 إلى 100 دون تداخل كبير.
- قدّم مبرراً معمارياً قصيراً ومباشراً يوضح سبب تميز هذا التخطيط وظيفياً.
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
    id: String(r.id || `pa_${floor}_${i}`),
    name: String(r.name || 'فراغ معماري'),
    category: r.category || 'living',
    areaM2: Math.max(4, Math.round(Number(r.areaM2) || 16)),
    dimensions: String(r.dimensions || '4.0م × 4.0م'),
    x: Math.max(2, Math.min(90, Number(r.x) || 5)),
    y: Math.max(2, Math.min(90, Number(r.y) || 5)),
    width: Math.max(8, Math.min(96, Number(r.width) || 30)),
    height: Math.max(8, Math.min(96, Number(r.height) || 25)),
    color: typeof r.color === 'string' && r.color.startsWith('#') ? r.color : '#2563EB',
    floor,
  }));
}

/**
 * Deterministic functional zoning layout builder (explicitly labeled source: 'local_engine').
 */
export function buildLocalFunctionalPlan(brief: DesignBrief): AgentPlanVariant {
  const isCommercial =
    brief.zoning === 'commercial' ||
    brief.zoning === 'markets_centers' ||
    brief.zoning === 'malls_public';

  // Functional strategy leaves generous courtyard/setback breathing room (~88% of allowed footprint)
  const groundFootprint = Math.round(brief.maxGroundFootprintM2 * 0.88);
  const firstArea = brief.targetFloors >= 2 ? Math.round(groundFootprint * 0.94) : 0;
  const roofArea = brief.targetFloors >= 3 ? Math.round(firstArea * 0.44) : 0;
  const totalBUA = groundFootprint + firstArea + roofArea;
  const coveragePct = Number(((groundFootprint / Math.max(1, brief.plotAreaM2)) * 100).toFixed(1));

  const groundRooms: RoomZone[] = isCommercial
    ? [
        { id: 'pa_g1', name: 'معرض تجاري أ', category: 'commercial_shop', areaM2: Math.round(groundFootprint * 0.28), dimensions: '6.0م × 8.5م', x: 6, y: 58, width: 28, height: 36, color: '#0EA5E9', floor: 'ground' },
        { id: 'pa_g2', name: 'معرض تجاري ب', category: 'commercial_shop', areaM2: Math.round(groundFootprint * 0.28), dimensions: '6.0م × 8.5م', x: 36, y: 58, width: 28, height: 36, color: '#0284C7', floor: 'ground' },
        { id: 'pa_g3', name: 'بهو ومدخل ومصاعد', category: 'circulation', areaM2: Math.round(groundFootprint * 0.16), dimensions: '5.5م × 6.5م', x: 66, y: 58, width: 28, height: 36, color: '#F59E0B', floor: 'ground' },
        { id: 'pa_g4', name: 'مستودع وخدمات خلفية', category: 'service', areaM2: Math.round(groundFootprint * 0.18), dimensions: '9.0م × 4.0م', x: 6, y: 20, width: 58, height: 34, color: '#475569', floor: 'ground' },
        { id: 'pa_g5', name: 'غرف كهرباء وتكييف', category: 'service', areaM2: Math.round(groundFootprint * 0.10), dimensions: '4.5م × 4.0م', x: 66, y: 20, width: 28, height: 34, color: '#64748B', floor: 'ground' },
      ]
    : [
        { id: 'pa_g1', name: 'مجلس رجال مستقل', category: 'reception', areaM2: Math.round(groundFootprint * 0.18), dimensions: '6.5م × 4.8م', x: 6, y: 56, width: 32, height: 36, color: '#1D4ED8', floor: 'ground' },
        { id: 'pa_g2', name: 'صالة طعام ضيوف (مقلط)', category: 'reception', areaM2: Math.round(groundFootprint * 0.13), dimensions: '5.0م × 4.5م', x: 40, y: 56, width: 24, height: 24, color: '#2563EB', floor: 'ground' },
        { id: 'pa_g3', name: 'بهو ومدخل عائلي + درج', category: 'circulation', areaM2: Math.round(groundFootprint * 0.11), dimensions: '4.5م × 4.0م', x: 40, y: 36, width: 24, height: 18, color: '#F59E0B', floor: 'ground' },
        { id: 'pa_g4', name: 'مجلس نساء مستقل', category: 'reception', areaM2: Math.round(groundFootprint * 0.14), dimensions: '5.2م × 4.6م', x: 66, y: 56, width: 28, height: 36, color: '#7C3AED', floor: 'ground' },
        { id: 'pa_g5', name: 'صالة معيشة عائلية', category: 'living', areaM2: Math.round(groundFootprint * 0.19), dimensions: '6.8م × 5.0م', x: 6, y: 12, width: 42, height: 40, color: '#059669', floor: 'ground' },
        { id: 'pa_g6', name: 'مطبخ رئيسي + تحضيري', category: 'service', areaM2: Math.round(groundFootprint * 0.13), dimensions: '5.0م × 4.5م', x: 50, y: 12, width: 24, height: 22, color: '#D97706', floor: 'ground' },
        { id: 'pa_g7', name: 'فناء وحديقة خلفية', category: 'courtyard', areaM2: Math.round(groundFootprint * 0.12), dimensions: '4.5م × 4.2م', x: 76, y: 12, width: 18, height: 40, color: '#10B981', floor: 'ground' },
      ];

  const floors: FloorPlan[] = [
    {
      floorId: 'ground',
      floorNameArabic: 'الدور الأرضي — نطاقات منفصلة',
      builtUpArea: groundFootprint,
      description: 'فصل واضح بين الضيافة والمعيشة والخدمة مع إضاءة وتهوية طبيعية وفناء خلفي مريح.',
      rooms: groundRooms,
    },
  ];

  if (brief.targetFloors >= 2) {
    floors.push({
      floorId: 'first',
      floorNameArabic: 'الدور الأول — أجنحة هادئة',
      builtUpArea: firstArea,
      description: 'تجمع غرف النوم حول صالة معيشة علوية مفتوحة مع عزل صوتي واضح عن منطقة الضيافة.',
      rooms: isCommercial
        ? [
            { id: 'pa_f1', name: 'مكاتب تنفيذية أمامية', category: 'office', areaM2: Math.round(firstArea * 0.42), dimensions: '9.0م × 7.0م', x: 6, y: 54, width: 58, height: 38, color: '#0EA5E9', floor: 'first' },
            { id: 'pa_f2', name: 'قاعة اجتماعات', category: 'office', areaM2: Math.round(firstArea * 0.22), dimensions: '5.5م × 6.0م', x: 66, y: 54, width: 28, height: 38, color: '#6366F1', floor: 'first' },
            { id: 'pa_f3', name: 'مكاتب مفتوحة + خدمة', category: 'office', areaM2: Math.round(firstArea * 0.36), dimensions: '12.0م × 5.0م', x: 6, y: 14, width: 88, height: 36, color: '#10B981', floor: 'first' },
          ]
        : [
            { id: 'pa_f1', name: 'جناح النوم الرئيسي (ماستر)', category: 'bedroom', areaM2: Math.round(firstArea * 0.28), dimensions: '6.5م × 5.0م', x: 6, y: 52, width: 38, height: 40, color: '#8B5CF6', floor: 'first' },
            { id: 'pa_f2', name: 'صالة علوية عائلية', category: 'living', areaM2: Math.round(firstArea * 0.20), dimensions: '5.2م × 4.8م', x: 46, y: 52, width: 24, height: 40, color: '#059669', floor: 'first' },
            { id: 'pa_f3', name: 'غرفة نوم 2 + حمام', category: 'bedroom', areaM2: Math.round(firstArea * 0.17), dimensions: '4.5م × 4.2م', x: 72, y: 52, width: 22, height: 40, color: '#3B82F6', floor: 'first' },
            { id: 'pa_f4', name: 'غرفة نوم 3', category: 'bedroom', areaM2: Math.round(firstArea * 0.17), dimensions: '4.4م × 4.2م', x: 6, y: 12, width: 30, height: 36, color: '#2563EB', floor: 'first' },
            { id: 'pa_f5', name: 'غرفة نوم 4 / مكتب', category: 'bedroom', areaM2: Math.round(firstArea * 0.18), dimensions: '4.6م × 4.2م', x: 38, y: 12, width: 30, height: 36, color: '#1D4ED8', floor: 'first' },
            { id: 'pa_f6', name: 'بهو الدرج وتوزيع', category: 'circulation', areaM2: Math.round(firstArea * 0.08), dimensions: '3.5م × 4.0م', x: 70, y: 12, width: 24, height: 36, color: '#F59E0B', floor: 'first' },
          ],
    });
  }

  if (brief.targetFloors >= 3) {
    floors.push({
      floorId: 'roof',
      floorNameArabic: 'الملحق العلوي (≤ 50%)',
      builtUpArea: roofArea,
      description: 'ملحق خدمات وجلسة سطح بإطلالة مفتوحة ضمن النسبة النظامية المسموحة.',
      rooms: [
        { id: 'pa_r1', name: 'غرفة عاملة + غسيل', category: 'service', areaM2: Math.round(roofArea * 0.34), dimensions: '4.5م × 4.2م', x: 10, y: 50, width: 34, height: 36, color: '#D97706', floor: 'roof' },
        { id: 'pa_r2', name: 'صالة متعددة الاستخدام', category: 'living', areaM2: Math.round(roofArea * 0.40), dimensions: '5.5م × 4.8م', x: 46, y: 50, width: 42, height: 36, color: '#059669', floor: 'roof' },
        { id: 'pa_r3', name: 'تراس وسطحي مفتوح', category: 'outdoor', areaM2: Math.round(roofArea * 0.26), dimensions: '10.0م × 4.0م', x: 10, y: 12, width: 78, height: 34, color: '#10B981', floor: 'roof' },
      ],
    });
  }

  return enforcePlanExactGeometry({
    id: 'plan_a_functional',
    agentName: 'وكيل المخطط أ (التخطيط الوظيفي)',
    badge: 'أ — وظيفي وخصوصية',
    title: 'المخطط أ: انسيابية وظيفية وفصل خصوصية',
    strategy: 'أولوية الخصوصية، الإضاءة الطبيعية، وفصل مسارات الضيوف والعائلة والخدمة',
    rationale: 'يعتمد هذا المخطط على توزيع مدروس يقلل التقاطعات الحركية ويعزل الضيافة عن المعيشة العائلية مع فناء داخلي/خلفي يعزز التهوية والإضاءة الطبيعية.',
    builtUpAreaTotal: totalBUA,
    groundFootprintM2: groundFootprint,
    coveragePct,
    efficiencyScore: 93,
    circulationRatioPct: 11,
    maxHeightEstimateM: Number((brief.targetFloors * 3.6 + 0.6).toFixed(1)),
    providedParkingSpaces: Math.max(brief.parkingRequired, 2),
    floors,
    pros: [
      'فصل تام بين مسار الضيوف وحركة العائلة اليومية',
      'تهوية وإضاءة طبيعية ممتازة عبر الفناء والارتدادات',
      'سهولة الحركة وتقليل الممرات الضائعة إلى ~11%',
    ],
    tradeoffs: [
      'مساحة بناء إجمالية أقل بنحو 10–12% مقارنة بخيار تعظيم المساحة',
      'مناسب لمن يفضّل جودة الفراغ والحدائق على أقصى استثمار للمسطح',
    ],
    disclaimer: CONCEPT_DISCLAIMER_AR,
    source: 'local_engine',
    generatedAt: new Date().toISOString(),
  }, brief);
}

export async function runPlannerFunctionalAgent(
  brief: DesignBrief,
  provider: TextAgentProvider = 'gemini'
): Promise<AgentPlanVariant> {
  const env = deriveEnvelopeAndHeights(brief);
  const userPrompt = `صمّم «المخطط أ — التخطيط الوظيفي والخصوصية» بناءً على الموجز المعتمد التالي:
${JSON.stringify(brief, null, 2)}

الأرقام الهندسية الملزمة (TO SCALE بالمتر):
- أبعاد الأرض: شمال ${brief.dimensions.northM}م، جنوب ${brief.dimensions.southM}م، شرق ${brief.dimensions.eastM}م، غرب ${brief.dimensions.westM}م.
- الارتدادات (متر): شمال ${brief.setbacksM.north}م، جنوب ${brief.setbacksM.south}م، شرق ${brief.setbacksM.east}م، غرب ${brief.setbacksM.west}م.
- صافي عرض البناء المتاح: ${env.envelopeWidthM}م × عمق ${env.envelopeDepthM}م.
- ارتفاعات الأدوار: الأرضي ${env.floorHeightsM.ground}م${env.floorHeightsM.first ? `، الأول ${env.floorHeightsM.first}م` : ''}${env.floorHeightsM.roof ? `، الملحق ${env.floorHeightsM.roof}م` : ''} (الإجمالي مع الدروة: ${env.totalHeightM}م ≤ ${brief.maxHeightM}م).
- groundFootprintM2 لا يتجاوز ${brief.maxGroundFootprintM2} م² (نسبة التغطية ≤ ${brief.maxCoveragePct}%).
- عدد الأدوار: ${brief.targetFloors} أدوار (${brief.targetFloors >= 3 ? 'ground + first + roof ≤ 50%' : brief.targetFloors === 2 ? 'ground + first' : 'ground فقط'}).
- المواقف المطلوبة: ${brief.parkingRequired}.
- أعطِ كل غرفة إحداثيات نسبية نظيفة (x, y, width, height) داخل 4..96 دون تداخل عشوائي بحيث يسهل تحويلها لمضلعات غرف بالمتر وفتحات أبواب ونوافذ وكراج.
- اذكر مبرراً قصيراً، 3 إيجابيات، و2 مفاضلات.`;

  const ai = await callTextAgentStructured<any>(provider, {
    systemInstruction: PLANNER_A_SYSTEM_PROMPT,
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
      builtUpArea: Math.max(20, Math.round(Number(fl.builtUpArea) || 120)),
      description: String(fl.description || ''),
      rooms: sanitizeRooms(fl.rooms, fId),
    };
  });

  const fallback = buildLocalFunctionalPlan(brief);
  const groundFootprint = Math.min(
    brief.maxGroundFootprintM2,
    Math.max(80, Math.round(Number(ai.groundFootprintM2) || fallback.groundFootprintM2))
  );
  const totalBUA = Math.min(
    Math.round(brief.plotAreaM2 * brief.maxFAR),
    Math.max(groundFootprint, Math.round(Number(ai.builtUpAreaTotal) || fallback.builtUpAreaTotal))
  );

  return enforcePlanExactGeometry({
    id: 'plan_a_functional',
    agentName: 'وكيل المخطط أ (التخطيط الوظيفي)',
    badge: 'أ — وظيفي وخصوصية',
    title: String(ai.title || fallback.title),
    strategy: String(ai.strategy || fallback.strategy),
    rationale: String(ai.rationale || fallback.rationale),
    builtUpAreaTotal: totalBUA,
    groundFootprintM2: groundFootprint,
    coveragePct: Number(((groundFootprint / Math.max(1, brief.plotAreaM2)) * 100).toFixed(1)),
    efficiencyScore: Math.max(60, Math.min(99, Math.round(Number(ai.efficiencyScore) || 92))),
    circulationRatioPct: Math.max(6, Math.min(25, Math.round(Number(ai.circulationRatioPct) || 11))),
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
