import express from 'express';
import http from 'http';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import { calculateSBCParameters, generateDistinctBlueprints, generateSBCReport, SAMPLE_PRESETS } from './src/utils/sbcRulesEngine';
import { generateFallbackFacades } from './src/utils/facadeEngine';
import { LandDocumentData, DocumentAnalysisResult, FacadeOption } from './src/types';

dotenv.config();

const app = express();
const PORT = 3000;

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

// Enable large payloads for base64 images and PDFs
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Lazy initialize Gemini client
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('GEMINI_API_KEY is not set. Using algorithmic architectural engine.');
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    appName: 'مُخطّطاتي — مصمم المخططات الهندسية الذكي',
    hasGeminiKey: !!process.env.GEMINI_API_KEY,
    timestamp: new Date().toISOString(),
  });
});

// Helper: Wrap promise with timeout
function withTimeout<T>(promise: Promise<T>, timeoutMs: number = 20000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs)
    ),
  ]);
}

// Helper: Retry an async operation with exponential backoff
async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  retries: number = 1,
  delayMs: number = 400
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const errorStr = JSON.stringify(error) || error?.message || '';
    const isTransient =
      error?.status === 'UNAVAILABLE' ||
      error?.code === 503 ||
      errorStr.includes('503') ||
      errorStr.includes('UNAVAILABLE') ||
      errorStr.includes('high demand') ||
      errorStr.includes('429') ||
      errorStr.includes('RESOURCE_EXHAUSTED');

    if (retries > 0 && isTransient) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return retryWithBackoff(fn, retries - 1, delayMs * 2);
    }
    throw error;
  }
}

// Helper: Resolve reliable MIME type from base64 prefix or filename
function resolveMimeType(file: { data?: string; mimeType?: string; name?: string }): string {
  const rawMime = (file.mimeType || '').toLowerCase().trim();
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.pdf') || rawMime === 'application/x-pdf' || rawMime === 'application/acrobat') {
    return 'application/pdf';
  }
  if (rawMime && rawMime !== 'application/octet-stream' && rawMime !== 'binary/octet-stream') {
    return rawMime;
  }
  const dataPrefixMatch = file.data?.match(/^data:([^;]+);base64,/i);
  if (dataPrefixMatch && dataPrefixMatch[1]) {
    const prefixMime = dataPrefixMatch[1].toLowerCase();
    return prefixMime === 'application/x-pdf' ? 'application/pdf' : prefixMime;
  }
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

// Helper: Call Gemini with supported free-tier models
async function generateContentWithFallback(
  ai: GoogleGenAI,
  params: any,
  timeoutMs: number = 35000
): Promise<any> {
  const modelsToTry = [
    'gemini-4-hydrogen',
    'gemini-3.5-flash-lite',
  ];

  let lastError: any = null;

  for (const model of modelsToTry) {
    try {
      const response = await withTimeout(
        retryWithBackoff(() =>
          ai.models.generateContent({
            ...params,
            model,
          })
        ),
        timeoutMs
      );
      return response;
    } catch (err: any) {
      lastError = err;
    }
  }

  throw lastError || new Error('فشل الاتصال بمحرك الذكاء الاصطناعي Gemini');
}

// Helper: Extract exact HTTP status code and verbatim raw error message from Gemini SDK / network errors
function extractServerApiError(err: any): {
  httpStatus: number;
  apiStatus: string | number | null;
  apiMessage: string;
} {
  let apiStatus: string | number | null =
    err?.status ?? err?.statusCode ?? err?.code ?? err?.response?.status ?? err?.error?.code ?? null;
  let apiMessage =
    (typeof err?.error?.message === 'string' && err.error.message.trim()) ||
    (typeof err?.message === 'string' && err.message.trim()) ||
    (() => {
      try {
        return JSON.stringify(err);
      } catch {
        return String(err ?? 'Unknown error');
      }
    })();

  // Unwrap embedded JSON error payload from @google/genai ApiError
  if (apiMessage.startsWith('{') && apiMessage.includes('"error"')) {
    try {
      const parsed = JSON.parse(apiMessage);
      if (parsed?.error) {
        if (apiStatus === null && (parsed.error.code ?? parsed.error.status)) {
          apiStatus = parsed.error.code ?? parsed.error.status;
        }
        if (typeof parsed.error.message === 'string' && parsed.error.message.trim()) {
          apiMessage = parsed.error.message.trim();
        }
      }
    } catch {
      // preserve verbatim text
    }
  }

  const numericCandidate =
    typeof apiStatus === 'number'
      ? apiStatus
      : typeof err?.status === 'number'
      ? err.status
      : typeof err?.code === 'number'
      ? err.code
      : null;

  const httpStatus =
    numericCandidate !== null && numericCandidate >= 400 && numericCandidate < 600
      ? numericCandidate
      : 502;

  return {
    httpStatus,
    apiStatus: apiStatus ?? httpStatus,
    apiMessage,
  };
}

