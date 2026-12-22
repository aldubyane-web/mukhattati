import { BlueprintOption, LandDocumentData } from '../types';
import {
  callGeminiText,
  hasClientGeminiKey,
  MissingClientGeminiKeyError,
} from './geminiClient';
import { callOpenAIText, hasClientOpenAIKey } from './openaiClient';

/**
 * Direct browser-to-AI SBC architectural consultant agent.
 * Hits https://generativelanguage.googleapis.com or https://api.openai.com directly —
 * never calls /api/refine-blueprint.
 */
export async function runConsultantAgent(
  landData: LandDocumentData,
  currentBlueprint: BlueprintOption,
  userPrompt: string
): Promise<string> {
  const prompt = `أنت مستشار معماري أول متخصص في كود البناء السعودي SBC (SBC 1101 / SBC 301 / SBC 602 / SBC 201).
بيانات الأرض: المساحة ${landData.totalArea}م²، التصنيف ${landData.zoningArabic}، المدينة ${landData.city}، الحي ${landData.neighborhood}.
الخيار المعماري الحالي: ${currentBlueprint.title} (مسطح البناء ${currentBlueprint.builtUpAreaTotal}م²).
طلب العميل للتعديل: "${userPrompt}"

المطلوب:
1. تقديم رد استشاري معماري رصين باللغة العربية يشرح كيفية تطبيق التعديل دون أي مخالفة للارتدادات أو الكود السعودي (SBC 1101 / 301 / 602).
2. توضيح الأثر على التكلفة والمساحات الصافية (الدور الأرضي، الأول، والملحق ≤ 50%).
3. إبراز بنود الكود ذات الصلة.`;

  if (hasClientGeminiKey()) {
    return await callGeminiText({ userPrompt: prompt, timeoutMs: 45000 });
  }
  if (hasClientOpenAIKey()) {
    return await callOpenAIText({ userPrompt: prompt, timeoutMs: 45000 });
  }
  throw new MissingClientGeminiKeyError();
}
