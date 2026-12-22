import React, { useState } from 'react';
import { Box, Check, CheckCircle2, Copy, FileText, Image as ImageIcon, Loader2, Palette, RefreshCw, Ruler } from 'lucide-react';
import { FacadeStyleType } from '../../types';
import { AgentFacadeProposal, AgentPlanVariant } from '../../types/agents';
import { AgentSourceBadge, ConceptDisclaimerBanner } from './AgentBadge';

interface FacadeStudioPanelProps {
  selectedPlan: AgentPlanVariant;
  facades: Partial<Record<FacadeStyleType, AgentFacadeProposal>>;
  selectedFacadeId: FacadeStyleType | null;
  includeNeoClassic: boolean;
  loadingMap: Partial<Record<FacadeStyleType, boolean>>;
  errorsMap: Partial<Record<FacadeStyleType, string>>;
  onToggleNeoClassic: (val: boolean) => void;
  onGenerateAllFacades: () => void;
  onRegenerateFacade: (styleId: FacadeStyleType) => void;
  onSelectFacade: (styleId: FacadeStyleType) => void;
}

const STYLE_ORDER: { id: FacadeStyleType; shortTitle: string; isOptional?: boolean }[] = [
  { id: 'modern_luxury', shortTitle: 'Modern Luxury' },
  { id: 'saudi_heritage_luxury', shortTitle: 'Contemporary Salman' },
  { id: 'neoclassic_luxury', shortTitle: 'Neo-Classic (اختياري)', isOptional: true },
];

