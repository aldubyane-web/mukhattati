import React from 'react';
import { AlertTriangle, BedDouble, Car, CheckCircle2, ClipboardList, Cpu, Loader2, Sparkles, Wallet } from 'lucide-react';
import { LandDocumentData } from '../../types';
import { BudgetTierId, ClientRequirements, getBudgetTierArabic } from '../../types/agents';

interface ClientRequirementsFormProps {
  landData: LandDocumentData;
  requirements: ClientRequirements;
  isGenerating: boolean;
  errorMessage: string | null;
  hasClientKey: boolean;
  providerLabel: string;
  onChange: (next: ClientRequirements) => void;
  onRunGemini: () => void;
  onRunLocal: () => void;
  onOpenReviewTable?: () => void;
}

export const ClientRequirementsForm: React.FC<ClientRequirementsFormProps> = ({
  landData,
  requirements,
  isGenerating,
  errorMessage,
  hasClientKey,
  providerLabel,
  onChange,
  onRunGemini,
  onRunLocal,
  onOpenReviewTable,
}) => {
  const isUnconfirmedUpload = Boolean(landData.extractedByAI && !landData.isUserConfirmed);
  const update = <K extends keyof ClientRequirements>(key: K, val: ClientRequirements[K]) => {
    onChange({ ...requirements, [key]: val });
  };

  return (
    <div className="bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 sm:p-6 space-y-5 shadow-md">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#1E293B]">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-black">
              1
            </span>
            <h3 className="text-base sm:text-lg font-bold text-[#F8F9FF]">
              المنسّق (Orchestrator) — متطلبات العميل لإنتاج موجز التصميم الموحّد
            </h3>
          </div>
          <p className="text-xs text-[#B0B8D4] mt-1">
            سيقرأ المنسّق بيانات الأرض والرخصة الحالية ({landData.city} · {landData.totalArea} م² · {landData.zoningArabic.split('(')[0]}) مع متطلباتك أدناه لإصدار موجز واحد لتأكيدك قبل أي توليد.
          </p>
        </div>
        <ClipboardList className="w-6 h-6 text-[#F59E0B] shrink-0" />
      </div>

      {/* Document Confirmation Gate Status */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl border text-xs ${
          landData.isUserConfirmed
            ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
            : 'bg-amber-950/30 border-[#F59E0B]/45 text-[#FDE68A]'
        }`}
      >
        <div className="flex items-center gap-2 font-bold">
          {landData.isUserConfirmed ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>بيانات المستند مؤكَّدة (مصدر الحقيقة الوحيد)</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>بانتظار تأكيد البيانات</span>
            </>
          )}
        </div>
        {onOpenReviewTable && (
          <button
            type="button"
            onClick={onOpenReviewTable}
            className="px-3 py-1.5 rounded-lg bg-[#0A0F1C] hover:bg-[#1E293B] border border-[#F59E0B]/50 text-[#FDE68A] font-bold text-[11px] cursor-pointer"
          >
            {landData.isUserConfirmed ? 'تعديل جدول البيانات المؤكدة' : 'مراجعة وتأكيد البيانات'}
          </button>
        )}
      </div>

      {/* Form Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <label className="space-y-1.5">
          <span className="text-[#B0B8D4] font-semibold">عدد الأدوار المستهدف</span>
          <select
            value={requirements.targetFloors}
            onChange={(e) => update('targetFloors', Number(e.target.value))}
            className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-xl px-3 py-2 text-[#F8F9FF] font-bold focus:outline-none focus:border-[#F59E0B]"
          >
            <option value={1}>دور أرضي فقط (1)</option>
            <option value={2}>أرضي + أول (2)</option>
            <option value={3}>أرضي + أول + ملحق علوي (2.5 / 3)</option>
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-[#B0B8D4] font-semibold flex items-center gap-1">
            <BedDouble className="w-3.5 h-3.5 text-[#F59E0B]" />
            عدد غرف النوم
          </span>
          <input
            type="number"
            min={2}
            max={8}
            value={requirements.bedroomsCount}
            onChange={(e) => update('bedroomsCount', Math.max(2, Math.min(8, Number(e.target.value) || 4)))}
            className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-xl px-3 py-2 text-[#F8F9FF] font-bold font-mono focus:outline-none focus:border-[#F59E0B]"
          />
        </label>

        <label className="space-y-1.5">
          <span className="text-[#B0B8D4] font-semibold">نطاق الضيافة والمجالس</span>
          <select
            value={requirements.majlisType}
            onChange={(e) => update('majlisType', e.target.value as ClientRequirements['majlisType'])}
            className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-xl px-3 py-2 text-[#F8F9FF] font-bold focus:outline-none focus:border-[#F59E0B]"
          >
            <option value="men_and_women">مجلس رجال + مجلس نساء منفصلين</option>
            <option value="men_only">مجلس رجال فقط + صالة مفتوحة</option>
            <option value="open_family">طابع عائلي مفتوح حديث</option>
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-[#B0B8D4] font-semibold flex items-center gap-1">
            <Car className="w-3.5 h-3.5 text-[#F59E0B]" />
            عدد المواقف المطلوبة
          </span>
          <input
            type="number"
            min={1}
            max={12}
            value={requirements.parkingSpacesDesired}
            onChange={(e) =>
              update('parkingSpacesDesired', Math.max(1, Math.min(12, Number(e.target.value) || 2)))
            }
            className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-xl px-3 py-2 text-[#F8F9FF] font-bold font-mono focus:outline-none focus:border-[#F59E0B]"
          />
        </label>
      </div>

      {/* Budget Tier Selector */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-[#B0B8D4] flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5 text-[#F59E0B]" />
          فئة الميزانية المستهدفة
        </span>
        <div className="grid grid-cols-3 gap-2.5">
          {(['economical', 'medium', 'luxury'] as BudgetTierId[]).map((tier) => {
            const active = requirements.budgetTier === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => update('budgetTier', tier)}
                className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                  active
                    ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#FDE68A]'
                    : 'bg-[#0A0F1C] border-[#1E293B] text-[#CBD5E1] hover:border-[#3B82F6]'
                }`}
              >
                <div className="text-xs font-black">{getBudgetTierArabic(tier)}</div>
                <div className="text-[10px] text-[#B0B8D4] mt-0.5">
                  {tier === 'economical'
                    ? 'ضبط الكلفة وتشطيب عملي'
                    : tier === 'medium'
                    ? 'توازن جودة ومظهر'
                    : 'خامات فاخرة وأنظمة ذكية'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggles */}
      <div className="flex flex-wrap gap-2.5 text-xs">
        {[
          { key: 'hasDriverRoom' as const, label: 'غرفة سائق' },
          { key: 'hasMaidRoom' as const, label: 'غرفة عاملة' },
          { key: 'hasElevator' as const, label: 'نواة مصعد' },
          { key: 'hasPool' as const, label: 'مسبح عائلي' },
          { key: 'includeNeoClassicFacade' as const, label: 'تضمين واجهة Neo-Classic (اختياري)' },
        ].map((item) => {
          const checked = Boolean(requirements[item.key]);
          return (
            <label
              key={item.key}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border cursor-pointer transition ${
                checked
                  ? 'bg-[#172033] border-[#F59E0B]/60 text-[#F8F9FF]'
                  : 'bg-[#0A0F1C] border-[#1E293B] text-[#94A3B8]'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => update(item.key, e.target.checked)}
                className="accent-[#F59E0B]"
              />
              <span className="font-semibold">{item.label}</span>
            </label>
          );
        })}
      </div>

      {/* Additional Notes */}
      <label className="block space-y-1.5 text-xs">
        <span className="text-[#B0B8D4] font-semibold">ملاحظات خاصة للمنسّق (اختياري)</span>
        <textarea
          rows={2}
          value={requirements.notes}
          onChange={(e) => update('notes', e.target.value)}
          placeholder="مثال: أولوية الإطلالة الشرقية، مطبخ مفتوح على الصالة، فصل كامل لمدخل الضيوف..."
          className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-xl px-3 py-2 text-[#F8F9FF] placeholder:text-[#64748B] focus:outline-none focus:border-[#F59E0B]"
        />
      </label>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs leading-relaxed">
          {errorMessage}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2.5 pt-2">
        <button
          type="button"
          disabled={isGenerating || isUnconfirmedUpload}
          onClick={onRunGemini}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 font-black text-xs shadow-md shadow-[#F59E0B]/20 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
        >
          {isGenerating ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          <span>تشغيل وكيل المنسّق ({providerLabel})</span>
        </button>

        <button
          type="button"
          disabled={isGenerating || isUnconfirmedUpload}
          onClick={onRunLocal}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] text-[#E2E8F0] border border-[#1E293B] font-bold text-xs disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
        >
          <Cpu className="w-4 h-4 text-[#F59E0B]" />
          <span>{hasClientKey ? 'بناء سريع بالمحرك المحلي' : 'معاينة أولية بالمحرك المحلي'}</span>
        </button>
      </div>
    </div>
  );
};
