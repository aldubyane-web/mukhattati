import { GoogleGenAI } from '@google/genai';
import { extractApiErrorDetails } from '../utils/apiErrorFormat';

export const CLIENT_GEMINI_MODEL_PRIMARY = 'gemini-helium';
export const CLIENT_GEMINI_MODEL_FALLBACK = 'gemini-3.5-flash-lite';

export class MissingClientGeminiKeyError extends Error {
  constructor() {
    super(
      'مفتاح VITE_GEMINI_API_KEY غير مضبوط في متغيرات البيئة. تقرأ وحدات الوكلاء هذا المفتاح حصراً من import.meta.env.VITE_GEMINI_API_KEY ولا تحتوي على أي مفتاح ثابت.'
    );
    this.name = 'MissingClientGeminiKeyError';
  }
}

export function getClientGeminiApiKey(): string {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

export function hasClientGeminiKey(): boolean {
  const key = getClientGeminiApiKey();
  return key.length > 0 && key !== 'MY_GEMINI_API_KEY';
}

function createClient(): GoogleGenAI {
  const apiKey = getClientGeminiApiKey();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new MissingClientGeminiKeyError();
  }
  return new GoogleGenAI({ apiKey });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(
        () => reject(new Error(`انتهت مهلة استجابة الوكيل (${Math.round(timeoutMs / 1000)} ثانية).`)),
        timeoutMs
      )
    ),
  ]);
}

async function retryOnce<T>(fn: () => Promise<T>, delayMs = 600): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    const transient =
      msg.includes('429') ||
      msg.includes('503') ||
      msg.includes('UNAVAILABLE') ||
      msg.includes('RESOURCE_EXHAUSTED');
    if (transient) {
      await new Promise((r) => setTimeout(r, delayMs));
      return fn();
    }
    throw err;
  }
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```json')) {
    return trimmed.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
  }
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
  }
  return trimmed;
}

export interface StructuredAgentCallOptions {
  systemInstruction: string;
  userPrompt: string;
  schema: Record<string, unknown>;
  timeoutMs?: number;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}

/**
 * Invokes Gemini via @google/genai Interactions API with structured JSON output.
 * Reads API key EXCLUSIVELY from import.meta.env.VITE_GEMINI_API_KEY.
 */
export async function callGeminiStructured<T>(
  options: StructuredAgentCallOptions
): Promise<T> {
  const ai = createClient();
  const timeoutMs = options.timeoutMs ?? 45000;
  const models = [CLIENT_GEMINI_MODEL_PRIMARY, CLIENT_GEMINI_MODEL_FALLBACK];

  let lastError: unknown = null;

  for (const model of models) {
    try {
      const interaction = await withTimeout(
        retryOnce(() =>
          ai.interactions.create({
            model,
            system_instruction: options.systemInstruction,
            input: options.userPrompt,
            store: false,
            ...(options.thinkingLevel
              ? { generation_config: { thinking_level: options.thinkingLevel } }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: options.schema,
            },
          })
        ),
        timeoutMs
      );

      const rawText = interaction.output_text;
      if (!rawText || !rawText.trim()) {
        throw new Error('لم يُرجع الوكيل نصاً منظماً قابلاً للتحليل.');
      }

      const clean = stripMarkdownFences(rawText);
      return JSON.parse(clean) as T;
    } catch (err) {
      lastError = err;
    }
  }

  if (lastError instanceof MissingClientGeminiKeyError) {
    throw lastError;
  }

  const details = extractApiErrorDetails(lastError);
  const wrapped: any = new Error(details.rawLine || 'تعذر تنفيذ طلب وكيل Gemini.');
  wrapped.apiStatus = details.status;
  wrapped.apiMessage = details.message;
  throw wrapped;
}

export function isMissingKeyError(err: unknown): boolean {
  return err instanceof MissingClientGeminiKeyError;
}
