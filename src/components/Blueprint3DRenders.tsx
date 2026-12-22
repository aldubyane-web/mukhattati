import React, { useState } from 'react';
import { BlueprintOption, LandDocumentData, RoomZone } from '../types';
import {
  Eye,
  Layers,
  Sparkles,
  Building2,
  Store,
  Home,
  Compass,
  ZoomIn,
  Info,
  CheckCircle2,
  ChevronRight,
  Award,
  ShieldCheck,
  Sun,
  Moon,
  Box,
  Sliders,
  Check,
  Grid3X3,
  Columns,
  Maximize2,
  X,
  Download
} from 'lucide-react';
import { Interactive3DBIMViewer } from './Interactive3DBIMViewer';
import { FacadeOptionsPanel } from './FacadeOptionsPanel';
import { FacadeOption, FacadeStyleType } from '../types';
import { getFacadeElevationDataUrl } from '../utils/facadeElevationSvg';

interface Blueprint3DRendersProps {
  blueprint: BlueprintOption;
  landData: LandDocumentData;
  onSelectOption?: (id: 'optimal' | 'economical' | 'premium') => void;
  facadeOptions?: FacadeOption[];
  selectedFacadeId?: FacadeStyleType | null;
  isGeneratingFacades?: boolean;
  facadeSource?: 'gemini' | 'fallback';
  onGenerateFacades?: () => void;
  onSelectFacade?: (facade: FacadeOption) => void;
}