// Helper: Normalize literal string without inventing defaults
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

function roundExact(val: number, decimals: number = 3): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function normalizeNumericString(raw: string): string {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  let out = raw
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(persianDigits.indexOf(d)))
    .replace(/٫/g, '.')
    .replace(/[,،٬\s]/g, '')
    .replace(/(م2|م²|م\.م|م\.ط|متر|m2|m²|m)/gi, '')
    .trim();
  return out;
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

// Document analysis and blueprint generation endpoint
app.post('/api/analyze-documents', async (req, res) => {
  try {
    const { files, presetKey, manualData, confirmedData } = req.body;

    let initialLandData: Partial<LandDocumentData>;
    let extractionSource: 'ai_vision' | 'preset' | 'manual' = 'preset';

    // Case 1: Selected a preset
    if (presetKey && SAMPLE_PRESETS[presetKey]) {
      initialLandData = { ...SAMPLE_PRESETS[presetKey].data };
      extractionSource = 'preset';
    }
    // Case 2: Confirmed data from the mandatory review table OR manual input
    else if (confirmedData || manualData) {
      const src = confirmedData || manualData;
      initialLandData = {
        ...src,
        isUserConfirmed: Boolean(confirmedData || src?.isUserConfirmed),
      };
      extractionSource = src?.extractedByAI ? 'ai_vision' : 'manual';
    }
    // Case 3: Uploaded files analyzed with Gemini Multimodal Vision (Literal Extraction ONLY -> returns needsReview: true)
    else if (files && Array.isArray(files) && files.length > 0) {
      const ai = getGeminiClient();

      if (!ai) {
        return res.status(503).json({
          error:
            'مفتاح Gemini API غير مُعد على الخادم لتحليل الملفات المرفوعة. يرجى إعداده في البيئة أو استخدام زر "إدخال يدوي / تعديل الأبعاد".',
        });
      }

      const contentsParts: any[] = [];
      const targetFiles = files.slice(0, 20);

      targetFiles.forEach((file: { data: string; mimeType: string; name: string }) => {
        const cleanBase64 = file.data.includes('base64,')
          ? file.data.split('base64,')[1]
          : file.data;

        contentsParts.push({
          inlineData: {
            data: cleanBase64,
            mimeType: resolveMimeType(file),
          },
        });
      });

      contentsParts.push({
        text: `أنت مُدقق هندسي ومتخصص في قراءة واستخراج النصوص والبيانات حرفياً من مستندات (رخص البناء والقرارات المساحية السعودية) بأعلى درجات الدقة والأمانة العلمية.

⚠️ قواعد صارمة جداً — يُمنع مخالفتها منعاً باتاً:
1. الاستخراج الحرفي التام للأرقام والكسور العشرية (Zero Fabrication & Exact Decimals):
   - انقل جميع الحقول، الأرقام، الكسور العشرية، الأسماء، المكونات، الأدوار، عدد الوحدات، المساحات، الحدود، الأطوال، الارتدادات، والملاحظات كما وردت في المستند حرفياً بالضبط دون أي تحريف أو تقريب أو اجتهاد أو تعبئة قيم افتراضية.
   - احتفظ بجميع الكسور العشرية كاملة كما هي مطبوعة في الوثيقة (مثال: إذا كُتب 452.75 أو 1240.38 أو 18.65 فلا تقرّبها أبداً إلى 453 أو 1240 أو 19!).
   - حوّل الأرقام الهندية/العربية (٠١٢٣٤٥٦٧٨٩) والفاصلة العشرية (٫) إن وجدت إلى أرقام قياسية بنفس الدقة العشرية حرفياً.
   - ميّز بدقة تامة بين:
     * totalArea: إجمالي مساحة قطعة الأرض فقط (م²).
     * totalBuiltUpAreaM2: إجمالي مساحة البناء الكلية / إجمالي مسطحات البناء المطبوعة في الرخصة (م²). إذا لم تكن مطبوعة فأعدها null ولا تضع مساحة الأرض مكانها!
   - إذا لم تُذكر معلومة نصية في المستند: اكتب حرفياً "غير مذكور في المستند".
   - إذا كانت المعلومة موجودة في الصورة/الملف ولكنها غير مقروءة أو مطموسة: اكتب حرفياً "غير واضح".
   - بالنسبة للأرقام غير المذكورة أو غير الواضحة: أعدها null (ولا تخترع أبداً أرقاماً مثل 600 أو 20 أو 30 أو 2.5 أو 101 أو الرياض!).
   - أدرج اسم كل حقل مفقود أو غير واضح في مصفوفة missingOrUnclearFields باللغة العربية.

2. استخراج جدول مكونات البناء والأدوار والوحدات حرفياً (components):
   - اقرأ جميع صفوف جدول مكونات البناء / الأدوار / الوحدات الوارد في رخصة البناء كما هو بدقة كاملة (مثال: قبو، دور أرضي، ميزانين، دور أول، أدوار متكررة، ملحق علوي، ملحق أرضي، محلات تجارية، غرفة سائق، سور... إلخ).
   - لكل مكون استخرج:
     * name: اسم المكون كما ورد في المستند حرفياً.
     * floorType: أحد القيم ('basement' | 'ground' | 'first' | 'typical' | 'annex' | 'commercial_shops' | 'other').
     * areaM2: المساحة بالمتر المربع للسطر حرفياً بكامل كسورها العشرية (أو null إن كان السطر بالمتر الطولي مثل السور أو لم تُذكر مساحة). إذا كان السطر مخصصاً للسور بالمتر الطولي فاكتب الطول في notes ولا تضعه في areaM2 إلا إذا كان مذكوراً كـ م².
     * unitsCount: عدد الوحدات كما ورد في الجدول (أو null إن لم يُذكر).
     * usage: الاستخدام المذكور حرفياً (أو "غير مذكور في المستند").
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

أعد النتيجة بصيغة JSON مطابقة للمخطط الصارم المحدد فقط.`,
      });

      let geminiResponse: any;
      try {
        geminiResponse = await generateContentWithFallback(
          ai,
          {
            contents: { parts: contentsParts },
            config: {
              temperature: 0,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  isReadable: { type: Type.BOOLEAN },
                  missingOrUnclearFields: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  rawDocumentSummary: { type: Type.STRING },
                  documentType: { type: Type.STRING, description: 'qarar_masahi, building_license, or both' },
                  documentNumber: { type: Type.STRING },
                  licenseNumber: { type: Type.STRING },
                  plotNumber: { type: Type.STRING },
                  planNumber: { type: Type.STRING },
                  neighborhood: { type: Type.STRING },
                  city: { type: Type.STRING },
                  totalArea: { type: Type.NUMBER, nullable: true },
                  totalBuiltUpAreaM2: { type: Type.NUMBER, nullable: true },
                  deedNumber: { type: Type.STRING },
                  ownerName: { type: Type.STRING },
                  buildingTypeLiteral: { type: Type.STRING },
                  zoning: { type: Type.STRING, description: 'residential, commercial, markets_centers, or malls_public' },
                  zoningArabic: { type: Type.STRING },
                  allowedCoveragePercentage: { type: Type.NUMBER, nullable: true },
                  upperFloorCoveragePercentage: { type: Type.NUMBER, nullable: true },
                  floorAreaRatioFAR: { type: Type.NUMBER, nullable: true },
                  maxFloors: { type: Type.NUMBER, nullable: true },
                  maxHeightMeters: { type: Type.NUMBER, nullable: true },
                  totalUnitsCount: { type: Type.NUMBER, nullable: true },
                  parkingSpotsPrinted: { type: Type.NUMBER, nullable: true },
                  northLength: { type: Type.NUMBER, nullable: true },
                  northType: { type: Type.STRING },
                  northStreetWidth: { type: Type.NUMBER, nullable: true },
                  northStreetName: { type: Type.STRING },
                  northNeighborName: { type: Type.STRING },
                  northIsCommercial: { type: Type.BOOLEAN, nullable: true },
                  northPrintedSetback: { type: Type.NUMBER, nullable: true },
                  northLiteralDescription: { type: Type.STRING },
                  southLength: { type: Type.NUMBER, nullable: true },
                  southType: { type: Type.STRING },
                  southStreetWidth: { type: Type.NUMBER, nullable: true },
                  southStreetName: { type: Type.STRING },
                  southNeighborName: { type: Type.STRING },
                  southIsCommercial: { type: Type.BOOLEAN, nullable: true },
                  southPrintedSetback: { type: Type.NUMBER, nullable: true },
                  southLiteralDescription: { type: Type.STRING },
                  eastLength: { type: Type.NUMBER, nullable: true },
                  eastType: { type: Type.STRING },
                  eastStreetWidth: { type: Type.NUMBER, nullable: true },
                  eastStreetName: { type: Type.STRING },
                  eastNeighborName: { type: Type.STRING },
                  eastIsCommercial: { type: Type.BOOLEAN, nullable: true },
                  eastPrintedSetback: { type: Type.NUMBER, nullable: true },
                  eastLiteralDescription: { type: Type.STRING },
                  westLength: { type: Type.NUMBER, nullable: true },
                  westType: { type: Type.STRING },
                  westStreetWidth: { type: Type.NUMBER, nullable: true },
                  westStreetName: { type: Type.STRING },
                  westNeighborName: { type: Type.STRING },
                  westIsCommercial: { type: Type.BOOLEAN, nullable: true },
                  westPrintedSetback: { type: Type.NUMBER, nullable: true },
                  westLiteralDescription: { type: Type.STRING },
                  components: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        floorType: {
                          type: Type.STRING,
                          description: 'basement, ground, first, typical, annex, commercial_shops, or other',
                        },
                        areaM2: { type: Type.NUMBER, nullable: true },
                        unitsCount: { type: Type.NUMBER, nullable: true },
                        usage: { type: Type.STRING },
                        notes: { type: Type.STRING },
                      },
                      required: ['name', 'floorType'],
                    },
                  },
                  specialConditions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  extractedNotes: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['isReadable'],
              },
            },
          },
          60000
        );
      } catch (visionErr: any) {
        const { httpStatus, apiStatus, apiMessage } = extractServerApiError(visionErr);
        console.error('Gemini vision error:', { httpStatus, apiStatus, apiMessage });
        return res.status(httpStatus).json({
          error: 'فشل قراءة المستند عبر Gemini API. يرجى المحاولة بصورة أوضح أو استخدام الإدخال اليدوي.',
          apiStatus,
          apiMessage,
        });
      }

      let rawText = geminiResponse?.text || '';
      if (!rawText) {
        return res.status(502).json({
          error: 'لم يُرجع محرك الذكاء الاصطناعي بيانات قابلة للقراءة من المستند.',
        });
      }

      if (rawText.includes('```json')) {
        rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      } else if (rawText.includes('```')) {
        rawText = rawText.replace(/```/g, '').trim();
      }

      let extracted: any;
      try {
        extracted = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          error: 'تعذر تفسير مخرجات استخراج المستند من الذكاء الاصطناعي.',
        });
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
      const hasLiteralSetbacks = [nSetback, sSetback, eSetback, wSetback].some((x) => x !== null && x > 0);

      const nStreetW = parseOptionalNumber(extracted.northStreetWidth);
      const sStreetW = parseOptionalNumber(extracted.southStreetWidth);
      const eStreetW = parseOptionalNumber(extracted.eastStreetWidth);
      const wStreetW = parseOptionalNumber(extracted.westStreetWidth);

      const nLen = parseOptionalNumber(extracted.northLength) || 0;
      const sLen = parseOptionalNumber(extracted.southLength) || 0;
      const eLen = parseOptionalNumber(extracted.eastLength) || 0;
      const wLen = parseOptionalNumber(extracted.westLength) || 0;
      const totalArea = parseOptionalNumber(extracted.totalArea) || 0;

      // Derive literal ground / first / roof annex from extracted components ONLY (no phantom annex, no rounding!)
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

      const zoningVal = ['residential', 'commercial', 'markets_centers', 'malls_public'].includes(extracted.zoning)
        ? (extracted.zoning as any)
        : 'residential';

      const buildingTypeLiteral = normalizeLiteralText(extracted.buildingTypeLiteral || extracted.zoningArabic);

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
      if (groundCovParsed === null || groundCovParsed <= 0) missingList.add('نسبة البناء المسموحة للدور الأرضي (%)');
      if (upperCovParsed === null || upperCovParsed <= 0) missingList.add('نسبة البناء المسموحة للأدوار العليا (%)');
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
          extracted.zoningArabic && normalizeLiteralText(extracted.zoningArabic) !== 'غير مذكور في المستند'
            ? normalizeLiteralText(extracted.zoningArabic)
            : buildingTypeLiteral,
        zoningReason:
          normalizeLiteralText(extracted.rawDocumentSummary) !== 'غير مذكور في المستند'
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
            isCommercialStreet: Boolean(extracted.northIsCommercial) || (nStreetW !== null && nStreetW >= 30),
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
            isCommercialStreet: Boolean(extracted.southIsCommercial) || (sStreetW !== null && sStreetW >= 30),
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
            isCommercialStreet: Boolean(extracted.eastIsCommercial) || (eStreetW !== null && eStreetW >= 30),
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
            isCommercialStreet: Boolean(extracted.westIsCommercial) || (wStreetW !== null && wStreetW >= 30),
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
          groundCompArea || firstCompArea || typicalCompArea || annexCompArea || basementCompArea || printedTotalBUA
            ? {
                groundM2: roundExact(groundCompArea + otherBuildableArea, 2),
                firstM2: roundExact(firstCompArea + typicalCompArea, 2),
                roofAnnexM2: roundExact(annexCompArea, 2),
                totalM2: printedTotalBUA && printedTotalBUA > 0
                  ? roundExact(printedTotalBUA, 2)
                  : roundExact(groundCompArea + otherBuildableArea + firstCompArea + typicalCompArea + annexCompArea + basementCompArea, 2),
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
                totalShopsAreaM2: roundExact(shopComps.reduce((s, c) => s + (c.areaM2 || 0), 0), 2) || 100,
                mezzanineAllowed: parsedComponents.some((c) => c.name.includes('ميزانين')),
                frontSetbackApplied: sSetback ?? nSetback ?? 4,
                parkingSpacesFront: Math.max(2, totalShopsUnits || 2),
                facadeStyle: 'modern_glass',
              }
            : undefined,
        notes:
          Array.isArray(extracted.extractedNotes) && extracted.extractedNotes.length > 0
            ? extracted.extractedNotes.map((n: any) => normalizeLiteralText(n)).filter((s: string) => s !== 'غير مذكور في المستند')
            : ['غير مذكور في المستند (لا توجد ملاحظات إضافية مطبوعة)'],
      };

      const clarificationMessage =
        extracted.isReadable === false
          ? 'المستند المرفق يحتوي على أجزاء غير واضحة. يرجى مراجعة الجدول أدناه وتعديل أي حقل يحمل وسم (غير واضح) أو (غير مذكور في المستند) قبل اعتماد التوليد.'
          : 'تم استخراج بيانات المستند حرفياً كما وردت دون افتراض أي قيم غير مذكورة. يرجى مراجعة الجدول وتأكيد المكونات والأبعاد قبل توليد المخططات.';

      // Always pause at mandatory Review & Confirmation stage after file extraction
      return res.json({
        needsReview: true,
        extractionSource: 'ai_vision',
        extractedData: literalDraftData,
        missingFields: Array.from(missingList),
        clarificationMessage,
        isReadable: extracted.isReadable !== false,
      });
    } else {
      initialLandData = { ...SAMPLE_PRESETS.residential_riyadh.data };
      extractionSource = 'preset';
    }

    // Execute SBC regulatory calculations honoring confirmed components & literal permit values
    const sbcParams = calculateSBCParameters(initialLandData);

    const preserveText = (val: any): string => {
      if (extractionSource === 'preset') {
        return typeof val === 'string' && val.trim() ? val.trim() : 'غير مذكور في المستند';
      }
      return normalizeLiteralText(val);
    };

    const keepConfirmedSetbacks = Boolean(initialLandData.literalSetbacksMentioned || initialLandData.isUserConfirmed);

    const resolveBoundarySetback = (b: any, sbcVal: number) => {
      const confirmedActual = Number(b?.actualSetback);
      const printed = b?.printedSetback;
      if (keepConfirmedSetbacks && Number.isFinite(confirmedActual) && confirmedActual > 0) {
        return {
          requiredSetback: sbcVal,
          actualSetback: Number(confirmedActual.toFixed(2)),
          printedSetback: printed ?? confirmedActual,
        };
      }
      return {
        requiredSetback: sbcVal,
        actualSetback: sbcVal,
        printedSetback: printed ?? null,
      };
    };

    const nSet = resolveBoundarySetback(initialLandData.boundaries?.north, sbcParams.setbacks.north);
    const sSet = resolveBoundarySetback(initialLandData.boundaries?.south, sbcParams.setbacks.south);
    const eSet = resolveBoundarySetback(initialLandData.boundaries?.east, sbcParams.setbacks.east);
    const wSet = resolveBoundarySetback(initialLandData.boundaries?.west, sbcParams.setbacks.west);

    const fullLandData: LandDocumentData = {
      documentType: initialLandData.documentType || 'qarar_masahi',
      documentNumber: preserveText(initialLandData.documentNumber),
      licenseNumber: preserveText(initialLandData.licenseNumber),
      plotNumber: preserveText(initialLandData.plotNumber),
      planNumber: preserveText(initialLandData.planNumber),
      neighborhood: preserveText(initialLandData.neighborhood),
      city: preserveText(initialLandData.city),
      totalArea:
        extractionSource === 'preset'
          ? Number(initialLandData.totalArea) || 600
          : roundExact(Number(initialLandData.totalArea) || 0, 3),
      totalBuiltUpAreaM2:
        initialLandData.totalBuiltUpAreaM2 !== undefined && initialLandData.totalBuiltUpAreaM2 !== null
          ? roundExact(Number(initialLandData.totalBuiltUpAreaM2), 3)
          : null,
      deedNumber: preserveText(initialLandData.deedNumber),
      ownerName: preserveText(initialLandData.ownerName),
      buildingTypeLiteral: initialLandData.buildingTypeLiteral || sbcParams.zoningArabic,
      totalUnitsCount: initialLandData.totalUnitsCount ?? null,
      extractedComponents: initialLandData.extractedComponents,
      literalSetbacksMentioned: initialLandData.literalSetbacksMentioned,
      isUserConfirmed: Boolean(initialLandData.isUserConfirmed),
      missingOrUnclearFields: initialLandData.missingOrUnclearFields,
      rawDocumentSummary: initialLandData.rawDocumentSummary,
      zoning: sbcParams.zoning,
      zoningArabic: sbcParams.zoningArabic,
      zoningReason: sbcParams.zoningReason,
      boundaries: {
        north: { ...initialLandData.boundaries!.north, ...nSet },
        south: { ...initialLandData.boundaries!.south, ...sSet },
        east: { ...initialLandData.boundaries!.east, ...eSet },
        west: { ...initialLandData.boundaries!.west, ...wSet },
      },
      allowedCoveragePercentage: sbcParams.allowedCoveragePercentage,
      maxFloors: sbcParams.maxFloors,
      maxHeightMeters: sbcParams.maxHeightMeters,
      floorAreaRatioFAR: sbcParams.floorAreaRatioFAR,
      parkingSpotsRequired: sbcParams.parkingSpotsRequired,
      netFloorAreas: sbcParams.netFloorAreas,
      sbcCodesApplied: sbcParams.sbcCodesApplied,
      extractedByAI: extractionSource === 'ai_vision' || Boolean(initialLandData.extractedByAI),
      commercialShopsConfig: initialLandData.commercialShopsConfig,
      notes: initialLandData.notes?.length
        ? initialLandData.notes
        : ['تمت المطابقة مع كود البناء السعودي SBC'],
    };

    // Generate blueprints strictly aligned with confirmed components
    const blueprints = generateDistinctBlueprints(fullLandData);

    // Generate complete SBC compliance report
    const sbcReport = generateSBCReport(fullLandData, blueprints.optimal);

    const summaryText =
      extractionSource === 'ai_vision'
        ? `تم اعتماد البيانات الحرفية من المستند وتوليد المخططات المطابقة لتصنيف (${fullLandData.buildingTypeLiteral || fullLandData.zoningArabic}) بمساحة أرض ${fullLandData.totalArea} م² ومكونات معتمدة.`
        : `تم تحليل بيانات الأرض واعتماد تصنيف (${fullLandData.zoningArabic}) وتوليد الخيارات المعمارية المطابقة لكود البناء السعودي SBC.`;

    const result: DocumentAnalysisResult = {
      landData: fullLandData,
      blueprints,
      sbcReport,
      aiAnalysisSummary: summaryText,
      extractionSource,
    };

    res.json(result);
  } catch (error: any) {
    console.error('Error analyzing document:', error);
    const { httpStatus, apiStatus, apiMessage } = extractServerApiError(error);
    res.status(httpStatus === 502 ? 500 : httpStatus).json({
      error: 'فشل في تحليل المستندات.',
      apiStatus,
      apiMessage,
    });
  }
});

// Custom blueprint refinement endpoint (Interactive Architectural AI Consultant)
app.post('/api/refine-blueprint', async (req, res) => {
  try {
    const { landData, currentBlueprint, userPrompt } = req.body;
    const ai = getGeminiClient();

    if (!ai) {
      return res.status(503).json({
        error: 'مفتاح Gemini API غير مُعد على الخادم لتشغيل المستشار المعماري الذكي.',
      });
    }

    const prompt = `أنت مستشار معماري أول متخصص في كود البناء السعودي SBC (SBC 1101 / SBC 301 / SBC 602 / SBC 201).
بيانات الأرض: المساحة ${landData.totalArea}م²، التصنيف ${landData.zoningArabic}، المدينة ${landData.city}، الحي ${landData.neighborhood}.
الخيار المعماري الحالي: ${currentBlueprint.title} (مسطح البناء ${currentBlueprint.builtUpAreaTotal}م²).
طلب العميل للتعديل: "${userPrompt}"

المطلوب:
1. تقديم رد استشاري معماري رصين باللغة العربية يشرح كيفية تطبيق التعديل دون أي مخالفة للارتدادات أو الكود السعودي (SBC 1101 / 301 / 602).
2. توضيح الأثر على التكلفة والمساحات الصافية (الدور الأرضي، الأول، والملحق ≤ 50%).
3. إبراز بنود الكود ذات الصلة.`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
    });

    res.json({
      success: true,
      consultantAdvice: response.text,
      blueprint: currentBlueprint,
    });
  } catch (err: any) {
    console.error('Error in refine-blueprint:', err);
    const { httpStatus, apiStatus, apiMessage } = extractServerApiError(err);
    res.status(httpStatus === 502 ? 500 : httpStatus).json({
      error: `خطأ في معالجة طلب التعديل (${apiStatus}): ${apiMessage}`,
      apiStatus,
      apiMessage,
    });
  }
});

// Generate 3 Luxury Facade Options via Gemini API with resilient fallback
app.post('/api/generate-facades', async (req, res) => {
  const { landData, blueprint } = req.body || {};

  if (!landData || !blueprint) {
    return res.status(400).json({ error: 'بيانات الأرض والمخطط مطلوبة لتوليد الواجهات.' });
  }

  const fallbackList = generateFallbackFacades(landData, blueprint);
  const ai = getGeminiClient();

  if (!ai) {
    return res.json({
      facades: fallbackList,
      source: 'fallback',
      note: 'تم توفير البديل التلقائي الجاهز للواجهات الثلاث وفق أبعاد المشروع.',
    });
  }

  try {
    const northLen = landData.boundaries?.north?.length || 20;
    const eastLen = landData.boundaries?.east?.length || 30;
    const facadeAreaM2 = Math.round((blueprint.builtUpAreaTotal || 600) * 0.85);
    const baseRate = blueprint.id === 'economical' ? 120 : blueprint.id === 'premium' ? 255 : 175;

    const prompt = `أنت مصمم واجهات معمارية سعودي عالمي متخصص في الفلل والمشاريع الفاخرة وكود البناء السعودي (SBC 1101 / SBC 602).
بيانات المشروع:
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

    const response = await generateContentWithFallback(
      ai,
      {
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              facades: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: {
                      type: Type.STRING,
                      description: 'Must be one of: modern_luxury, neoclassic_luxury, saudi_heritage_luxury',
                    },
                    name: { type: Type.STRING },
                    styleTag: { type: Type.STRING },
                    description: { type: Type.STRING },
                    materials: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    primaryHex: { type: Type.STRING },
                    secondaryHex: { type: Type.STRING },
                    accentHex: { type: Type.STRING },
                    glassHex: { type: Type.STRING },
                    paletteNames: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    relativeCostLabel: { type: Type.STRING },
                    costMultiplier: { type: Type.NUMBER },
                    glazingRatioLabel: { type: Type.STRING },
                    technicalNotes: { type: Type.STRING },
                  },
                  required: ['id', 'name', 'styleTag', 'description', 'materials', 'relativeCostLabel', 'costMultiplier'],
                },
              },
            },
            required: ['facades'],
          },
        },
      },
      14000
    );

    let raw = (response?.text || '').trim();
    if (raw.includes('```json')) raw = raw.replace(/```json/g, '').replace(/```/g, '').trim();
    else if (raw.includes('```')) raw = raw.replace(/```/g, '').trim();

    const parsed = JSON.parse(raw);
    const aiFacadesRaw: any[] = Array.isArray(parsed?.facades) ? parsed.facades : [];

    if (aiFacadesRaw.length < 3) {
      return res.json({ facades: fallbackList, source: 'fallback' });
    }

    const validHex = (hex: any, def: string) =>
      typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex.trim()) ? hex.trim() : def;

    const merged: FacadeOption[] = fallbackList.map((fb, idx) => {
      const match = aiFacadesRaw.find((f) => f.id === fb.id) || aiFacadesRaw[idx];
      if (!match) return fb;
      const mult =
        typeof match.costMultiplier === 'number' && match.costMultiplier >= 0.85 && match.costMultiplier <= 1.65
          ? Number(match.costMultiplier.toFixed(2))
          : fb.costMultiplier;

      return {
        id: fb.id,
        name: match.name || fb.name,
        styleTag: match.styleTag || fb.styleTag,
        description: match.description || fb.description,
        materials: Array.isArray(match.materials) && match.materials.length > 0 ? match.materials.slice(0, 5) : fb.materials,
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

    res.json({ facades: merged, source: 'gemini' });
  } catch (err: any) {
    console.warn('Gemini facade generation fallback triggered:', err?.message || err);
    res.json({
      facades: fallbackList,
      source: 'fallback',
      note: 'تم تفعيل البديل التلقائي الجاهز للواجهات الثلاث لضمان استمرارية التصميم.',
    });
  }
});

// Vite middleware / production static handler
async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mokhattatati Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
