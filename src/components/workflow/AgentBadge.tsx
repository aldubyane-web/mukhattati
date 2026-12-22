import React from 'react';
import { AlertTriangle, Cpu, Sparkles } from 'lucide-react';
import { AgentSource, CONCEPT_DISCLAIMER_AR } from '../../types/agents';

export const AgentSourceBadge: React.FC<{ source: AgentSource }> = ({ source }) => {
  if (source === 'gemini') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">
        <Sparkles className="w-3 h-3" />
        Gemini
      </span>
    );
  }
  if (source === 'openai') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[10px] font-bold">
        <Sparkles className="w-3 h-3" />
        OpenAI
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-bold">
      <Cpu className="w-3 h-3" />
      محرك محلي أولي
    </span>
  );
};

export const ConceptDisclaimerBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FDE68A] ${
        compact ? 'px-3 py-1.5 text-[11px]' : 'px-4 py-2.5 text-xs'
      } font-bold`}
    >
      <AlertTriangle className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#F59E0B] shrink-0`} />
      <span>{CONCEPT_DISCLAIMER_AR}</span>
    </div>
  );
};
