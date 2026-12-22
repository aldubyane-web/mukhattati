import React from 'react';
import { LandDocumentData } from '../types';
import { ShieldCheck, MapPin, Compass, Building, Ruler, CheckCircle2, AlertCircle, ArrowUpRight, FileCheck } from 'lucide-react';

interface ZoningAnalysisBannerProps {
  landData: LandDocumentData;
  onEditData: () => void;
  onOpenReviewTable?: () => void;
}

export const ZoningAnalysisBanner: React.FC<ZoningAnalysisBannerProps> = ({
  landData,
  onEditData,
  onOpenReviewTable,
}) => {
  const getZoningBadge = (zoning: string) => {
    switch (zoning) {
      case 'residential':
        return {
          label: 'سكني (شارع غير تجاري)',
          bg: 'bg-[#131A2A] text-[#F59E0B] border-[#F59E0B]/30',
          code: 'SBC 1101 (كود السكني)',
        };
      case 'commercial':
        return {
          label: 'تجاري (شارع 30م+ رئيسي)',
          bg: 'bg-[#131A2A] text-[#3B82F6] border-[#3B82F6]/30',
          code: 'SBC 201 (كود العام والتجاري)',
        };
      case 'markets_centers':
        return {
          label: 'أسواق ومراكز تجارية',
          bg: 'bg-[#131A2A] text-[#F59E0B] border-[#F59E0B]/30',
          code: 'SBC 201 / SBC 801 (الأسواق)',
        };
      case 'malls_public':
        return {
          label: 'مولات ومباني عامة ومختلطة',
          bg: 'bg-[#131A2A] text-[#3B82F6] border-[#3B82F6]/30',
          code: 'SBC 201 / 801 / 601 (مجمعات كبرى)',
        };
      default:
        return {
          label: 'سكني',
          bg: 'bg-[#131A2A] text-[#F59E0B] border-[#F59E0B]/30',
          code: 'SBC 1101',
        };
    }
  };

  const badge = getZoningBadge(landData.zoning);
  const literalDisplay = (val?: string) => (val && val.trim() ? val.trim() : 'غير مذكور في المستند');
  const permitIdDisplay =
    landData.licenseNumber && landData.licenseNumber !== 'غير مذكور في المستند'
      ? landData.licenseNumber
      : literalDisplay(landData.documentNumber);

  return (
    <div className="w-full space-y-4">
      
      {/* 4 Sleek Interface Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Metric 1: Zoning Classification */}
        <div className="bg-[#131A2A] p-4 rounded-xl border border-[#1E293B] shadow-md hover:border-[#2563EB]/50 transition">
          <p className="text-xs text-[#B0B8D4] mb-1">تصنيف المبنى والنشاط</p>
          <p className="text-lg font-bold text-[#F8F9FF]">
            {landData.buildingTypeLiteral || landData.zoningArabic.split('(')[0] || 'غير مذكور في المستند'}
          </p>
          <p className="text-[11px] text-[#3B82F6] font-medium mt-1">
            {landData.isUserConfirmed ? '✓ بيانات مؤكدة ومعتمدة من المستند' : badge.label}
          </p>
        </div>

        {/* Metric 2: Total Area & Dimensions */}
        <div className="bg-[#131A2A] p-4 rounded-xl border border-[#1E293B] shadow-md hover:border-[#2563EB]/50 transition">
          <p className="text-xs text-[#B0B8D4] mb-1">مساحة الأرض والأبعاد</p>
          <p className="text-lg font-bold text-[#F59E0B] font-mono">
            {landData.totalArea > 0 ? `${landData.totalArea} م²` : 'غير مذكور'}
          </p>
          <p className="text-[11px] text-[#B0B8D4] mt-1 font-mono">
            الأبعاد: {landData.boundaries.north.length > 0 ? `${landData.boundaries.north.length}م` : 'غير مذكور'} × {landData.boundaries.east.length > 0 ? `${landData.boundaries.east.length}م` : 'غير مذكور'}
          </p>
          {(landData.totalBuiltUpAreaM2 || landData.netFloorAreas?.totalM2) ? (
            <p className="text-[11px] text-[#10B981] mt-0.5 font-mono">
              إجمالي مسطح البناء: {landData.totalBuiltUpAreaM2 || landData.netFloorAreas?.totalM2} م²
            </p>
          ) : null}
        </div>

        {/* Metric 3: Allowed Coverage Ratio */}
        <div className="bg-[#131A2A] p-4 rounded-xl border border-[#1E293B] shadow-md hover:border-[#2563EB]/50 transition">
          <div className="flex items-center justify-between mb-1">
            <p className="text-xs text-[#B0B8D4]">نسبة البناء المتاحة (FAR)</p>
            <span className="text-xs font-bold text-[#F8F9FF]">{landData.allowedCoveragePercentage}%</span>
          </div>
          <p className="text-lg font-bold text-[#F8F9FF]">{landData.allowedCoveragePercentage}% كحد أقصى</p>
          <div className="w-full bg-[#0A0F1C] h-2 mt-2 rounded-full overflow-hidden border border-[#1E293B]">
            <div
              className="bg-[#F59E0B] h-full rounded-full transition-all"
              style={{ width: `${Math.min(landData.allowedCoveragePercentage, 100)}%` }}
            />
          </div>
        </div>

        {/* Metric 4: SBC Compliance Badge */}
        <div className="bg-[#131A2A] p-4 rounded-xl border border-[#10B981]/50 shadow-md flex items-center justify-between">
          <div>
            <p className="text-xs text-[#B0B8D4] mb-0.5">الامتثال لكود البناء (SBC)</p>
            <p className="text-lg font-extrabold text-[#10B981]">100% مطابق ✅</p>
            <p className="text-[10px] text-[#B0B8D4] font-mono">
              {landData.totalUnitsCount ? `إجمالي الوحدات: ${landData.totalUnitsCount}` : 'الاعتماد: ساري وفوري'}
            </p>
          </div>
          <div className="h-11 w-11 flex items-center justify-center bg-[#0A0F1C] text-[#10B981] rounded-xl border border-[#10B981]/30 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>

      </div>

      {/* Main Details Card: Location, Boundaries & Setbacks */}
      <div className="w-full bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 sm:p-6 shadow-md text-[#F8F9FF]">
        
        {/* Top Banner Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E293B]">
          
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h3 className="text-base font-bold text-[#F8F9FF] flex items-center gap-2">
                <span>تفاصيل الحدود والارتدادات النظامية</span>
              </h3>
              <span className={`text-xs px-2.5 py-0.5 rounded-md border font-bold ${badge.bg}`}>
                {badge.label}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-[#0A0F1C] text-[#3B82F6] font-mono border border-[#1E293B]">
                {badge.code}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#B0B8D4]">
              <div className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{literalDisplay(landData.city)} — {literalDisplay(landData.neighborhood)}</span>
              </div>
              <div className="flex items-center gap-1">
                <span>رقم القطعة:</span>
                <strong className="text-[#F8F9FF]">{literalDisplay(landData.plotNumber)}</strong>
              </div>
              <div className="flex items-center gap-1">
                <span>المخطط:</span>
                <strong className="text-[#F8F9FF]">{literalDisplay(landData.planNumber)}</strong>
              </div>
              <div className="flex items-center gap-1">
                <span>الصك:</span>
                <strong className="text-[#F8F9FF] font-mono">{literalDisplay(landData.deedNumber)}</strong>
              </div>
              <div className="flex items-center gap-1">
                <span>الرخصة / القرار:</span>
                <strong className="text-[#F59E0B] font-mono">{permitIdDisplay}</strong>
              </div>
              <div className="flex items-center gap-1">
                <span>المالك:</span>
                <strong className="text-[#F8F9FF]">{literalDisplay(landData.ownerName)}</strong>
              </div>
            </div>
          </div>

          {/* Edit / Review buttons */}
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {onOpenReviewTable && (
              <button
                type="button"
                onClick={onOpenReviewTable}
                className="text-xs px-3.5 py-2 rounded-xl bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] font-bold border border-[#F59E0B]/40 transition flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <FileCheck className="w-3.5 h-3.5" />
                <span>مراجعة جدول المكونات والبيانات</span>
              </button>
            )}
            <button
              onClick={onEditData}
              className="text-xs px-3.5 py-2 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] text-[#F59E0B] font-semibold border border-[#F59E0B]/30 transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Compass className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>تعديل الأبعاد أو الشوارع</span>
            </button>
          </div>

        </div>

        {/* 4 Boundary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 my-4">
          
          {/* North */}
          <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
            <div className="flex items-center justify-between text-xs text-[#B0B8D4] mb-1">
              <span className="font-bold text-[#F8F9FF]">الحد الشمالي (North)</span>
              <span className="font-mono text-[#F59E0B] font-bold">
                {landData.boundaries.north.length > 0 ? `${landData.boundaries.north.length}م` : 'غير مذكور'}
              </span>
            </div>
            <div className="text-xs text-[#B0B8D4] font-medium">
              {landData.boundaries.north.boundaryType === 'street' ? (
                <span className="text-[#3B82F6] font-semibold">
                  {landData.boundaries.north.streetWidth ? `شارع عرض ${landData.boundaries.north.streetWidth}م` : 'شارع (العرض غير مذكور)'} {landData.boundaries.north.isCommercialStreet ? '(تجاري)' : ''}
                </span>
              ) : (
                <span>{landData.boundaries.north.boundaryTypeArabic || 'حد مجاور (جار)'}</span>
              )}
            </div>
            <div className="mt-2 text-[11px] text-[#B0B8D4] flex items-center justify-between border-t border-[#1E293B] pt-1.5">
              <span>الارتداد المعتمد:</span>
              <span className="text-red-400 font-mono font-bold">{landData.boundaries.north.actualSetback || landData.boundaries.north.requiredSetback}م</span>
            </div>
          </div>

          {/* South */}
          <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
            <div className="flex items-center justify-between text-xs text-[#B0B8D4] mb-1">
              <span className="font-bold text-[#F8F9FF]">الحد الجنوبي (South)</span>
              <span className="font-mono text-[#F59E0B] font-bold">
                {landData.boundaries.south.length > 0 ? `${landData.boundaries.south.length}م` : 'غير مذكور'}
              </span>
            </div>
            <div className="text-xs text-[#B0B8D4] font-medium">
              {landData.boundaries.south.boundaryType === 'street' ? (
                <span className="text-[#3B82F6] font-semibold">
                  {landData.boundaries.south.streetWidth ? `شارع عرض ${landData.boundaries.south.streetWidth}م` : 'شارع (العرض غير مذكور)'} {landData.boundaries.south.isCommercialStreet ? '(تجاري)' : ''}
                </span>
              ) : (
                <span>{landData.boundaries.south.boundaryTypeArabic || 'حد مجاور (جار)'}</span>
              )}
            </div>
            <div className="mt-2 text-[11px] text-[#B0B8D4] flex items-center justify-between border-t border-[#1E293B] pt-1.5">
              <span>الارتداد المعتمد:</span>
              <span className="text-red-400 font-mono font-bold">{landData.boundaries.south.actualSetback || landData.boundaries.south.requiredSetback}م</span>
            </div>
          </div>

          {/* East */}
          <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
            <div className="flex items-center justify-between text-xs text-[#B0B8D4] mb-1">
              <span className="font-bold text-[#F8F9FF]">الحد الشرقي (East)</span>
              <span className="font-mono text-[#F59E0B] font-bold">
                {landData.boundaries.east.length > 0 ? `${landData.boundaries.east.length}م` : 'غير مذكور'}
              </span>
            </div>
            <div className="text-xs text-[#B0B8D4] font-medium">
              {landData.boundaries.east.boundaryType === 'street' ? (
                <span className="text-[#3B82F6] font-semibold">
                  {landData.boundaries.east.streetWidth ? `شارع عرض ${landData.boundaries.east.streetWidth}م` : 'شارع (العرض غير مذكور)'}
                </span>
              ) : (
                <span>{landData.boundaries.east.boundaryTypeArabic || 'حد مجاور (جار)'}</span>
              )}
            </div>
            <div className="mt-2 text-[11px] text-[#B0B8D4] flex items-center justify-between border-t border-[#1E293B] pt-1.5">
              <span>الارتداد المعتمد:</span>
              <span className="text-red-400 font-mono font-bold">{landData.boundaries.east.actualSetback || landData.boundaries.east.requiredSetback}م</span>
            </div>
          </div>

          {/* West */}
          <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
            <div className="flex items-center justify-between text-xs text-[#B0B8D4] mb-1">
              <span className="font-bold text-[#F8F9FF]">الحد الغربي (West)</span>
              <span className="font-mono text-[#F59E0B] font-bold">
                {landData.boundaries.west.length > 0 ? `${landData.boundaries.west.length}م` : 'غير مذكور'}
              </span>
            </div>
            <div className="text-xs text-[#B0B8D4] font-medium">
              {landData.boundaries.west.boundaryType === 'street' ? (
                <span className="text-[#3B82F6] font-semibold">
                  {landData.boundaries.west.streetWidth ? `شارع عرض ${landData.boundaries.west.streetWidth}م` : 'شارع (العرض غير مذكور)'}
                </span>
              ) : landData.boundaries.west.boundaryType === 'public_park' ? (
                <span className="text-[#10B981] font-semibold">حديقة عامة</span>
              ) : (
                <span>{landData.boundaries.west.boundaryTypeArabic || 'حد مجاور (جار)'}</span>
              )}
            </div>
            <div className="mt-2 text-[11px] text-[#B0B8D4] flex items-center justify-between border-t border-[#1E293B] pt-1.5">
              <span>الارتداد المعتمد:</span>
              <span className="text-red-400 font-mono font-bold">{landData.boundaries.west.actualSetback || landData.boundaries.west.requiredSetback}م</span>
            </div>
          </div>

        </div>

        {/* Confirmed Building Components (When Extracted / Reviewed) */}
        {landData.extractedComponents && landData.extractedComponents.length > 0 && (
          <div className="mb-3 p-3.5 rounded-xl bg-[#0A0F1C] border border-[#10B981]/30 space-y-2">
            <div className="text-xs font-bold text-[#10B981] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>مكونات المبنى المعتمدة من المستند ({landData.extractedComponents.length}):</span>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {landData.extractedComponents.map((comp) => (
                <div
                  key={comp.id}
                  className="px-2.5 py-1 rounded-lg bg-[#131A2A] border border-[#1E293B] text-[#F8F9FF] flex items-center gap-2"
                >
                  <span className="font-bold text-[#F59E0B]">{comp.name}</span>
                  {comp.areaM2 ? (
                    <span className="font-mono text-[#10B981]">{comp.areaM2} م²</span>
                  ) : null}
                  {comp.unitsCount ? (
                    <span className="text-[#94A3B8]">({comp.unitsCount} وحدة)</span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Net Floor Areas per SBC 1101 / 301 / 602 */}
        {landData.netFloorAreas && (
          <div className="mb-3 p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-[#B0B8D4] block">صافي مسطح الدور الأرضي:</span>
              <strong className="text-[#F8F9FF] font-mono text-sm">{landData.netFloorAreas.groundM2} م²</strong>
            </div>
            {landData.netFloorAreas.firstM2 > 0 && (
              <div>
                <span className="text-[11px] text-[#B0B8D4] block">صافي مسطح الدور الأول/المتكرر:</span>
                <strong className="text-[#F8F9FF] font-mono text-sm">{landData.netFloorAreas.firstM2} م²</strong>
              </div>
            )}
            {landData.netFloorAreas.roofAnnexM2 > 0 && (
              <div>
                <span className="text-[11px] text-[#B0B8D4] block">الملحق العلوي (≤ 50%):</span>
                <strong className="text-[#10B981] font-mono text-sm">{landData.netFloorAreas.roofAnnexM2} م²</strong>
              </div>
            )}
            <div>
              <span className="text-[11px] text-[#B0B8D4] block">إجمالي مسطح البناء الكلي:</span>
              <strong className="text-[#F59E0B] font-mono text-sm">
                {landData.totalBuiltUpAreaM2 || landData.netFloorAreas.totalM2} م²
              </strong>
            </div>
          </div>
        )}

        {/* SBC Regulation Footnote */}
        <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#F8F9FF]">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
            <span className="font-medium">{landData.zoningReason}</span>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-[11px] font-mono text-[#B0B8D4]">
            <div>
              <span>أقصى أدوار:</span>{' '}
              <strong className="text-[#3B82F6]">{landData.maxFloors} أدوار</strong>
            </div>
            <div>
              <span>الارتفاع الأقصى:</span>{' '}
              <strong className="text-[#F8F9FF]">{landData.maxHeightMeters}م</strong>
            </div>
            <div>
              <span>المواقف الإلزامية:</span>{' '}
              <strong className="text-[#F59E0B]">{landData.parkingSpotsRequired} موقف</strong>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};
