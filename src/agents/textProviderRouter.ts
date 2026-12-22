import { TextAgentProvider } from '../types/agents';
import {
  callGeminiStructured,
  hasClientGeminiKey,
  isMissingKeyError,
  StructuredAgentCallOptions,
} from './geminiClient';
import {
  callOpenAIStructured,
  hasClientOpenAIKey,
  isMissingOpenAIKeyError,
} from './openaiClient';

export function hasKeyForProvider(provider: TextAgentProvider): boolean {
  return provider === 'openai' ? hasClientOpenAIKey() : hasClientGeminiKey();
}

export function getMissingKeyVarName(provider: TextAgentProvider): string {
  return provider === 'openai' ? 'VITE_OPENAI_API_KEY' : 'VITE_GEMINI_API_KEY';
}

export function getProviderLabelArabic(provider: TextAgentProvider): string {
  return provider === 'openai' ? 'OpenAI' : 'Gemini';
}

export function isAnyMissingKeyError(err: unknown): boolean {
  return isMissingKeyError(err) || isMissingOpenAIKeyError(err);
}

/**
 * Dispatches a structured text-agent call to the selected provider (Gemini or OpenAI)
 * using the exact same prompt and JSON schema.
 */
export async function callTextAgentStructured<T>(
  provider: TextAgentProvider,
  options: StructuredAgentCallOptions
): Promise<T> {
  if (provider === 'openai') {
    return callOpenAIStructured<T>(options);
  }
  return callGeminiStructured<T>(options);
}
