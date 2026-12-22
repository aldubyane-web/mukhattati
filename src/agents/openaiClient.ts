import { StructuredAgentCallOptions } from './geminiClient';
import { extractApiErrorDetails } from '../utils/apiErrorFormat';

export const CLIENT_OPENAI_MODEL_PRIMARY = 'gpt-4.1-mini';
export const CLIENT_OPENAI_MODEL_FALLBACK = 'gpt-4o-mini';

export class MissingClientOpenAIKeyError extends Error {
  constructor() {
    super(
      'مفتاح VITE_OPENAI_API_KEY غير مضبوط في متغيرات البيئة. تقرأ وحدة عميل OpenAI هذا المفتاح حصراً من import.meta.env.VITE_OPENAI_API_KEY ولا تحتوي على أي مفتاح ثابت.'
    );
    this.name = 'MissingClientOpenAIKeyError';
  }
}

export function getClientOpenAIApiKey(): string {
  const key = import.meta.env.VITE_OPENAI_API_KEY;
  return typeof key === 'string' ? key.trim() : '';
}

export function hasClientOpenAIKey(): boolean {
  const key = getClientOpenAIApiKey();
  return key.length > 0 && key !== 'MY_OPENAI_API_KEY';
}

export function isMissingOpenAIKeyError(err: unknown): boolean {
  return err instanceof MissingClientOpenAIKeyError;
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

async function fetchWithTimeout(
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
      throw new Error(`انتهت مهلة استجابة وكيل OpenAI (${Math.round(timeoutMs / 1000)} ثانية).`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Invokes OpenAI Chat Completions API with structured JSON output matching the exact same
 * prompt and JSON schema used by the Gemini agents.
 * Reads API key EXCLUSIVELY from import.meta.env.VITE_OPENAI_API_KEY.
 */
export async function callOpenAIStructured<T>(
  options: StructuredAgentCallOptions
): Promise<T> {
  const apiKey = getClientOpenAIApiKey();
  if (!apiKey || apiKey === 'MY_OPENAI_API_KEY') {
    throw new MissingClientOpenAIKeyError();
  }

  const timeoutMs = options.timeoutMs ?? 45000;
  const models = [CLIENT_OPENAI_MODEL_PRIMARY, CLIENT_OPENAI_MODEL_FALLBACK];
  let lastError: unknown = null;

  for (const model of models) {
    try {
      const response = await fetchWithTimeout(
        'https://api.openai.com/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: options.systemInstruction },
              { role: 'user', content: options.userPrompt },
            ],
            response_format: {
              type: 'json_schema',
              json_schema: {
                name: 'agent_structured_output',
                schema: options.schema,
                strict: false,
              },
            },
          }),
        },
        timeoutMs
      );

      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
        let apiMsg = rawBody.trim();
        try {
          const parsed = rawBody ? JSON.parse(rawBody) : null;
          if (parsed?.error?.message) {
            apiMsg = parsed.error.message;
          }
        } catch {
          // Keep raw response body verbatim
        }
        if (!apiMsg) {
          apiMsg = response.statusText || 'OpenAI API request failed';
        }
        const statusLabel = `[HTTP ${response.status}] ${apiMsg}`;
        const err: any =
          response.status === 401 || response.status === 403
            ? new Error(
                `تعذر المصادقة مع OpenAI: تحقق من صحة المفتاح VITE_OPENAI_API_KEY — ${statusLabel}`
              )
            : new Error(statusLabel);
        err.apiStatus = response.status;
        err.apiMessage = apiMsg;
        throw err;
      }

      const data = await response.json();
      const rawText: string | undefined = data?.choices?.[0]?.message?.content;
      if (!rawText || !rawText.trim()) {
        throw new Error('لم يُرجع وكيل OpenAI نصاً منظماً قابلاً للتحليل.');
      }

      const clean = stripMarkdownFences(rawText);
      return JSON.parse(clean) as T;
    } catch (err) {
      lastError = err;
      // Do not retry auth errors across fallback models
      if (err instanceof Error && err.message.includes('VITE_OPENAI_API_KEY')) {
        throw err;
      }
    }
  }

  if (lastError instanceof MissingClientOpenAIKeyError) {
    throw lastError;
  }

  const details = extractApiErrorDetails(lastError);
  const wrapped: any = new Error(details.rawLine || 'تعذر تنفيذ طلب وكيل OpenAI.');
  wrapped.apiStatus = details.status;
  wrapped.apiMessage = details.message;
  throw wrapped;
}
