import React from 'react';
import { BlueprintOption } from '../types';
import { CheckCircle2, AlertTriangle, ShieldCheck, Zap, DollarSign, Clock, Layers, ArrowUpRight } from 'lucide-react';

interface ComparisonMatrixProps {
  blueprints: {
    optimal: BlueprintOption;
    economical: BlueprintOption;
    premium: BlueprintOption;
  };
  selectedId: string;
  onSelectOption: (id: 'optimal' | 'economical' | 'premium') => void;
}

export const ComparisonMatrix: React.FC<ComparisonMatrixProps> = ({
  blueprints,
  selectedId,
  onSelectOption,
}) => {
  const optionsList = [blueprints.optimal, blueprints.economical, blueprints.premium];

  return (
    <div className="w-full bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 sm:p-7 shadow-md text-[#F8F9FF]">
      
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#1E293B]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-bold shadow-xs">
              2
            </span>
            <h3 className="text-base sm:text-lg font-bold text-[#F8F9FF]">
              جدول المقارنة الشامل بين الخيارات المعمارية الثلاثة
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-[#B0B8D4]">
            مقارنة دقيقة للمساحات والتكاليف والكفاءة الإنشائية ومميزات كل تصميم وفق الكود السعودي
          </p>
        </div>

        <span className="text-xs px-3 py-1.5 rounded-lg bg-[#0A0F1C] border border-[#10B981]/30 text-[#10B981] font-bold self-start sm:self-auto flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#10B981]" />
          <span>جميع الخيارات متطابقة 100% مع SBC</span>
        </span>
      </div>

      {/* Comparison Table */}
      <div className="overflow-x-auto my-5 rounded-xl border border-[#1E293B]">
        <table className="w-full text-right border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#1E293B] bg-[#0A0F1C]">
              <th className="p-3.5 font-bold text-[#B0B8D4] w-1/4">المعيار الهندسي / المالي</th>
              {optionsList.map((opt) => {
                const isSelected = selectedId === opt.id;
                return (
                  <th
                    key={opt.id}
                    className={`p-3.5 font-bold text-sm w-1/4 transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#172033] text-[#F59E0B] border-x border-[#F59E0B]/30'
                        : 'text-[#F8F9FF] hover:text-[#3B82F6]'
                    }`}
                    onClick={() => onSelectOption(opt.id as any)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>{opt.title.split(':')[1] || opt.title}</span>
                      {isSelected && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F59E0B] text-slate-950 font-bold">
                          المحدد
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#1E293B]">
            {/* 1. Philosophy */}
            <tr className="hover:bg-[#0A0F1C]/50">
              <td className="p-3.5 font-bold text-[#F8F9FF]">فلسفة التصميم المعماري</td>
              {optionsList.map((opt) => (
                <td key={opt.id} className="p-3.5 text-[#B0B8D4] leading-relaxed text-[11px]">
                  {opt.designPhilosophy}
                </td>
              ))}
            </tr>

            {/* 2. Built Up Area */}
            <tr className="hover:bg-[#0A0F1C]/50 bg-[#0A0F1C]/30">
              <td className="p-3.5 font-bold text-[#F8F9FF]">إجمالي المساحة المبنية (BUA)</td>
              {optionsList.map((opt) => (
                <td key={opt.id} className="p-3.5 font-mono font-bold text-[#F59E0B] text-sm">
                  {opt.builtUpAreaTotal} م²
                  <div className="text-[10px] text-[#B0B8D4] font-normal font-sans">
                    (أرضي: {opt.groundFloorFootprint} م² — تغطية {opt.actualCoveragePercentage}%)
                  </div>
                  {opt.netFloorAreasBreakdown && (
                    <div className="text-[10px] text-[#3B82F6] font-sans mt-0.5">
                      {[
                        opt.netFloorAreasBreakdown.basementM2 ? `قبو ${opt.netFloorAreasBreakdown.basementM2}م²` : null,
                        opt.netFloorAreasBreakdown.groundM2 > 0 ? `أرضي ${opt.netFloorAreasBreakdown.groundM2}م²` : null,
                        opt.netFloorAreasBreakdown.firstM2 > 0 ? `أول ${opt.netFloorAreasBreakdown.firstM2}م²` : null,
                        opt.netFloorAreasBreakdown.roofAnnexM2 > 0 ? `ملحق ${opt.netFloorAreasBreakdown.roofAnnexM2}م²` : null,
                      ].filter(Boolean).join(' | ')}
                    </div>
                  )}
                </td>
              ))}
            </tr>

            {/* 3. Estimated Cost + 15% VAT */}
            <tr className="hover:bg-[#0A0F1C]/50">
              <td className="p-3.5 font-bold text-[#F8F9FF]">التكلفة التقديرية + ضريبة 15% VAT</td>
              {optionsList.map((opt) => {
                const vat = opt.boq?.vatAmountSAR ?? Math.round(opt.estimatedTotalCostSAR * 0.15);
                const grandTotal = opt.boq?.totalWithVATSAR ?? opt.estimatedTotalCostSAR + vat;
                return (
                  <td key={opt.id} className="p-3.5 font-mono text-[#F8F9FF]">
                    <div className="text-sm font-bold text-[#10B981]">
                      {grandTotal.toLocaleString('ar-SA')} ر.س
                    </div>
                    <div className="text-[10px] text-[#B0B8D4] font-sans mt-0.5">
                      قبل الضريبة: {opt.estimatedTotalCostSAR.toLocaleString('ar-SA')} | ضريبة 15%: {vat.toLocaleString('ar-SA')}
                    </div>
                    <div className="text-[10px] text-[#B0B8D4] font-sans">
                      عظم: {opt.estimatedCostSkeletonSAR.toLocaleString('ar-SA')} | تشطيب: {opt.estimatedCostFinishingSAR.toLocaleString('ar-SA')}
                    </div>
                    <div className="text-[10px] text-[#B0B8D4]/70 font-sans">
                      (معدل {opt.estimatedCostPerM2} ر.س / م²)
                    </div>
                  </td>
                );
              })}
            </tr>

            {/* 3b. Key Material Quantities & Tier Specs */}
            <tr className="hover:bg-[#0A0F1C]/50 bg-[#0A0F1C]/30">
              <td className="p-3.5 font-bold text-[#F8F9FF]">الكميات الهندسية ومواصفات الفئة</td>
              {optionsList.map((opt) => {
                const concreteQty = (opt.boq?.items || [])
                  .filter((i) => ['boq_1_2', 'boq_1_3', 'boq_2_1', 'boq_2_2'].includes(i.id))
                  .reduce((s, i) => s + i.quantity, 0);
                const steelQty = (opt.boq?.items || [])
                  .filter((i) => ['boq_1_4', 'boq_2_3'].includes(i.id))
                  .reduce((s, i) => s + i.quantity, 0);
                const blockQty = (opt.boq?.items || [])
                  .filter((i) => ['boq_2_4', 'boq_2_5'].includes(i.id))
                  .reduce((s, i) => s + i.quantity, 0);
                return (
                  <td key={opt.id} className="p-3.5 text-[11px] text-[#B0B8D4] leading-relaxed">
                    <div className="font-bold text-[#F59E0B] mb-1">
                      {opt.tierLabelArabic || opt.title.split(':')[1] || opt.title}
                    </div>
                    <div className="font-mono text-[10px] text-[#F8F9FF] mb-1.5">
                      خرسانة: {concreteQty} م³ • حديد: {steelQty.toFixed(1)} طن • بلوك: {blockQty} م²
                    </div>
                    <p className="text-[10px] text-[#B0B8D4]">{opt.tierTechnicalSummary || opt.architecturalStyle}</p>
                  </td>
                );
              })}
            </tr>

            {/* 4. Structural Efficiency & Time */}
            <tr className="hover:bg-[#0A0F1C]/50">
              <td className="p-3.5 font-bold text-[#F8F9FF]">الكفاءة الإنشائية والمدة</td>
              {optionsList.map((opt) => (
                <td key={opt.id} className="p-3.5 text-[#F8F9FF]">
                  <div className="font-bold text-[#3B82F6] text-xs mb-1">
                    {opt.structuralEfficiency}
                  </div>
                  <div className="text-[11px] text-[#B0B8D4] flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#B0B8D4]" />
                    <span>مدة الإنجاز: <strong className="text-[#F8F9FF]">{opt.estimatedDurationMonths} شهراً</strong></span>
                  </div>
                </td>
              ))}
            </tr>

            {/* 5. Key Advantages */}
            <tr className="hover:bg-[#0A0F1C]/50">
              <td className="p-3.5 font-bold text-[#F8F9FF]">المميزات ونقاط القوة</td>
              {optionsList.map((opt) => (
                <td key={opt.id} className="p-3.5 text-[#B0B8D4]">
                  <ul className="space-y-1">
                    {opt.pros.map((pro, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                        <span>{pro}</span>
                      </li>
                    ))}
                  </ul>
                </td>
              ))}
            </tr>

            {/* 6. Considerations / Tradeoffs */}
            <tr className="hover:bg-[#0A0F1C]/50 bg-[#0A0F1C]/30">
              <td className="p-3.5 font-bold text-[#F8F9FF]">الاعتبارات والمتطلبات</td>
              {optionsList.map((opt) => (
                <td key={opt.id} className="p-3.5 text-[#B0B8D4]">
                  <ul className="space-y-1">
                    {opt.considerations.map((con, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
                        <span>{con}</span>
                      </li>
                    ))}
                  </ul>
                </td>
              ))}
            </tr>

            {/* 7. Target Audience */}
            <tr className="hover:bg-[#0A0F1C]/50">
              <td className="p-3.5 font-bold text-[#F8F9FF]">الفئة الأنسب للتنفيذ</td>
              {optionsList.map((opt) => (
                <td key={opt.id} className="p-3.5 text-[#B0B8D4] text-xs leading-relaxed">
                  {opt.recommendedFor}
                </td>
              ))}
            </tr>

            {/* 8. Action */}
            <tr className="bg-[#0A0F1C]">
              <td className="p-3.5 font-bold text-[#B0B8D4]">تطبيق المخطط</td>
              {optionsList.map((opt) => {
                const isSelected = selectedId === opt.id;
                return (
                  <td key={opt.id} className="p-3.5">
                    <button
                      onClick={() => onSelectOption(opt.id as any)}
                      className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                        isSelected
                          ? 'bg-[#F59E0B] text-slate-950 shadow-md font-black'
                          : 'bg-[#131A2A] hover:bg-[#1E293B] text-[#F8F9FF] border border-[#1E293B]'
                      }`}
                    >
                      {isSelected ? 'المخطط المعروض حالياً' : 'اختيار وتفعيل المخطط'}
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                );
              })}
            </tr>

          </tbody>
        </table>
      </div>

    </div>
  );
};
