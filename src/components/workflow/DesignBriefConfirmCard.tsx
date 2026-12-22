import React from 'react';
import {
  CheckCircle2,
  Columns2,
  Loader2,
  RefreshCw,
  Ruler,
  ShieldAlert,
} from 'lucide-react';
import { BudgetTierId, DesignBrief, getBudgetTierArabic } from '../../types/agents';
import { AgentSourceBadge, ConceptDisclaimerBanner } from './AgentBadge';

interface DesignBriefConfirmCardProps {
  brief: DesignBrief;
  isConfirmed: boolean;
  isRegenerating: boolean;
  isGeneratingPlans: boolean;
  errorMessage?: string | null;
  onUpdateBrief: (updated: DesignBrief) => void;
  onRegenerateBrief: () => void;
  onConfirmAndGeneratePlans: () => void;
}

export const DesignBriefConfirmCard: React.FC<DesignBriefConfirmCardProps> = ({
  brief,
  isConfirmed,
  isRegenerating,
  isGeneratingPlans,
  errorMessage,
  onUpdateBrief,
  onRegenerateBrief,
  onConfirmAndGeneratePlans,
}) => {
  const floorLabel = (f: string) =>
    f === 'ground' ? 'الأرضي' : f === 'first' ? 'الأول' : f === 'roof' ? 'الملحق' : 'القبو';

  return (
    <div className="bg-[#131A2A] rounded-2xl border border-[#F59E0B]/40 p-5 sm:p-6 space-y-5 shadow-md">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#1E293B]">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-black">
              2
            </span>
            <h3 className="text-base sm:text-lg font-bold text-[#F8F9FF]">
              تأكيد «موجز التصميم» الموحّد قبل التوليد
            </h3>
            <AgentSourceBadge source={brief.source} />
            {isConfirmed && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                تم التأكيد
              </span>
            )}
          </div>
          <p className="text-xs text-[#B0B8D4] leading-relaxed">{brief.summary}</p>
        </div>

        <button
          type="button"
          disabled={isRegenerating || isGeneratingPlans}
          onClick={onRegenerateBrief}
          className="self-start flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] text-[#E2E8F0] border border-[#1E293B] text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          {isRegenerating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5 text-[#F59E0B]" />
          )}
          <span>إعادة توليد الموجز فقط</span>
        </button>
      </div>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-950/35 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Key Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
          <div className="text-[10px] text-[#94A3B8]">مساحة الأرض</div>
          <div className="text-sm font-black font-mono text-[#F8F9FF] mt-0.5">{brief.plotAreaM2} م²</div>
        </div>
        <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
          <div className="text-[10px] text-[#94A3B8]">نسبة التغطية القصوى</div>
          <div className="text-sm font-black font-mono text-[#F59E0B] mt-0.5">{brief.maxCoveragePct}%</div>
        </div>
        <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
          <div className="text-[10px] text-[#94A3B8]">أقصى بصمة أرضي</div>
          <div className="text-sm font-black font-mono text-emerald-300 mt-0.5">
            {brief.maxGroundFootprintM2} م²
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
          <div className="text-[10px] text-[#94A3B8]">الأدوار المستهدفة</div>
          <div className="text-sm font-black font-mono text-[#F8F9FF] mt-0.5">
            {brief.targetFloors} / {brief.maxFloors}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
          <div className="text-[10px] text-[#94A3B8]">أقصى ارتفاع / FAR</div>
          <div className="text-sm font-black font-mono text-[#60A5FA] mt-0.5">
            {brief.maxHeightM}م · {brief.maxFAR}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
          <div className="text-[10px] text-[#94A3B8]">المواقف المطلوبة</div>
          <div className="text-sm font-black font-mono text-[#F8F9FF] mt-0.5">
            {brief.parkingRequired} مواقف
          </div>
        </div>
      </div>

      {/* Dimensions & Setbacks + Editable Budget Tier */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#1E293B] space-y-2.5">
          <div className="font-bold text-[#F59E0B] flex items-center gap-1.5">
            <Ruler className="w-4 h-4" />
            <span>أبعاد الأرض والارتدادات النظامية (متر)</span>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center font-mono">
            {[
              { label: 'شمالاً', len: brief.dimensions.northM, sb: brief.setbacksM.north },
              { label: 'جنوباً', len: brief.dimensions.southM, sb: brief.setbacksM.south },
              { label: 'شرقاً', len: brief.dimensions.eastM, sb: brief.setbacksM.east },
              { label: 'غرباً', len: brief.dimensions.westM, sb: brief.setbacksM.west },
            ].map((b) => (
              <div key={b.label} className="p-2 rounded-lg bg-[#131A2A] border border-[#1E293B]">
                <div className="text-[10px] text-[#94A3B8] font-sans">{b.label}</div>
                <div className="text-xs font-bold text-[#F8F9FF]">{b.len}م</div>
                <div className="text-[10px] text-amber-300">ارتداد {b.sb}م</div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#1E293B] space-y-2.5">
          <div className="font-bold text-[#F8F9FF]">تعديل سريع قبل الاعتماد (الميزانية / الأدوار)</div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[10px] text-[#94A3B8]">فئة الميزانية المستهدفة</span>
              <select
                value={brief.budgetTier}
                onChange={(e) => {
                  const t = e.target.value as BudgetTierId;
                  onUpdateBrief({
                    ...brief,
                    budgetTier: t,
                    budgetTierArabic: getBudgetTierArabic(t),
                  });
                }}
                className="w-full bg-[#131A2A] border border-[#1E293B] rounded-lg px-2.5 py-1.5 text-xs text-[#F8F9FF] font-bold"
              >
                <option value="economical">اقتصادي</option>
                <option value="medium">متوسط</option>
                <option value="luxury">فاخر</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[#94A3B8]">عدد الأدوار</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, Math.ceil(brief.maxFloors))}
                value={brief.targetFloors}
                onChange={(e) =>
                  onUpdateBrief({
                    ...brief,
                    targetFloors: Math.max(
                      1,
                      Math.min(Math.ceil(brief.maxFloors), Number(e.target.value) || 2)
                    ),
                  })
                }
                className="w-full bg-[#131A2A] border border-[#1E293B] rounded-lg px-2.5 py-1.5 text-xs text-[#F8F9FF] font-bold font-mono"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Target Rooms Program */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-[#F8F9FF]">برنامج الفراغات والغرف المستهدفة ({brief.targetRooms.length} فراغ)</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          {brief.targetRooms.map((r, i) => (
            <div
              key={`${r.name}_${i}`}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0A0F1C] border border-[#1E293B]"
            >
              <div className="min-w-0">
                <div className="font-bold text-[#F8F9FF] truncate">{r.name}</div>
                <div className="text-[10px] text-[#94A3B8]">{floorLabel(r.floor)}</div>
              </div>
              <span className="font-mono font-bold text-[#F59E0B] text-[11px] shrink-0">
                ~{r.approxAreaM2} م²
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Constraints Notes */}
      {brief.constraintsNotes.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-950/25 border border-[#F59E0B]/30 text-xs space-y-1">
          <div className="font-bold text-[#F59E0B] flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>ملاحظات القيود والتنبيهات من الموجز:</span>
          </div>
          <ul className="list-disc list-inside text-[#FDE68A]/90 space-y-0.5 text-[11px]">
            {brief.constraintsNotes.map((n, idx) => (
              <li key={idx}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      <ConceptDisclaimerBanner compact />

      <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
        <button
          type="button"
          disabled={isGeneratingPlans}
          onClick={onConfirmAndGeneratePlans}
          className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 font-black text-xs sm:text-sm shadow-md shadow-[#F59E0B]/25 disabled:opacity-50 transition cursor-pointer"
        >
          {isGeneratingPlans ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Columns2 className="w-4 h-4" />
          )}
          <span>تأكيد الموجز وتوليد المخططين (أ + ب) بالتوازي</span>
        </button>
      </div>
    </div>
  );
};
