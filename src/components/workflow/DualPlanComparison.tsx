import React, { useState } from 'react';
import { CheckCircle2, Columns2, Loader2, RefreshCw, ThumbsUp, AlertCircle } from 'lucide-react';
import { AgentPlanVariant, DesignBrief, PlanAgentId } from '../../types/agents';
import { AgentSourceBadge, ConceptDisclaimerBanner } from './AgentBadge';
import { PlanSvgCanvas } from './PlanSvgCanvas';

interface DualPlanComparisonProps {
  brief: DesignBrief;
  planA: AgentPlanVariant | null;
  planB: AgentPlanVariant | null;
  selectedPlanId: PlanAgentId | null;
  isLoadingA: boolean;
  isLoadingB: boolean;
  errorA: string | null;
  errorB: string | null;
  onRegenerateA: () => void;
  onRegenerateB: () => void;
  onRegenerateBoth: () => void;
  onSelectPlan: (id: PlanAgentId) => void;
}

export const DualPlanComparison: React.FC<DualPlanComparisonProps> = ({
  brief,
  planA,
  planB,
  selectedPlanId,
  isLoadingA,
  isLoadingB,
  errorA,
  errorB,
  onRegenerateA,
  onRegenerateB,
  onRegenerateBoth,
  onSelectPlan,
}) => {
  const [floorIndex, setFloorIndex] = useState<'ground' | 'first' | 'roof'>('ground');

  const renderPlanCard = (
    plan: AgentPlanVariant | null,
    id: PlanAgentId,
    label: string,
    accentHex: string,
    isLoading: boolean,
    err: string | null,
    onRegen: () => void
  ) => {
    const isSelected = selectedPlanId === id;
    const activeFloor =
      plan?.floors.find((f) => f.floorId === floorIndex) || plan?.floors[0] || null;

    return (
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition ${
          isSelected
            ? 'bg-[#172033] border-[#F59E0B] ring-2 ring-[#F59E0B]/20 shadow-lg'
            : 'bg-[#131A2A] border-[#1E293B] hover:border-[#3B82F6]/60'
        }`}
      >
        <div className="space-y-3.5">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="text-[10px] font-black px-2 py-0.5 rounded-full text-slate-950"
                  style={{ backgroundColor: accentHex }}
                >
                  {label}
                </span>
                {plan && <AgentSourceBadge source={plan.source} />}
                {isSelected && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">
                    <CheckCircle2 className="w-3 h-3" />
                    مختار للمرحلة التالية
                  </span>
                )}
              </div>
              <h4 className="text-sm sm:text-base font-black text-[#F8F9FF]">
                {plan ? plan.title : label}
              </h4>
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={onRegen}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] border border-[#1E293B] text-[11px] font-bold text-[#CBD5E1] cursor-pointer disabled:opacity-50 shrink-0"
              title="إعادة توليد هذا المخطط فقط"
            >
              {isLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span>إعادة توليد</span>
            </button>
          </div>

          {err && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs">
              {err}
            </div>
          )}

          {isLoading && !plan && (
            <div className="h-64 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex flex-col items-center justify-center gap-2 text-xs text-[#B0B8D4]">
              <Loader2 className="w-6 h-6 animate-spin text-[#F59E0B]" />
              <span>جاري توليد {label} بالتوازي...</span>
            </div>
          )}

          {plan && (
            <>
              {/* Short Architectural Rationale */}
              <p className="text-xs text-[#CBD5E1] leading-relaxed bg-[#0A0F1C] border border-[#1E293B] rounded-xl p-3">
                <strong className="text-[#F59E0B]">المبرر المعماري: </strong>
                {plan.rationale}
              </p>

              {/* Key Metrics */}
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
                  <div className="text-[10px] text-[#94A3B8]">المسطح</div>
                  <div className="font-mono font-black text-[#F8F9FF]">{plan.builtUpAreaTotal} م²</div>
                </div>
                <div className="p-2 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
                  <div className="text-[10px] text-[#94A3B8]">الأرضي</div>
                  <div className="font-mono font-black text-[#F8F9FF]">{plan.groundFootprintM2} م²</div>
                </div>
                <div className="p-2 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
                  <div className="text-[10px] text-[#94A3B8]">التغطية</div>
                  <div className="font-mono font-black text-[#F59E0B]">{plan.coveragePct}%</div>
                </div>
                <div className="p-2 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
                  <div className="text-[10px] text-[#94A3B8]">الممرات</div>
                  <div className="font-mono font-black text-emerald-300">{plan.circulationRatioPct}%</div>
                </div>
              </div>

              {/* SVG Floor Plan (TO SCALE) */}
              {activeFloor && (
                <div className="space-y-1.5">
                  <PlanSvgCanvas floor={activeFloor} brief={brief} accentHex={accentHex} />
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B] text-[10px] font-mono text-[#CBD5E1]">
                    <span>
                      مجموع الأدوار ={' '}
                      <strong className="text-[#F59E0B]">
                        {Math.round(plan.floors.reduce((s, f) => s + f.builtUpArea, 0) * 10) / 10} م²
                      </strong>{' '}
                      / المخطط: {plan.builtUpAreaTotal} م²
                    </span>
                    <span>
                      الارتفاع الكلي: <strong className="text-[#38BDF8]">{plan.maxHeightEstimateM}م</strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Pros & Tradeoffs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                <div className="p-2.5 rounded-xl bg-emerald-950/25 border border-emerald-500/25 space-y-1">
                  <div className="font-bold text-emerald-300 flex items-center gap-1">
                    <ThumbsUp className="w-3 h-3" />
                    نقاط القوة
                  </div>
                  <ul className="space-y-0.5 text-emerald-100/90 list-disc list-inside">
                    {plan.pros.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-950/25 border border-amber-500/25 space-y-1">
                  <div className="font-bold text-amber-300 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    مفاضلات
                  </div>
                  <ul className="space-y-0.5 text-amber-100/90 list-disc list-inside">
                    {plan.tradeoffs.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Select CTA */}
        {plan && (
          <button
            type="button"
            onClick={() => onSelectPlan(id)}
            className={`w-full py-2.5 rounded-xl font-black text-xs transition cursor-pointer flex items-center justify-center gap-2 ${
              isSelected
                ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
                : 'bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 shadow-sm shadow-[#F59E0B]/20'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isSelected
                ? 'المخطط المعتمد — متابعة إلى وكلاء الواجهات'
                : 'اختيار هذا المخطط للمتابعة إلى الواجهات'}
            </span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-black">
              3
            </span>
            <h3 className="text-base sm:text-xl font-bold text-[#F8F9FF] flex items-center gap-2">
              <Columns2 className="w-5 h-5 text-[#F59E0B]" />
              <span>مقارنة المخططين بالتوازي (القلب المعماري)</span>
            </h3>
          </div>
          <p className="text-xs text-[#B0B8D4] mt-0.5">
            يعمل وكيل المخطط أ (وظيفي) ووكيل المخطط ب (تعظيم المساحة) بالتوازي على الموجز المعتمد نفسه — اختر أحدهما لتوليد الواجهات له فقط.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Shared Floor Switcher */}
          <div className="flex items-center bg-[#0A0F1C] border border-[#1E293B] rounded-xl p-1 text-xs">
            {[
              { id: 'ground' as const, label: 'الأرضي' },
              { id: 'first' as const, label: 'الأول' },
              ...(brief.targetFloors >= 3 ? [{ id: 'roof' as const, label: 'الملحق' }] : []),
            ].map((fl) => (
              <button
                key={fl.id}
                type="button"
                onClick={() => setFloorIndex(fl.id)}
                className={`px-3 py-1 rounded-lg font-bold transition cursor-pointer ${
                  floorIndex === fl.id
                    ? 'bg-[#F59E0B] text-slate-950'
                    : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
                }`}
              >
                {fl.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isLoadingA || isLoadingB}
            onClick={onRegenerateBoth}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#131A2A] hover:bg-[#1E293B] text-[#F59E0B] border border-[#F59E0B]/35 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingA || isLoadingB ? 'animate-spin' : ''}`} />
            <span>إعادة توليد المخططين</span>
          </button>
        </div>
      </div>

      <ConceptDisclaimerBanner compact />

      {/* Side-by-side Comparison Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderPlanCard(
          planA,
          'plan_a_functional',
          'المخطط أ — تخطيط وظيفي',
          '#10B981',
          isLoadingA,
          errorA,
          onRegenerateA
        )}
        {renderPlanCard(
          planB,
          'plan_b_maximize',
          'المخطط ب — تعظيم المساحة',
          '#38BDF8',
          isLoadingB,
          errorB,
          onRegenerateB
        )}
      </div>
    </div>
  );
};