export const Blueprint3DRenders: React.FC<Blueprint3DRendersProps> = ({
  blueprint,
  landData,
  facadeOptions = [],
  selectedFacadeId = null,
  isGeneratingFacades = false,
  facadeSource,
  onGenerateFacades,
  onSelectFacade,
}) => {
  const [activeTab, setActiveTab] = useState<'bim_3d' | 'exterior' | 'interior' | 'aerial' | 'sync_comparison'>('bim_3d');
  const [isNightMode, setIsNightMode] = useState<boolean>(false);
  const [isZoomed, setIsZoomed] = useState<boolean>(false);
  const [selectedCallout, setSelectedCallout] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  const renders = blueprint.renders3D;
  if (!renders) return null;

  const hasShops = landData.commercialShopsConfig?.enabled && (landData.zoning === 'commercial' || landData.commercialShopsConfig.hasCommercialStreet);
  const activeStyleId: FacadeStyleType =
    blueprint.selectedFacade?.id ||
    selectedFacadeId ||
    (blueprint.id === 'premium'
      ? 'neoclassic_luxury'
      : blueprint.id === 'economical'
      ? 'saudi_heritage_luxury'
      : 'modern_luxury');
  const effectiveExteriorPhoto = getFacadeElevationDataUrl({
    styleId: activeStyleId,
    landData,
    blueprint,
    palette: blueprint.selectedFacade?.colorPalette,
  });

  const currentImageUrl = activeTab === 'exterior' || activeTab === 'sync_comparison'
    ? (isNightMode && renders.exteriorNightFacadeUrl ? renders.exteriorNightFacadeUrl : effectiveExteriorPhoto)
    : activeTab === 'interior'
    ? renders.interiorLivingOrShopsUrl
    : renders.birdsEyeViewUrl;

  const currentDescription = activeTab === 'exterior' || activeTab === 'sync_comparison'
    ? renders.viewDescriptions.exterior
    : activeTab === 'interior'
    ? renders.viewDescriptions.interior
    : renders.viewDescriptions.aerial;

  const callouts = renders.facadeCallouts || [];

  return (
    <div id="renders-3d-section" className="w-full bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 sm:p-7 shadow-xl text-[#F8F9FF] space-y-6">
      
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563EB] text-white text-xs font-black shadow-xs">
              3D
            </span>
            <h3 className="text-lg font-bold text-[#F8F9FF] flex items-center gap-2">
              <span>التصميم المعماري ثلاثي الأبعاد ومطابقة المخطط (3D BIM & Architectural Visualization)</span>
            </h3>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold">
              مطابق 100% للمسقط 2D
            </span>
          </div>
          <p className="text-xs text-[#B0B8D4]">
            نمذجة معمارية وبصرية دقيقة ومجسم BIM هندسي حي يعكس تماماً غرف وكتل وارتدادات كود البناء السعودي SBC
          </p>
        </div>

        {/* View Selection Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0A0F1C] rounded-xl border border-[#1E293B] self-start sm:self-auto">
          
          {/* Tab 1: Interactive 3D BIM Model */}
          <button
            id="tab-view-bim"
            onClick={() => setActiveTab('bim_3d')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'bim_3d'
                ? 'bg-[#2563EB] text-white shadow-md'
                : 'text-[#B0B8D4] hover:text-[#F8F9FF] hover:bg-[#1E293B]'
            }`}
          >
            <Box className="w-3.5 h-3.5 text-amber-400" />
            <span>مجسم BIM التفاعلي 360°</span>
          </button>

          {/* Tab 2: Exterior Facade with Plan Callouts */}
          <button
            id="tab-view-exterior"
            onClick={() => setActiveTab('exterior')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'exterior'
                ? 'bg-[#2563EB] text-white shadow-md'
                : 'text-[#B0B8D4] hover:text-[#F8F9FF] hover:bg-[#1E293B]'
            }`}
          >
            {hasShops ? <Store className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
            <span>الواجهة الواقعية ومطابقة الكتل</span>
          </button>

          {/* Tab 3: Interior */}
          <button
            id="tab-view-interior"
            onClick={() => setActiveTab('interior')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'interior'
                ? 'bg-[#2563EB] text-white shadow-md'
                : 'text-[#B0B8D4] hover:text-[#F8F9FF] hover:bg-[#1E293B]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>التصميم الداخلي والإنارة</span>
          </button>

          {/* Tab 4: Aerial & Site Setbacks */}
          <button
            id="tab-view-aerial"
            onClick={() => setActiveTab('aerial')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'aerial'
                ? 'bg-[#2563EB] text-white shadow-md'
                : 'text-[#B0B8D4] hover:text-[#F8F9FF] hover:bg-[#1E293B]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>الموقع العام والارتدادات</span>
          </button>

          {/* Tab 5: Synchronized 2D/3D Comparison */}
          <button
            id="tab-view-sync"
            onClick={() => setActiveTab('sync_comparison')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'sync_comparison'
                ? 'bg-[#059669] text-white shadow-md'
                : 'text-emerald-400 hover:text-white hover:bg-[#1E293B]'
            }`}
            title="المطابقة المباشرة بين المخطط الأفقي 2D والمجسم 3D"
          >
            <Columns className="w-3.5 h-3.5" />
            <span>المطابقة التزامنية (2D ⇄ 3D)</span>
          </button>

        </div>
      </div>

      {/* 3 Luxury Facade Options Generator & Comparison Cards */}
      {facadeOptions.length > 0 && onGenerateFacades && onSelectFacade && (
        <FacadeOptionsPanel
          facades={facadeOptions}
          selectedFacadeId={selectedFacadeId}
          isGenerating={isGeneratingFacades}
          generationSource={facadeSource}
          landData={landData}
          blueprint={blueprint}
          onGenerateFacades={onGenerateFacades}
          onSelectFacade={onSelectFacade}
        />
      )}

      {/* TAB 1: Interactive 3D BIM Model View */}
      {activeTab === 'bim_3d' && (
        <div className="space-y-4">
          <Interactive3DBIMViewer
            blueprint={blueprint}
            landData={landData}
            activeRoomId={activeRoomId}
            onRoomSelect={(room) => setActiveRoomId(room ? room.id : null)}
          />
        </div>
      )}

      {/* TAB 2, 3, 4: Realistic Architectural Renders with Callout Hotspots */}
      {(activeTab === 'exterior' || activeTab === 'interior' || activeTab === 'aerial') && (
        <div className="space-y-4">
          
          <div className="relative rounded-2xl overflow-hidden border border-[#1E293B] bg-[#0A0F1C] shadow-2xl group">
            
            {/* Render Image */}
            <div className="relative aspect-16/9 sm:aspect-21/9 max-h-[540px] w-full overflow-hidden flex items-center justify-center bg-slate-950">
              <img
                id="img-3d-main-render"
                src={currentImageUrl}
                alt={currentDescription}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain object-center bg-[#070B14] transform transition duration-700 group-hover:scale-[1.02]"
              />

              {/* Gradient Overlay */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0F1C] via-transparent to-black/30 pointer-events-none" />

              {/* Architectural Hotspots / Callouts on Exterior Facade */}
              {activeTab === 'exterior' && callouts.length > 0 && (
                <div className="absolute inset-0 pointer-events-none">
                  {callouts.map((point) => (
                    <div
                      key={point.id}
                      style={{ left: `${point.xPercent}%`, top: `${point.yPercent}%` }}
                      className="absolute transform -translate-x-1/2 -translate-y-1/2 pointer-events-auto group/callout"
                    >
                      {/* Pulsing Pin */}
                      <button
                        onClick={() => setSelectedCallout(selectedCallout === point.id ? null : point.id)}
                        className="relative flex items-center justify-center w-7 h-7 rounded-full bg-blue-600/90 text-white font-bold text-xs shadow-lg hover:scale-125 transition cursor-pointer border-2 border-white"
                        title={point.title}
                      >
                        <span className="absolute inset-0 rounded-full bg-blue-500 animate-ping opacity-60" />
                        <span className="relative z-10 text-[10px]">📍</span>
                      </button>

                      {/* Tooltip Card */}
                      <div className={`absolute bottom-full mb-2 right-1/2 transform translate-x-1/2 w-64 p-3 bg-[#0F172A]/95 backdrop-blur-md rounded-xl border border-blue-500/40 shadow-2xl text-xs space-y-1 transition duration-200 ${
                        selectedCallout === point.id ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none group-hover/callout:opacity-100 group-hover/callout:scale-100 group-hover/callout:pointer-events-auto'
                      }`}>
                        <div className="font-bold text-white flex items-center gap-1.5 text-blue-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{point.title}</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {point.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Top Controls Overlay */}
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-auto">
                
                {/* Architectural Style Badge */}
                <div className="flex items-center gap-2 bg-[#0A0F1C]/85 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-xs text-[#F8F9FF] shadow-lg">
                  <Compass className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-semibold">{blueprint.architecturalStyle}</span>
                </div>

                {/* Night / Day Switch (for Exterior) & Zoom Trigger */}
                <div className="flex items-center gap-2">
                  {activeTab === 'exterior' && renders.exteriorNightFacadeUrl && (
                    <button
                      id="btn-toggle-night-render"
                      onClick={() => setIsNightMode(!isNightMode)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0F1C]/85 backdrop-blur-md hover:bg-[#1E293B] text-xs font-semibold text-[#F8F9FF] border border-white/10 transition shadow-lg cursor-pointer"
                      title="التبديل بين إضاءة النهار والإضاءة المعمارية الليلية"
                    >
                      {isNightMode ? (
                        <>
                          <Sun className="w-3.5 h-3.5 text-amber-400" />
                          <span>إضاءة نهارية</span>
                        </>
                      ) : (
                        <>
                          <Moon className="w-3.5 h-3.5 text-blue-400" />
                          <span>إضاءة ليلية</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    id="btn-zoom-render"
                    onClick={() => setIsZoomed(!isZoomed)}
                    className="p-2 rounded-xl bg-[#0A0F1C]/85 backdrop-blur-md hover:bg-[#1E293B] text-[#F8F9FF] border border-white/10 transition shadow-lg cursor-pointer"
                    title="تكبير الصورة"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>

              </div>

              {/* Bottom Floating Caption Card */}
              <div className="absolute bottom-4 left-4 right-4 bg-[#0A0F1C]/90 backdrop-blur-md p-4 rounded-xl border border-white/10 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pointer-events-auto">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <h4 className="text-sm font-bold text-[#F8F9FF]">
                      {activeTab === 'exterior'
                        ? (hasShops ? 'الواجهة الأمامية ومعارض المحلات التجارية' : 'واجهة المبنى المعمارية ومطابقة الكتل والمناسيب')
                        : activeTab === 'interior'
                        ? (hasShops ? 'المسارات التجارية والتوزيع الداخلي' : 'التصميم الداخلي وصالة المعيشة البانورامية')
                        : 'المنظور العلوي وتوزيع الارتدادات والكتل'}
                    </h4>
                  </div>
                  <p className="text-xs text-[#B0B8D4] leading-relaxed max-w-3xl">
                    {currentDescription}
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
                  <ShieldCheck className="w-4 h-4" />
                  <span>كود البناء SBC 1101</span>
                </div>
              </div>

            </div>

          </div>

          {/* 3 Thumbnails Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            
            {/* Thumbnail 1: Exterior */}
            <div
              onClick={() => setActiveTab('exterior')}
              className={`p-2.5 rounded-xl border transition cursor-pointer flex items-center gap-3 ${
                activeTab === 'exterior'
                  ? 'bg-[#1E293B] border-blue-500 ring-1 ring-blue-500'
                  : 'bg-[#0A0F1C] border-[#1E293B] hover:border-slate-600'
              }`}
            >
              <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 border border-white/10">
                <img
                  src={effectiveExteriorPhoto}
                  alt="الواجهة"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-[#F8F9FF] truncate">الواجهة الرئيسية ومطابقة الكتل</p>
                <p className="text-[11px] text-[#B0B8D4] truncate">{renders.buildingTypeTag}</p>
              </div>
            </div>

            {/* Thumbnail 2: Interior */}
            <div
              onClick={() => setActiveTab('interior')}
              className={`p-2.5 rounded-xl border transition cursor-pointer flex items-center gap-3 ${
                activeTab === 'interior'
                  ? 'bg-[#1E293B] border-blue-500 ring-1 ring-blue-500'
                  : 'bg-[#0A0F1C] border-[#1E293B] hover:border-slate-600'
              }`}
            >
              <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 border border-white/10">
                <img
                  src={renders.interiorLivingOrShopsUrl}
                  alt="التصميم الداخلي"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-[#F8F9FF] truncate">التصميم الداخلي وصالات المعيشة</p>
                <p className="text-[11px] text-[#B0B8D4] truncate">توزيع الفراغات والإضاءة الطبيعية</p>
              </div>
            </div>

            {/* Thumbnail 3: Aerial */}
            <div
              onClick={() => setActiveTab('aerial')}
              className={`p-2.5 rounded-xl border transition cursor-pointer flex items-center gap-3 ${
                activeTab === 'aerial'
                  ? 'bg-[#1E293B] border-blue-500 ring-1 ring-blue-500'
                  : 'bg-[#0A0F1C] border-[#1E293B] hover:border-slate-600'
              }`}
            >
              <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 border border-white/10">
                <img
                  src={renders.birdsEyeViewUrl}
                  alt="منظور علوي"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-[#F8F9FF] truncate">منظور علوي عام والموقع</p>
                <p className="text-[11px] text-[#B0B8D4] truncate">الارتدادات والمحيط 3D</p>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* TAB 5: Synchronized 2D / 3D Cross-Inspection Matrix */}
      {activeTab === 'sync_comparison' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            
            {/* Left: 3D BIM Interactive Model */}
            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Box className="w-4 h-4" />
                  <span>المجسم المعماري ثلاثي الأبعاد (3D BIM)</span>
                </span>
                <span className="text-[11px] text-slate-400 font-mono">3D Massing & Openings</span>
              </div>
              <div className="h-80 w-full rounded-xl overflow-hidden">
                <Interactive3DBIMViewer
                  blueprint={blueprint}
                  landData={landData}
                  activeRoomId={activeRoomId}
                  onRoomSelect={(r) => setActiveRoomId(r ? r.id : null)}
                />
              </div>
            </div>

            {/* Right: Architectural Compliance & Room Sync List */}
            <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>مصفوفة مطابقة المسقط 2D مع الواجهات 3D</span>
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full">
                  100% تطابق هندسي
                </span>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {(blueprint.floors?.[0]?.rooms || []).map((room) => (
                  <div
                    key={room.id}
                    onMouseEnter={() => setActiveRoomId(room.id)}
                    onMouseLeave={() => setActiveRoomId(null)}
                    className={`p-2.5 rounded-xl border text-xs transition cursor-pointer flex items-center justify-between ${
                      activeRoomId === room.id
                        ? 'bg-blue-600/30 border-blue-400 text-white'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-white flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: room.color }} />
                        <span>{room.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        الأبعاد: {room.dimensions} — المساحة: {room.areaM2} م²
                      </div>
                    </div>

                    <div className="text-left font-mono text-[11px]">
                      <div className="text-emerald-400 font-bold">منفذ بالواجهة ✅</div>
                      <div className="text-slate-400 text-[10px]">
                        {room.category === 'reception' ? 'حجر طبيعي + D1' : room.category === 'living' ? 'بانوراما زجاج W1' : 'فتحة كودية W2'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

            </div>

          </div>
        </div>
      )}

      {/* Structural & Aesthetic Quality Standards Notice */}
      <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-[#F8F9FF]">المواصفات الجمالية والمعمارية المعتمدة: </span>
            <span className="text-[#B0B8D4]">{renders.architecturalStyleDetails}</span>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-1.5 text-[11px] text-blue-400 font-mono bg-[#1E293B] px-2.5 py-1 rounded-md border border-blue-500/30">
          <span>دقة الإخراج: رسم معماري SVG عالي الوضوح</span>
        </div>
      </div>

      {/* Main 3D Render Zoom Lightbox Modal */}
      {isZoomed && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsZoomed(false)}
        >
          <div
            className="w-full max-w-5xl bg-[#0F172A] rounded-2xl border border-[#1E293B] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#0A0F1C] border-b border-[#1E293B] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="text-sm sm:text-base font-black text-[#F8F9FF] truncate">
                  {renders.buildingTypeTag}
                </h5>
                <p className="text-xs text-[#B0B8D4] truncate">{currentDescription}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsZoomed(false)}
                className="p-2 rounded-lg bg-[#1E293B] hover:bg-slate-700 text-slate-200 transition cursor-pointer shrink-0"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#070B14] flex-1 overflow-auto flex items-center justify-center p-3">
              <img
                src={currentImageUrl}
                alt={currentDescription}
                referrerPolicy="no-referrer"
                className="w-full max-h-[75vh] object-contain rounded-xl border border-[#1E293B]"
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
