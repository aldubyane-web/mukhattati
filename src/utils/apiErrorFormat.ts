export interface FormattedApiError {
  status: string | number | null;
  message: string;
  rawLine: string;
}

/**
 * Extracts the real status code and verbatim error message from Gemini / OpenAI / fetch errors
 * without masking or rewriting the original API response text.
 */
export function extractApiErrorDetails(err: unknown, fallbackStatus?: number | string | null): FormattedApiError {
  const anyErr = err as any;

  let status: string | number | null =
    anyErr?.apiStatus ??
    anyErr?.status ??
    anyErr?.statusCode ??
    anyErr?.code ??
    anyErr?.response?.status ??
    anyErr?.error?.code ??
    fallbackStatus ??
    null;

  let message = '';

  if (typeof anyErr?.apiMessage === 'string' && anyErr.apiMessage.trim()) {
    message = anyErr.apiMessage.trim();
  } else if (typeof anyErr?.error?.message === 'string' && anyErr.error.message.trim()) {
    message = anyErr.error.message.trim();
  } else if (typeof anyErr?.message === 'string' && anyErr.message.trim()) {
    message = anyErr.message.trim();
  } else if (typeof err === 'string' && err.trim()) {
    message = err.trim();
  } else if (err && typeof err === 'object') {
    try {
      message = JSON.stringify(err);
    } catch {
      message = String(err);
    }
  } else {
    message = String(err ?? 'Unknown error');
  }

  // Extract nested JSON message/code if @google/genai embedded JSON inside Error.message
  if (message.startsWith('{') && message.includes('"error"')) {
    try {
      const parsed = JSON.parse(message);
      if (parsed?.error) {
        if (status === null && (parsed.error.code ?? parsed.error.status)) {
          status = parsed.error.code ?? parsed.error.status;
        }
        if (typeof parsed.error.message === 'string' && parsed.error.message.trim()) {
          message = `${parsed.error.message.trim()}`;
        }
      }
    } catch {
      // keep raw message verbatim
    }
  }

  if (status === null) {
    const httpMatch = message.match(/\bHTTP\s*(\d{3})\b/i);
    if (httpMatch) {
      status = Number(httpMatch[1]);
    }
  }

  const hasStatusPrefix =
    status !== null &&
    (message.includes(`[${status}]`) ||
      message.includes(`HTTP ${status}`) ||
      message.includes(`status=${status}`));

  const rawLine =
    status !== null && !hasStatusPrefix ? `[HTTP/Code: ${status}] ${message}` : message;

  return { status, message, rawLine };
}
