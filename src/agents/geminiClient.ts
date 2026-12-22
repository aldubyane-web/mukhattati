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

export interface GeminiInlineImage {
  data: string;
  mimeType: string;
  name?: string;
}

export interface GeminiVisionStructuredOptions {
  systemInstruction?: string;
  userPrompt: string;
  images: GeminiInlineImage[];
  schema: Record<string, unknown>;
  temperature?: number;
  timeoutMs?: number;
}

export interface GeminiTextOptions {
  systemInstruction?: string;
  userPrompt: string;
  temperature?: number;
  timeoutMs?: number;
}

async function fetchGeminiWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`انتهت مهلة استجابة Gemini API (${Math.round(timeoutMs / 1000)} ثانية).`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiGenerateContentDirect(
  model: string,
  body: Record<string, unknown>,
  timeoutMs: number
): Promise<string> {
  const apiKey = getClientGeminiApiKey();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new MissingClientGeminiKeyError();
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const response = await fetchGeminiWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    },
    timeoutMs
  );

  if (!response.ok) {
    const rawBody = await response.text().catch(() => '');
    let apiMsg = rawBody.trim();
    let apiStatus: string | number = response.status;
    try {
      const parsed = rawBody ? JSON.parse(rawBody) : null;
      if (parsed?.error) {
        if (parsed.error.message) apiMsg = String(parsed.error.message).trim();
        if (parsed.error.code) apiStatus = parsed.error.code;
        if (parsed.error.status) apiStatus = `${response.status} ${parsed.error.status}`;
      }
    } catch {
      // Preserve raw text verbatim
    }
    if (!apiMsg) apiMsg = response.statusText || 'Gemini API request failed';

    const err: any = new Error(`[HTTP ${apiStatus}] ${apiMsg}`);
    err.apiStatus = apiStatus;
    err.apiMessage = apiMsg;
    throw err;
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
        .trim()
    : '';

  if (!text) {
    const blockReason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
    const err: any = new Error(
      blockReason
        ? `لم يُرجع Gemini نصاً قابلاً للقراءة (finishReason/blockReason: ${blockReason}).`
        : 'لم يُرجع Gemini نصاً قابلاً للقراءة.'
    );
    err.apiStatus = response.status;
    err.apiMessage = blockReason ? String(blockReason) : 'Empty response candidates';
    throw err;
  }

  return text;
}

/**
 * Direct browser-to-Gemini multimodal vision call with structured JSON output.
 * Hits https://generativelanguage.googleapis.com directly — never calls any local /api path.
 */
export async function callGeminiVisionStructured<T>(
  options: GeminiVisionStructuredOptions
): Promise<T> {
  const apiKey = getClientGeminiApiKey();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new MissingClientGeminiKeyError();
  }

  const timeoutMs = options.timeoutMs ?? 60000;
  const models = [CLIENT_GEMINI_MODEL_PRIMARY, CLIENT_GEMINI_MODEL_FALLBACK];

  const parts: any[] = [];
  for (const img of options.images) {
    const cleanBase64 = img.data.includes('base64,') ? img.data.split('base64,')[1] : img.data;
    parts.push({
      inline_data: {
        mime_type: img.mimeType || 'image/jpeg',
        data: cleanBase64,
      },
    });
  }
  parts.push({ text: options.userPrompt });

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: options.temperature ?? 0,
      responseMimeType: 'application/json',
      responseSchema: options.schema,
    },
  };
  if (options.systemInstruction) {
    body.system_instruction = { parts: [{ text: options.systemInstruction }] };
  }

  let lastError: unknown = null;
  for (const model of models) {
    try {
      const rawText = await callGeminiGenerateContentDirect(model, body, timeoutMs);
      const clean = stripMarkdownFences(rawText);
      return JSON.parse(clean) as T;
    } catch (err: any) {
      lastError = err;
      if (err instanceof MissingClientGeminiKeyError) throw err;
      if (err?.apiStatus === 401 || err?.apiStatus === 403 || String(err?.apiStatus || '').startsWith('401') || String(err?.apiStatus || '').startsWith('403')) {
        throw err;
      }
    }
  }

  const details = extractApiErrorDetails(lastError);
  const wrapped: any = new Error(details.rawLine || 'تعذر قراءة المستند عبر Gemini API.');
  wrapped.apiStatus = details.status;
  wrapped.apiMessage = details.message;
  throw wrapped;
}

/**
 * Direct browser-to-Gemini plain text call (used by AIArchitectConsultant).
 * Hits https://generativelanguage.googleapis.com directly — never calls any local /api path.
 */
export async function callGeminiText(options: GeminiTextOptions): Promise<string> {
  const apiKey = getClientGeminiApiKey();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new MissingClientGeminiKeyError();
  }

  const timeoutMs = options.timeoutMs ?? 45000;
  const models = [CLIENT_GEMINI_MODEL_PRIMARY, CLIENT_GEMINI_MODEL_FALLBACK];

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: options.userPrompt }] }],
    ...(options.temperature !== undefined
      ? { generationConfig: { temperature: options.temperature } }
      : {}),
  };
  if (options.systemInstruction) {
    body.system_instruction = { parts: [{ text: options.systemInstruction }] };
  }

  let lastError: unknown = null;
  for (const model of models) {
    try {
      return await callGeminiGenerateContentDirect(model, body, timeoutMs);
    } catch (err: any) {
      lastError = err;
      if (err instanceof MissingClientGeminiKeyError) throw err;
      if (err?.apiStatus === 401 || err?.apiStatus === 403 || String(err?.apiStatus || '').startsWith('401') || String(err?.apiStatus || '').startsWith('403')) {
        throw err;
      }
    }
  }

  const details = extractApiErrorDetails(lastError);
  const wrapped: any = new Error(details.rawLine || 'تعذر الاتصال بخدمة Gemini API.');
  wrapped.apiStatus = details.status;
  wrapped.apiMessage = details.message;
  throw wrapped;
}
