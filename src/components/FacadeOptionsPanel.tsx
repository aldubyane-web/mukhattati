import React, { useState, useEffect } from 'react';
import { BlueprintOption, FacadeOption, FacadeStyleType, LandDocumentData } from '../types';
import { deriveElevationMetrics, downloadFacadeAsPNG, getFacadeElevationDataUrl } from '../utils/facadeElevationSvg';
import {
  Sparkles,
  CheckCircle2,
  Palette,
  Layers,
  Loader2,
  ShieldCheck,
  Landmark,
  Building2,
  Compass,
  ZoomIn,
  Download,
  X,
} from 'lucide-react';

interface FacadeOptionsPanelProps {
  facades: FacadeOption[];
  selectedFacadeId: FacadeStyleType | null;
  isGenerating: boolean;
  generationSource?: 'gemini' | 'fallback';
  landData: LandDocumentData;
  blueprint: BlueprintOption;
  onGenerateFacades: () => void;
  onSelectFacade: (facade: FacadeOption) => void;
}

export const FacadeOptionsPanel: React.FC<FacadeOptionsPanelProps> = ({
  facades,
  selectedFacadeId,
  isGenerating,
  generationSource,
  landData,
  blueprint,
  onGenerateFacades,
  onSelectFacade,
}) => {
  const [zoomedFacade, setZoomedFacade] = useState<{ facade: FacadeOption; url: string } | null>(null);
  const [downloadingId, setDownloadingId] = useState<FacadeStyleType | null>(null);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!zoomedFacade) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedFacade(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomedFacade]);

  const getStyleIcon = (id: FacadeStyleType) => {
    if (id === 'modern_luxury') return <Building2 className="w-4 h-4 text-sky-400" />;
    if (id === 'neoclassic_luxury') return <Landmark className="w-4 h-4 text-amber-300" />;
    return <Compass className="w-4 h-4 text-emerald-400" />;
  };

  const getTierLabel = (facade: FacadeOption): string => {
    if (facade.finishingTierLabel) return facade.finishingTierLabel;
    if (facade.id === 'neoclassic_luxury') return 'ملكي';
    if (facade.id === 'saudi_heritage_luxury') return 'متوسط';
    return 'فاخر';
  };

  const metrics = deriveElevationMetrics(landData, blueprint);

  const resolveFacadeImageUrl = (facade: FacadeOption): string => {
    return getFacadeElevationDataUrl({
      styleId: facade.id,
      landData,
      blueprint,
      palette: facade.colorPalette,
    });
  };

  const handleDownloadHd = async (facade: FacadeOption, imageUrl: string) => {
    setDownloadingId(facade.id);
    setDownloadFeedback(null);
    try {
      await downloadFacadeAsPNG(imageUrl, `Mokhattatati_Elevation_${facade.id}.png`);
      setDownloadFeedback(`تم تحميل لوحة الواجهة المعمارية (${facade.name}) بصيغة PNG عالية الدقة بنجاح.`);
      setTimeout(() => setDownloadFeedback(null), 4000);
    } catch (err: any) {
      setDownloadFeedback(err?.message || 'تعذر تصدير لوحة الواجهة المعمارية.');
      setTimeout(() => setDownloadFeedback(null), 5000);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="bg-[#0A0F1C] rounded-2xl border border-[#1E293B] p-4 sm:p-5 space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E293B]">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles className="w-4 h-4 text-[#F59E0B]" />
            <h4 className="text-sm sm:text-base font-bold text-[#F8F9FF]">
              تصاميم الواجهات المعمارية الديناميكية ({metrics.activityLabel})
            </h4>
            <span className="text-[11px] font-semibold text-[#B0B8D4]">
              · عرض {metrics.frontageM}م · ارتفاع {metrics.totalHeightM}م · {generationSource === 'gemini' ? 'مواصفات مخصصة' : 'محرك رسم معماري 100%'}
            </span>
          </div>
          <p className="text-xs text-[#B0B8D4]">
            تُبنى الواجهات الثلاث برمجياً بالأبعاد الهندسية وعدد الأدوار والنشاط المستخرج من الرخصة والقرار المساحي مع خطوط الأبعاد الكودية
          </p>
        </div>

        <button
          id="btn-generate-luxury-facades"
          type="button"
          onClick={onGenerateFacades}
          disabled={isGenerating}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md shadow-[#F59E0B]/20 transition cursor-pointer shrink-0 self-start sm:self-auto"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري إعادة رسم الواجهات...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>إعادة توليد الواجهات حسب الرخصة الحالية</span>
            </>
          )}
        </button>
      </div>

      {downloadFeedback && (
        <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{downloadFeedback}</span>
          <button
            type="button"
            onClick={() => setDownloadFeedback(null)}
            className="text-emerald-200 hover:text-white px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 3 Photorealistic Architectural Facade Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {facades.map((facade) => {
          const isSelected = selectedFacadeId === facade.id;
          const renderUrl = resolveFacadeImageUrl(facade);
          const isDownloadingThis = downloadingId === facade.id;
          const finishingTier = getTierLabel(facade);

          return (
            <div
              key={facade.id}
              className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                isSelected
                  ? 'bg-[#131A2A] border-[#F59E0B] ring-1 ring-[#F59E0B]/70 shadow-lg shadow-[#F59E0B]/10'
                  : 'bg-[#131A2A]/60 border-[#1E293B] hover:border-slate-600'
              }`}
            >
              {/* Top 16:9 Dynamic CAD Elevation Frame */}
              <div className="relative aspect-video w-full bg-[#070B14] border-b border-[#1E293B] overflow-hidden group">
                <img
                  src={renderUrl}
                  alt={facade.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain object-center transition duration-500 group-hover:scale-[1.02]"
                  onError={(e) => {
                    const fallbackUrl = getFacadeElevationDataUrl({
                      styleId: facade.id,
                      landData,
                      blueprint,
                      palette: facade.colorPalette,
                    });
                    if (e.currentTarget.src !== fallbackUrl) {
                      e.currentTarget.src = fallbackUrl;
                    }
                  }}
                />

                <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0A0F1C]/80 to-transparent pointer-events-none" />

                <div className="absolute bottom-2 right-3 left-12 text-[10.5px] font-bold text-[#F8F9FF] drop-shadow-sm truncate pointer-events-none">
                  {finishingTier} · واجهة {metrics.frontageM}م × ارتفاع {metrics.totalHeightM}م
                </div>

                <button
                  type="button"
                  onClick={() => setZoomedFacade({ facade, url: renderUrl })}
                  className="absolute top-2.5 left-2.5 p-2 rounded-lg bg-[#0A0F1C]/80 hover:bg-[#1E293B] text-white border border-white/20 shadow-md transition cursor-pointer"
                  title="تكبير الصورة"
                  aria-label="تكبير الصورة"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>

              {/* Card Details Panel */}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                <div className="space-y-3">
                  {/* Title & Subtitle */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      {getStyleIcon(facade.id)}
                      <h5 className="text-sm font-black text-[#F8F9FF] leading-snug">
                        {facade.name}
                      </h5>
                    </div>
                    <p className="text-[11px] font-semibold text-[#F59E0B]">
                      {facade.styleTag}
                    </p>
                  </div>

                  {/* Color Palette & Materials Strip */}
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Palette className="w-3.5 h-3.5 text-[#B0B8D4] shrink-0" />
                      <span className="text-[10px] text-[#B0B8D4] font-semibold truncate">
                        {(facade.colorPalette?.paletteNames || ['حجر الرياض', 'خشب معالج', 'زجاج عازل']).slice(0, 3).join(' · ')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/25"
                        style={{ backgroundColor: facade.colorPalette?.primaryHex || '#E5DDD0' }}
                        title="اللون الأساسي"
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/25"
                        style={{ backgroundColor: facade.colorPalette?.secondaryHex || '#27303F' }}
                        title="اللون الثانوي"
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/25"
                        style={{ backgroundColor: facade.colorPalette?.accentHex || '#B67B46' }}
                        title="لون التطعيمات"
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/25"
                        style={{ backgroundColor: facade.colorPalette?.glassHex || '#334155' }}
                        title="لون الزجاج"
                      />
                    </div>
                  </div>

                  {/* Architectural Description */}
                  <p className="text-xs text-[#B0B8D4] leading-relaxed">
                    {facade.description}
                  </p>

                  {/* Materials List */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[#F8F9FF] flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-sky-400" />
                      <span>لوحة الخامات المقترحة:</span>
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-300">
                      {(Array.isArray(facade.materials) ? facade.materials : []).slice(0, 4).map((mat, mIdx) => (
                        <li key={mIdx} className="flex items-start gap-1.5">
                          <span className="text-[#F59E0B] mt-0.5">•</span>
                          <span>{mat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* SBC Compliance Block */}
                  <div className="p-2.5 rounded-xl bg-emerald-950/35 border border-emerald-500/25 flex items-start gap-2 text-[11px] text-emerald-200">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-emerald-300">التزام كود البناء السعودي SBC: </span>
                      <span className="text-slate-300">{facade.technicalNotes}</span>
                    </div>
                  </div>
                </div>

                {/* Finishing Tier, Approximate Cost & Control Buttons */}
                <div className="pt-3 border-t border-[#1E293B] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-[#B0B8D4] block">
                        مستوى وتكلفة التشطيب ({finishingTier}):
                      </span>
                      <strong className="text-emerald-400 font-bold">{facade.relativeCostLabel}</strong>
                    </div>
                    <div className="text-left font-mono">
                      <span className="text-[10px] text-[#B0B8D4] block">التكلفة التقريبية:</span>
                      <strong className="text-[#F8F9FF] font-black">
                        {Number(facade.estimatedFacadeCostSAR || 0).toLocaleString('ar-SA')} ر.س
                      </strong>
                    </div>
                  </div>

                  {/* Zoom & HD Render Download Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      id={`btn-zoom-facade-${facade.id}`}
                      onClick={() => setZoomedFacade({ facade, url: renderUrl })}
                      className="py-1.5 px-2.5 rounded-lg bg-[#0A0F1C] hover:bg-[#1E293B] text-[#F8F9FF] border border-[#1E293B] text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5 text-sky-400" />
                      <span>تكبير الصورة</span>
                    </button>

                    <button
                      type="button"
                      id={`btn-download-facade-${facade.id}`}
                      onClick={() => handleDownloadHd(facade, renderUrl)}
                      disabled={isDownloadingThis}
                      className="py-1.5 px-2.5 rounded-lg bg-[#0A0F1C] hover:bg-[#1E293B] disabled:opacity-60 text-[#F8F9FF] border border-[#1E293B] text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {isDownloadingThis ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                      ) : (
                        <Download className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>تحميل الصورة PNG</span>
                    </button>
                  </div>

                  {/* Primary Adopt Facade Action */}
                  <button
                    type="button"
                    id={`btn-adopt-facade-${facade.id}`}
                    onClick={() => onSelectFacade(facade)}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                        : 'bg-[#1E293B] hover:bg-[#F59E0B] text-[#F8F9FF] hover:text-slate-950 border border-slate-700'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تم اعتماد الواجهة ✓</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>اعتماد الواجهة</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full-Screen Zoom Lightbox Modal */}
      {zoomedFacade && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomedFacade(null)}
        >
          <div
            className="w-full max-w-5xl bg-[#0F172A] rounded-2xl border border-[#1E293B] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-[#0A0F1C] border-b border-[#1E293B] flex items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h5 className="text-sm sm:text-base font-black text-[#F8F9FF] truncate">
                  {zoomedFacade.facade.name}
                </h5>
                <p className="text-xs text-[#F59E0B] truncate">
                  {zoomedFacade.facade.styleTag} · {zoomedFacade.facade.technicalNotes}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedFacade(null)}
                className="p-2 rounded-lg bg-[#1E293B] hover:bg-slate-700 text-slate-200 transition cursor-pointer shrink-0"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Enlarged Photorealistic 3D Render */}
            <div className="bg-[#070B14] flex-1 overflow-auto flex items-center justify-center p-3">
              <img
                src={zoomedFacade.url}
                alt={zoomedFacade.facade.name}
                referrerPolicy="no-referrer"
                className="w-full max-h-[66vh] object-contain rounded-xl border border-[#1E293B]"
              />
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 bg-[#0A0F1C] border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-[#B0B8D4] max-w-xl">
                <strong className="text-[#F8F9FF]">الخامات: </strong>
                {(zoomedFacade.facade.materials || []).join(' · ')}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadHd(zoomedFacade.facade, zoomedFacade.url)}
                  disabled={downloadingId === zoomedFacade.facade.id}
                  className="px-3.5 py-2 rounded-xl bg-[#1E293B] hover:bg-slate-700 text-[#F8F9FF] font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="w-4 h-4 text-amber-400" />
                  <span>تحميل الصورة PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectFacade(zoomedFacade.facade);
                    setZoomedFacade(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>اعتماد الواجهة</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