export const FacadeStudioPanel: React.FC<FacadeStudioPanelProps> = ({
  selectedPlan,
  facades,
  selectedFacadeId,
  includeNeoClassic,
  loadingMap,
  errorsMap,
  onToggleNeoClassic,
  onGenerateAllFacades,
  onRegenerateFacade,
  onSelectFacade,
}) => {
  const [viewMode, setViewMode] = useState<'elevation' | 'perspective'>('elevation');
  const [copiedStyle, setCopiedStyle] = useState<string | null>(null);
  const activeList = STYLE_ORDER.filter((s) => !s.isOptional || includeNeoClassic);
  const anyLoading = Object.values(loadingMap).some(Boolean);

  const handleCopyPrompt = (styleId: string, prompt: string) => {
    try {
      navigator.clipboard?.writeText(prompt);
      setCopiedStyle(styleId);
      setTimeout(() => setCopiedStyle((prev) => (prev === styleId ? null : prev)), 1800);
    } catch {
      // Clipboard may be unavailable inside restricted iframes
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-black">
              4
            </span>
            <h3 className="text-base sm:text-xl font-bold text-[#F8F9FF] flex items-center gap-2">
              <Palette className="w-5 h-5 text-[#F59E0B]" />
              <span>وكلاء الواجهات المعمارية (بالتوازي على المخطط المختار فقط)</span>
            </h3>
          </div>
          <p className="text-xs text-[#B0B8D4] mt-0.5">
            الواجهة مصممة حصراً للمخطط المختار: <strong className="text-[#F8F9FF]">{selectedPlan.title}</strong> ({selectedPlan.builtUpAreaTotal} م² · {selectedPlan.floors.length} أدوار).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Optional Neo-Classic toggle */}
          <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B] text-xs font-semibold text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={includeNeoClassic}
              onChange={(e) => onToggleNeoClassic(e.target.checked)}
              className="accent-[#F59E0B]"
            />
            <span>Neo-Classic (اختياري)</span>
          </label>

          {/* View Mode toggle */}
          <div className="flex items-center bg-[#0A0F1C] border border-[#1E293B] rounded-xl p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('perspective')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                viewMode === 'perspective'
                  ? 'bg-[#F59E0B] text-slate-950'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>منظور 3D تقريبي</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('elevation')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                viewMode === 'elevation'
                  ? 'bg-[#F59E0B] text-slate-950'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>الواجهة الرئيسية</span>
            </button>
          </div>

          <button
            type="button"
            disabled={anyLoading}
            onClick={onGenerateAllFacades}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${anyLoading ? 'animate-spin' : ''}`} />
            <span>توليد الواجهات بالتوازي</span>
          </button>
        </div>
      </div>

      <ConceptDisclaimerBanner compact />

      <div
        className={`grid grid-cols-1 ${
          activeList.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
        } gap-4`}
      >
        {activeList.map((meta) => {
          const proposal = facades[meta.id];
          const isLoading = Boolean(loadingMap[meta.id]);
          const err = errorsMap[meta.id];
          const isSelected = selectedFacadeId === meta.id;

          return (
            <div
              key={meta.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition ${
                isSelected
                  ? 'bg-[#172033] border-[#F59E0B] ring-2 ring-[#F59E0B]/20 shadow-lg'
                  : 'bg-[#131A2A] border-[#1E293B] hover:border-[#3B82F6]/60'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-black text-[#F59E0B]">{meta.shortTitle}</span>
                      {proposal && <AgentSourceBadge source={proposal.source} />}
                    </div>
                    <h4 className="text-sm font-bold text-[#F8F9FF] mt-0.5">
                      {proposal ? proposal.name : 'في انتظار التوليد'}
                    </h4>
                  </div>

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => onRegenerateFacade(meta.id)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0A0F1C] hover:bg-[#1E293B] border border-[#1E293B] text-[10px] font-bold text-[#CBD5E1] cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                    <span>توليد</span>
                  </button>
                </div>

                {err && (
                  <div className="p-2.5 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-[11px]">
                    {err}
                  </div>
                )}

                {isLoading && !proposal && (
                  <div className="h-44 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex flex-col items-center justify-center gap-2 text-xs text-[#B0B8D4]">
                    <Loader2 className="w-5 h-5 animate-spin text-[#F59E0B]" />
                    <span>جاري تشغيل وكيل {meta.shortTitle}...</span>
                  </div>
                )}

                {proposal && (
                  <>
                    {/* Media preview + Compact Facade Data Card */}
                    <div className="rounded-xl overflow-hidden border border-[#1E293B] bg-[#070B14] aspect-[16/10] flex items-center justify-center">
                      <img
                        src={
                          viewMode === 'perspective'
                            ? proposal.perspective3DSvgUrl
                            : proposal.elevationSvgUrl
                        }
                        alt={proposal.name}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    {proposal.facadeSpec && (
                      <div className="rounded-xl bg-[#0A0F1C] border border-[#38BDF8]/30 p-3 space-y-2 text-[10.5px]">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#1E293B]">
                          <span className="font-black text-[#38BDF8] flex items-center gap-1">
                            <Ruler className="w-3.5 h-3.5" />
                            <span>بطاقة بيانات الواجهة (من المخطط المختار)</span>
                          </span>
                          <span className="font-mono text-[#F59E0B] font-bold">
                            {proposal.facadeSpec.buildingWidthM}م × {proposal.facadeSpec.totalHeightM}م
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                          <div>
                            <span className="text-[#94A3B8]">العرض الصافي / الأرض: </span>
                            <strong className="font-mono text-[#F8F9FF]">
                              {proposal.facadeSpec.buildingWidthM}م / {proposal.facadeSpec.frontageM}م
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#94A3B8]">الأدوار والارتفاع: </span>
                            <strong className="font-mono text-[#F8F9FF]">
                              {proposal.facadeSpec.floorCount} أدوار · {proposal.facadeSpec.totalHeightM}م
                            </strong>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[#94A3B8]">تفصيل الارتفاعات: </span>
                            <span className="font-mono text-[#CBD5E1]">
                              {proposal.facadeSpec.floorHeights.map((f) => `${f.label} ${f.heightM}م`).join(' + ')} + دروة {proposal.facadeSpec.parapetHeightM}م
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[#94A3B8]">النمط: </span>
                            <strong className="text-[#F8F9FF]">{proposal.facadeSpec.styleName}</strong>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[#94A3B8]">المواد: </span>
                            <span className="text-[#CBD5E1]">
                              {proposal.materialPalette.map((m) => m.name).slice(0, 3).join(' · ')}
                            </span>
                          </div>
                        </div>

                        {/* Ground-floor openings extracted from selected plan */}
                        <div className="pt-1.5 border-t border-[#1E293B] space-y-1">
                          <div className="text-[10px] font-bold text-emerald-300">
                            فتحات الدور الأرضي ({proposal.facadeSpec.groundOpenings.length} فتحات على الواجهة الأمامية):
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {proposal.facadeSpec.groundOpenings.map((op) => (
                              <span
                                key={op.id}
                                className="px-1.5 py-0.5 rounded bg-[#131A2A] border border-[#1E293B] text-[9.5px] font-mono text-[#E2E8F0]"
                                title={op.roomName}
                              >
                                {op.label} ({op.widthM.toFixed(1)}×{op.heightM.toFixed(1)}م @ {op.offsetM.toFixed(1)}م)
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Exact numeric image generation prompt */}
                        <details className="pt-1 border-t border-[#1E293B]">
                          <summary className="cursor-pointer text-[10px] font-bold text-[#F59E0B] flex items-center gap-1 select-none">
                            <FileText className="w-3 h-3" />
                            <span>عرض موجّه توليد الصورة بالأرقام الدقيقة</span>
                          </summary>
                          <div className="mt-1.5 p-2 rounded-lg bg-[#070B14] border border-[#1E293B] space-y-1.5">
                            <p
                              dir="ltr"
                              className="text-[9.5px] font-mono text-[#CBD5E1] leading-relaxed break-words"
                            >
                              {proposal.facadeSpec.imagePrompt}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleCopyPrompt(meta.id, proposal.facadeSpec!.imagePrompt)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E293B] hover:bg-[#334155] text-[9.5px] font-bold text-[#F8F9FF] cursor-pointer"
                            >
                              {copiedStyle === meta.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span>تم النسخ</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>نسخ الموجّه</span>
                                </>
                              )}
                            </button>
                          </div>
                        </details>
                      </div>
                    )}

                    <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                      {proposal.designRationale}
                    </p>

                    {/* Material & Color Swatch Palette */}
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold text-[#94A3B8]">لوحة المواد والألوان:</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {proposal.materialPalette.map((m, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2 p-1.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]"
                          >
                            <span
                              className="w-5 h-5 rounded-md border border-white/20 shrink-0"
                              style={{ backgroundColor: m.hex }}
                              title={m.hex}
                            />
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold text-[#F8F9FF] truncate">{m.name}</div>
                              <div className="text-[9px] text-[#94A3B8] truncate">{m.role}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Cost & Technical */}
                    <div className="flex items-center justify-between text-[11px] bg-[#0A0F1C] border border-[#1E293B] rounded-xl px-3 py-2">
                      <span className="text-[#B0B8D4]">{proposal.relativeCostLabel}</span>
                      <strong className="font-mono text-[#F59E0B]">
                        ~{proposal.estimatedFacadeCostSAR.toLocaleString('ar-SA')} ر.س
                      </strong>
                    </div>
                  </>
                )}
              </div>

              {proposal && (
                <button
                  type="button"
                  onClick={() => onSelectFacade(meta.id)}
                  className={`w-full py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isSelected ? 'الواجهة المختارة' : 'اعتماد هذه الواجهة للكميات والتصدير'}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
