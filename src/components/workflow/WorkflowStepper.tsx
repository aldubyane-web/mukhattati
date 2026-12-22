import React from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Columns2,
  Download,
  FileCheck2,
  Palette,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AgentSession, TextAgentProvider, WorkflowStepId } from '../../types/agents';
import { ConceptDisclaimerBanner } from './AgentBadge';

interface WorkflowStepperProps {
  session: AgentSession;
  sessions: AgentSession[];
  activeStep: WorkflowStepId;
  hasClientKey: boolean;
  hasOpenAIKey: boolean;
  textProvider: TextAgentProvider;
  onChangeProvider: (provider: TextAgentProvider) => void;
  onSelectStep: (step: WorkflowStepId) => void;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession?: (id: string) => void;
}

const STEPS: { id: WorkflowStepId; label: string; icon: React.ComponentType<any> }[] = [
  { id: 'brief', label: 'موجز', icon: ClipboardList },
  { id: 'confirm', label: 'تأكيد', icon: FileCheck2 },
  { id: 'plans', label: 'مخططان للمقارنة', icon: Columns2 },
  { id: 'select', label: 'اختيار', icon: CheckCircle2 },
  { id: 'facades', label: 'واجهات', icon: Palette },
  { id: 'support', label: 'امتثال وكميات ومراجعة', icon: ShieldCheck },
  { id: 'export', label: 'تصدير', icon: Download },
];

export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({
  session,
  sessions,
  activeStep,
  hasClientKey,
  hasOpenAIKey,
  textProvider,
  onChangeProvider,
  onSelectStep,
  onSelectSession,
  onNewSession,
  onDeleteSession,
}) => {
  const isCompleted = (id: WorkflowStepId): boolean => {
    switch (id) {
      case 'brief':
        return Boolean(session.brief);
      case 'confirm':
        return session.briefConfirmed;
      case 'plans':
        return Boolean(session.planA && session.planB);
      case 'select':
        return Boolean(session.selectedPlanId);
      case 'facades':
        return Object.keys(session.facades || {}).length > 0 && Boolean(session.selectedFacadeId);
      case 'support':
        return Boolean(session.sbcReport && session.boqReport && session.finalReview);
      case 'export':
        return Boolean(session.finalReview?.readyForConceptExport);
    }
  };

  const canJumpTo = (id: WorkflowStepId): boolean => {
    if (id === 'brief') return true;
    if (id === 'confirm') return Boolean(session.brief);
    if (id === 'plans' || id === 'select') return Boolean(session.briefConfirmed);
    if (id === 'facades') return Boolean(session.selectedPlanId);
    if (id === 'support' || id === 'export') return Boolean(session.selectedPlanId);
    return false;
  };

  return (
    <div className="bg-[#131A2A] rounded-2xl border border-[#1E293B] p-4 sm:p-5 space-y-4 shadow-md">
      {/* Top row: Title, Key status note (read-only), Session Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-black text-[#F8F9FF] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#F59E0B]" />
              <span>فريق التصميم متعدد الوكلاء</span>
            </h2>
            <span
              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                (textProvider === 'openai' ? hasOpenAIKey : hasClientKey)
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
              }`}
            >
              {textProvider === 'openai'
                ? hasOpenAIKey
                  ? 'VITE_OPENAI_API_KEY متصل'
                  : 'VITE_OPENAI_API_KEY غير مضبوط'
                : hasClientKey
                ? 'VITE_GEMINI_API_KEY متصل'
                : 'VITE_GEMINI_API_KEY غير مضبوط'}
            </span>
          </div>
          <p className="text-xs text-[#B0B8D4] mt-0.5">
            تُخزَّن مخرجات كل وكيل بشكل مستقل داخل الجلسة لإمكانية إعادة توليد أي خطوة دون إعادة تشغيل الجلسة كاملة.
          </p>
        </div>

        {/* Provider Selector & Session Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Per-session Text Agents Provider Toggle */}
          <div
            className="flex items-center bg-[#0A0F1C] border border-[#1E293B] rounded-xl p-0.5 text-[11px]"
            title="مزوّد الوكلاء النصيين (المنسّق، المخططان، الامتثال، الكميات، المراجعة). الواجهات تبقى على Gemini دائماً."
          >
            <span className="px-2 text-[#94A3B8] font-semibold hidden sm:inline">المزوّد:</span>
            <button
              type="button"
              onClick={() => onChangeProvider('gemini')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                textProvider === 'gemini'
                  ? 'bg-[#F59E0B] text-slate-950'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              Gemini
            </button>
            <button
              type="button"
              onClick={() => onChangeProvider('openai')}
              className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                textProvider === 'openai'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              OpenAI
            </button>
          </div>
          <select
            value={session.id}
            onChange={(e) => onSelectSession(e.target.value)}
            className="bg-[#0A0F1C] border border-[#1E293B] text-[#F8F9FF] rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-[#F59E0B]"
            aria-label="اختيار جلسة سابقة"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onNewSession}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] border border-[#F59E0B]/35 text-xs font-bold transition cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>جلسة جديدة</span>
          </button>

          {sessions.length > 1 && onDeleteSession && (
            <button
              type="button"
              onClick={() => onDeleteSession(session.id)}
              className="p-1.5 rounded-xl bg-[#0A0F1C] hover:bg-red-500/20 text-[#B0B8D4] hover:text-red-300 border border-[#1E293B] transition cursor-pointer"
              title="حذف الجلسة الحالية"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Disclaimer */}
      <ConceptDisclaimerBanner compact />

      {/* Linear Step Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const done = isCompleted(step.id);
          const active = activeStep === step.id;
          const enabled = canJumpTo(step.id);

          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                disabled={!enabled}
                onClick={() => enabled && onSelectStep(step.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition shrink-0 ${
                  active
                    ? 'bg-[#F59E0B] text-slate-950 border-[#F59E0B] shadow-sm shadow-[#F59E0B]/25 cursor-pointer'
                    : done
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25 cursor-pointer'
                    : enabled
                    ? 'bg-[#0A0F1C] text-[#E2E8F0] border-[#1E293B] hover:border-[#F59E0B]/50 cursor-pointer'
                    : 'bg-[#0A0F1C]/50 text-[#64748B] border-[#1E293B]/60 cursor-not-allowed'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{step.label}</span>
              </button>
              {idx < STEPS.length - 1 && (
                <span className="text-[#475569] text-xs font-bold shrink-0">←</span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
