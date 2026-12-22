import React from 'react';
import { BlueprintOption } from '../types';
import { CheckCircle2, ShieldCheck, Zap, DollarSign, Clock, Sparkles, Building, ChevronLeft, Check } from 'lucide-react';

interface BlueprintOptionCardProps {
  option: BlueprintOption;
  isSelected: boolean;
  onSelect: () => void;
  index: number;
}

export const BlueprintOptionCard: React.FC<BlueprintOptionCardProps> = ({
  option,
  isSelected,
  onSelect,
  index,
}) => {
  const getBadgeStyle = (id: string) => {
    switch (id) {
      case 'optimal':
        return {
          topBorder: 'border-t-4 border-t-[#F59E0B]',
          badgeText: 'أقصى استغلال للمساحة',
          badgeClass: 'bg-[#0A0F1C] text-[#F59E0B] border-[#F59E0B]/30',
          accentColor: 'text-[#F59E0B]',
          btnBg: 'bg-[#F59E0B] text-slate-950 hover:bg-[#D98A00]',
          ring: 'ring-2 ring-[#F59E0B]/50 border-[#F59E0B]',
        };
      case 'economical':
        return {
          topBorder: 'border-t-4 border-t-[#3B82F6]',
          badgeText: 'أقل تكلفة وأسرع تنفيذاً',
          badgeClass: 'bg-[#0A0F1C] text-[#3B82F6] border-[#3B82F6]/30',
          accentColor: 'text-[#3B82F6]',
          btnBg: 'bg-[#3B82F6] text-white hover:bg-blue-600',
          ring: 'ring-2 ring-[#3B82F6]/50 border-[#3B82F6]',
        };
      case 'premium':
        return {
          topBorder: 'border-t-4 border-t-[#10B981]',
          badgeText: 'إبداعي بفناء وإطلالات',
          badgeClass: 'bg-[#0A0F1C] text-[#10B981] border-[#10B981]/30',
          accentColor: 'text-[#10B981]',
          btnBg: 'bg-[#10B981] text-slate-950 hover:bg-emerald-600',
          ring: 'ring-2 ring-[#10B981]/50 border-[#10B981]',
        };
      default:
        return {
          topBorder: 'border-t-4 border-t-[#F59E0B]',
          badgeText: 'معتمد',
          badgeClass: 'bg-[#0A0F1C] text-[#F59E0B] border-[#F59E0B]/30',
          accentColor: 'text-[#F59E0B]',
          btnBg: 'bg-[#F59E0B] text-slate-950 hover:bg-[#D98A00]',
          ring: 'ring-2 ring-[#F59E0B]/50 border-[#F59E0B]',
        };
    }
  };

  const style = getBadgeStyle(option.id);

  return (
    <div
      onClick={onSelect}
      id={`blueprint-card-${option.id}`}
      className={`cursor-pointer rounded-2xl p-5 border transition-all relative flex flex-col justify-between overflow-hidden bg-[#131A2A] shadow-md ${
        style.topBorder
      } ${
        isSelected
          ? `${style.ring} shadow-xl shadow-[#F59E0B]/10 -translate-y-0.5`
          : 'border-[#1E293B] hover:border-[#2563EB]/50 hover:shadow-lg'
      }`}
    >
      <div>
        {/* Header with Title, Active Status, and Index (zero overlap in RTL) */}
        <div className="flex items-start justify-between gap-2 mb-2 pt-1">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border inline-block ${style.badgeClass}`}>
                {style.badgeText}
              </span>
              {isSelected && (
                <span className="px-2 py-0.5 rounded-md bg-[#F59E0B] text-slate-950 text-[10px] font-black shadow-xs inline-flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  <span>المخطط المعروض في 2D</span>
                </span>
              )}
            </div>
            <h3 className="text-base font-bold text-[#F8F9FF] leading-tight">
              {option.title}
            </h3>
          </div>
          <span className="shrink-0 text-xs font-mono font-bold px-2 py-1 rounded bg-[#0A0F1C] text-[#B0B8D4] border border-[#1E293B]">
            0{index + 1}
          </span>
        </div>

        <p className="text-xs text-[#B0B8D4] line-clamp-2 mb-4 leading-relaxed">
          {option.subtitle}
        </p>

        {/* Primary Metrics Grid */}
        <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B] mb-4 text-xs">
          <div>
            <div className="text-[10px] text-[#B0B8D4]">المساحة المبنية (BUA):</div>
            <div className="text-sm font-bold font-mono text-[#F59E0B]">
              {option.builtUpAreaTotal} م²
            </div>
            <div className="text-[10px] text-[#B0B8D4]">
              الأرضي: {option.groundFloorFootprint}م² ({option.actualCoveragePercentage}%)
            </div>
          </div>

          <div>
            <div className="text-[10px] text-[#B0B8D4]">التكلفة التقديرية:</div>
            <div className="text-sm font-bold font-mono text-[#F8F9FF]">
              {(option.estimatedTotalCostSAR / 1000).toLocaleString('ar-SA')} ألف <span className="text-[10px] text-[#B0B8D4]">ر.س</span>
            </div>
            <div className="text-[10px] text-[#B0B8D4]">
              عظم: {(option.estimatedCostSkeletonSAR / 1000).toLocaleString('ar-SA')} ألف
            </div>
          </div>
        </div>

        {/* Features List */}
        <div className="space-y-1.5 mb-4">
          <div className="text-[11px] font-bold text-[#F8F9FF]">أبرز المميزات والتوزيع:</div>
          {option.features.slice(0, 3).map((feat, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-xs text-[#B0B8D4] leading-snug">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Details */}
      <div className="pt-3.5 border-t border-[#1E293B] flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-[#10B981] font-bold text-[11px]">
          <ShieldCheck className="w-4 h-4 text-[#10B981]" />
          <span>مطابق لكود SBC 100%</span>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          className={`flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            isSelected
              ? 'bg-[#F59E0B] text-slate-950 shadow-md font-black'
              : 'bg-[#0A0F1C] hover:bg-[#1E293B] text-[#F8F9FF] border border-[#1E293B]'
          }`}
        >
          <span>عرض المسقط</span>
          <ChevronLeft className="w-3.5 h-3.5 rotate-180" />
        </button>
      </div>

    </div>
  );
};
