import { AgentSession, DEFAULT_CLIENT_REQUIREMENTS } from '../types/agents';
import { LandDocumentData } from '../types';

const STORAGE_KEY = 'mukhatatati_agent_sessions_v1';
const ACTIVE_SESSION_KEY = 'mukhatatati_active_session_id_v1';

export function createNewAgentSession(
  name?: string,
  sourceLandData?: LandDocumentData
): AgentSession {
  const now = new Date().toISOString();
  const id = `session_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const cityLabel = sourceLandData?.city ? ` — ${sourceLandData.city}` : '';
  return {
    id,
    name: name || `جلسة تصميم${cityLabel} (${new Date().toLocaleDateString('ar-SA')})`,
    createdAt: now,
    updatedAt: now,
    sourceLandData,
    requirements: { ...DEFAULT_CLIENT_REQUIREMENTS },
    textProvider: 'gemini',
    brief: null,
    briefConfirmed: false,
    planA: null,
    planB: null,
    selectedPlanId: null,
    includeNeoClassicFacade: true,
    facades: {},
    selectedFacadeId: null,
    sbcReport: null,
    boqReport: null,
    finalReview: null,
    activeStep: 'brief',
  };
}

export function loadSessionsFromStorage(): AgentSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((s) => ({
      ...s,
      textProvider: s?.textProvider === 'openai' ? 'openai' : 'gemini',
    }));
  } catch {
    return [];
  }
}

export function saveSessionsToStorage(sessions: AgentSession[]): void {
  try {
    // Keep at most 12 recent sessions to avoid hitting localStorage quota
    const trimmed = sessions.slice(0, 12);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('Could not persist agent sessions:', err);
  }
}

export function loadActiveSessionId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveActiveSessionId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, id);
  } catch {
    // ignore storage errors
  }
}
