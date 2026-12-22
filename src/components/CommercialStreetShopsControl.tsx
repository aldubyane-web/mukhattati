import React from 'react';
import { LandDocumentData, CommercialShopsConfig } from '../types';
import { Store, ShieldCheck, Check, AlertCircle, Building2, Sliders, ArrowRight, Percent, Sparkles } from 'lucide-react';

interface CommercialStreetShopsControlProps {
  landData: LandDocumentData;
  onUpdateShopsConfig: (newConfig: CommercialShopsConfig) => void;
}

export const CommercialStreetShopsControl: React.FC<CommercialStreetShopsControlProps> = ({
  landData,
  onUpdateShopsConfig,
}) => {
  // Check if land is situated on a commercial street (or commercial zoning)
  const isCommercialStreet =
    landData.zoning === 'commercial' ||
    landData.boundaries.north.isCommercialStreet ||
    (landData.boundaries.north.boundaryType === 'street' && (landData.boundaries.north.streetWidth || 0) >= 30) ||
    landData.boundaries.south.isCommercialStreet ||
    (landData.boundaries.south.boundaryType === 'street' && (landData.boundaries.south.streetWidth || 0) >= 30);

  const currentConfig: CommercialShopsConfig = landData.commercialShopsConfig || {
    hasCommercialStreet: isCommercialStreet,
    enabled: isCommercialStreet,
    shopCount: 3,
    shopDepthMeters: 8,
    shopWidthMeters: 5,
    totalShopsAreaM2: 120,
    mezzanineAllowed: true,
    frontSetbackApplied: 6,
    parkingSpacesFront: 4,
    facadeStyle: 'modern_glass',
  };

  if (!isCommercialStreet && !landData.commercialShopsConfig?.hasCommercialStreet) {
    return null; // Not applicable for purely internal residential streets
  }

  const handleToggleShops = (enabled: boolean) => {
    const updated: CommercialShopsConfig = {
      ...currentConfig,
      enabled,
    };
    onUpdateShopsConfig(updated);
  };

  const handleShopCountChange = (count: number) => {
    const totalArea = count * currentConfig.shopWidthMeters * currentConfig.shopDepthMeters;
    const parkingRequired = Math.ceil(totalArea / 35);
    const updated: CommercialShopsConfig = {
      ...currentConfig,
      shopCount: count,
      totalShopsAreaM2: totalArea,
      parkingSpacesFront: parkingRequired,
    };
    onUpdateShopsConfig(updated);
  };

  const handleDepthChange = (depth: number) => {
    const totalArea = currentConfig.shopCount * currentConfig.shopWidthMeters * depth;
    const updated: CommercialShopsConfig = {
      ...currentConfig,
      shopDepthMeters: depth,
      totalShopsAreaM2: totalArea,
    };
    onUpdateShopsConfig(updated);
  };

  const handleMezzanineToggle = (mezzanineAllowed: boolean) => {
    onUpdateShopsConfig({
      ...currentConfig,
      mezzanineAllowed,
    });
  };

  return (
    <div id="commercial-shops-control" className="w-full bg-[#131A2A] rounded-2xl border-2 border-[#3B82F6]/40 p-5 sm:p-6 shadow-xl text-[#F8F9FF] space-y-5">
      
      {/* Header with Commercial Flag */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E293B]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#2563EB]/20 text-[#60A5FA] border border-[#3B82F6]/30">
              <Store className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#F8F9FF] flex items-center gap-2">
                <span>خيارات المحلات التجارية على الشارع التجاري</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#10B981]/20 text-[#10B981] font-bold border border-[#10B981]/30">
                  كود SBC 201
                </span>
              </h3>
              <p className="text-xs text-[#B0B8D4]">
                موقع الأرض مؤهل للأنشطة التجارية — يمكنك تفعيل المحلات بالواجهة الأمامية أو قصر البناء على السكني/المكتبي
              </p>
            </div>
          </div>
        </div>

        {/* Master ON/OFF Switch */}
        <div className="flex items-center gap-3 self-start sm:self-auto bg-[#0A0F1C] p-1.5 rounded-xl border border-[#1E293B]">
          <span className="text-xs text-[#B0B8D4] px-2 font-medium">
            {currentConfig.enabled ? 'المحلات مفعلة بالواجهة' : 'بدون محلات (سكني فقط)'}
          </span>
          <button
            id="toggle-shops-btn"
            onClick={() => handleToggleShops(!currentConfig.enabled)}
            className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              currentConfig.enabled ? 'bg-[#10B981]' : 'bg-[#334155]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                currentConfig.enabled ? 'translate-x-7' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* When Enabled: Customization Controls */}
      {currentConfig.enabled ? (
        <div className="space-y-4 animate-fadeIn">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            
            {/* Control 1: Shop Count */}
            <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B] space-y-2">
              <label className="text-xs text-[#B0B8D4] block font-bold">
                عدد المحلات بالواجهة الأمامية:
              </label>
              <div className="flex items-center gap-2">
                {[2, 3, 4, 5].map((cnt) => (
                  <button
                    key={cnt}
                    onClick={() => handleShopCountChange(cnt)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                      currentConfig.shopCount === cnt
                        ? 'bg-[#2563EB] text-white border-[#3B82F6]'
                        : 'bg-[#131A2A] text-[#B0B8D4] border-[#1E293B] hover:bg-[#1E293B]'
                    }`}
                  >
                    {cnt} محلات
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#B0B8D4]">
                عرض الواجهة: {currentConfig.shopCount * currentConfig.shopWidthMeters}م على الشارع
              </p>
            </div>

            {/* Control 2: Shop Depth */}
            <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B] space-y-2">
              <label className="text-xs text-[#B0B8D4] block font-bold">
                عمق المعرض التجاري:
              </label>
              <div className="flex items-center gap-2">
                {[6, 8, 10].map((depth) => (
                  <button
                    key={depth}
                    onClick={() => handleDepthChange(depth)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                      currentConfig.shopDepthMeters === depth
                        ? 'bg-[#2563EB] text-white border-[#3B82F6]'
                        : 'bg-[#131A2A] text-[#B0B8D4] border-[#1E293B] hover:bg-[#1E293B]'
                    }`}
                  >
                    {depth} أمتار
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#B0B8D4]">
                مساحة المعرض الواحد: {currentConfig.shopWidthMeters * currentConfig.shopDepthMeters}م²
              </p>
            </div>

            {/* Control 3: Mezzanine Floor */}
            <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B] space-y-2">
              <label className="text-xs text-[#B0B8D4] block font-bold">
                طابق ميزانين (سدة تجارية):
              </label>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleMezzanineToggle(true)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                    currentConfig.mezzanineAllowed
                      ? 'bg-[#10B981] text-slate-950 border-[#10B981]'
                      : 'bg-[#131A2A] text-[#B0B8D4] border-[#1E293B]'
                  }`}
                >
                  نعم (ميزانين 50%)
                </button>
                <button
                  onClick={() => handleMezzanineToggle(false)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                    !currentConfig.mezzanineAllowed
                      ? 'bg-[#2563EB] text-white border-[#3B82F6]'
                      : 'bg-[#131A2A] text-[#B0B8D4] border-[#1E293B]'
                  }`}
                >
                  بدون ميزانين
                </button>
              </div>
              <p className="text-[11px] text-[#B0B8D4]">
                ارتفاع السقف: {currentConfig.mezzanineAllowed ? '5.5م (تجاري)' : '3.8م'}
              </p>
            </div>

            {/* Summary Metrics */}
            <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#3B82F6]/30 flex flex-col justify-between">
              <div>
                <p className="text-xs text-[#B0B8D4]">إجمالي المساحة التجارية المؤجرة</p>
                <p className="text-xl font-bold text-[#60A5FA] font-mono mt-0.5">
                  {currentConfig.totalShopsAreaM2} م²
                </p>
              </div>
              <div className="text-[11px] text-[#10B981] font-medium flex items-center justify-between border-t border-[#1E293B] pt-1 mt-1">
                <span>المواقف الأمامية النظامية:</span>
                <span className="font-bold font-mono">{currentConfig.parkingSpacesFront} مواقف</span>
              </div>
            </div>

          </div>

          {/* Regulatory & SBC Note */}
          <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#F8F9FF]">
              <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>
                <strong>الارتداد الأمامي المطبق للمحلات:</strong> {currentConfig.frontSetbackApplied} أمتار من حد الشارع لتأمين مسار مشاة ومواقف سيارات طولية وفق اشتراطات بلدي وكود SBC 201.
              </span>
            </div>

            <div className="text-[#F59E0B] font-semibold text-[11px] shrink-0 bg-[#F59E0B]/10 px-2.5 py-1 rounded-md border border-[#F59E0B]/20">
              ⚡ تم تحديث المخططات والمقايسة والصور 3D تلقائياً
            </div>
          </div>

        </div>
      ) : (
        <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex items-center justify-between text-xs text-[#B0B8D4]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#F59E0B]" />
            <span>
              تم اختيار <strong>التصميم السكني بالكامل</strong> (فيلا / عمارة سكنية خاصة بدون محلات). تم تطبيق ارتداد السكني النظامي (3م).
            </span>
          </div>
          <button
            onClick={() => handleToggleShops(true)}
            className="text-xs text-[#3B82F6] hover:underline font-bold cursor-pointer shrink-0"
          >
            إعادة تفعيل المحلات التجارية ←
          </button>
        </div>
      )}

    </div>
  );
};
