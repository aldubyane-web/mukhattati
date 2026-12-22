import React from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  FinalReviewReport,
  MultiTierBOQReport,
  PreliminarySBCReport,
} from '../../types/agents';
import { AgentSourceBadge, ConceptDisclaimerBanner } from './AgentBadge';

interface SupportAgentsPanelProps {
  sbcReport: PreliminarySBCReport | null;
  boqReport: MultiTierBOQReport | null;
  finalReview: FinalReviewReport | null;
  loadingSBC: boolean;
  loadingBOQ: boolean;
  loadingReview: boolean;
  errorSBC: string | null;
  errorBOQ: string | null;
  errorReview: string | null;
  onRunAllSupport: () => void;
  onRegenerateSBC: () => void;
  onRegenerateBOQ: () => void;
  onRegenerateReview: () => void;
  onExportDXF: () => void;
  onPrintPDF: () => void;
}

export const SupportAgentsPanel: React.FC<SupportAgentsPanelProps> = ({
  sbcReport,
  boqReport,
  finalReview,
  loadingSBC,
  loadingBOQ,
  loadingReview,
  errorSBC,
  errorBOQ,
  errorReview,
  onRunAllSupport,
  onRegenerateSBC,
  onRegenerateBOQ,
  onRegenerateReview,
  onExportDXF,
  onPrintPDF,
}) => {
  const statusChip = (s: 'pass_preliminary' | 'review_needed' | 'potential_issue') => {
    if (s === 'pass_preliminary') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold whitespace-nowrap">
          سليم أولياً
        </span>
      );
    }
    if (s === 'review_needed') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-bold whitespace-nowrap">
          يتطلب مراجعة مهندس
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/35 text-red-300 text-[10px] font-bold whitespace-nowrap">
        ملاحظة / تعارض محتمل
      </span>
    );
  };

  const severityBadge = (sev: 'high' | 'medium' | 'low') => {
    if (sev === 'high') {
      return 'bg-red-950/40 border-red-500/40 text-red-200';
    }
    if (sev === 'medium') {
      return 'bg-amber-950/35 border-amber-500/40 text-amber-200';
    }
    return 'bg-blue-950/35 border-blue-500/35 text-blue-200';
  };

  const anyLoading = loadingSBC || loadingBOQ || loadingReview;

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-black">
              5
            </span>
            <h3 className="text-base sm:text-xl font-bold text-[#F8F9FF]">
              الوكلاء الداعمون: امتثال SBC الأولي · الكميات (3 فئات) · المراجعة النهائية
            </h3>
          </div>
          <p className="text-xs text-[#B0B8D4] mt-0.5">
            يمكنك إعادة توليد أي وكيل داعم بشكل مستقل دون إعادة تشغيل الجلسة كاملة.
          </p>
        </div>

        <button
          type="button"
          disabled={anyLoading}
          onClick={onRunAllSupport}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 text-xs font-black cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${anyLoading ? 'animate-spin' : ''}`} />
          <span>تشغيل / تحديث الوكلاء الداعمين</span>
        </button>
      </div>

      <ConceptDisclaimerBanner />

      {/* 1) SBC Compliance Agent */}
      <div className="bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h4 className="text-sm sm:text-base font-black text-[#F8F9FF]">
              وكيل امتثال SBC — ملاحظات أولية مرقّمة (بدون ادعاء اعتماد رسمي)
            </h4>
            {sbcReport && <AgentSourceBadge source={sbcReport.source} />}
          </div>
          <button
            type="button"
            disabled={loadingSBC}
            onClick={onRegenerateSBC}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] border border-[#1E293B] text-xs font-bold text-[#CBD5E1] cursor-pointer disabled:opacity-50"
          >
            {loadingSBC ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />}
            <span>إعادة فحص SBC</span>
          </button>
        </div>

        {errorSBC && (
          <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs">{errorSBC}</div>
        )}

        {sbcReport ? (
          <div className="space-y-3">
            <p className="text-xs text-[#CBD5E1] bg-[#0A0F1C] border border-[#1E293B] rounded-xl p-3">
              {sbcReport.overallSummary}
            </p>
            <div className="overflow-x-auto rounded-xl border border-[#1E293B]">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="bg-[#0A0F1C] text-[#94A3B8]">
                  <tr>
                    <th className="p-2.5 font-bold">#</th>
                    <th className="p-2.5 font-bold">البند والمرجع</th>
                    <th className="p-2.5 font-bold">المطلوب بالموجز</th>
                    <th className="p-2.5 font-bold">القيمة في المخطط</th>
                    <th className="p-2.5 font-bold text-center">الحالة الأولية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {sbcReport.findings.map((f) => (
                    <tr key={f.number} className="hover:bg-[#0A0F1C]/60">
                      <td className="p-2.5 font-mono font-bold text-[#F59E0B]">{f.number}</td>
                      <td className="p-2.5">
                        <div className="font-bold text-[#F8F9FF]">{f.category}</div>
                        <div className="text-[10px] text-[#94A3B8] font-mono">{f.codeRef}</div>
                        <div className="text-[10px] text-[#CBD5E1] mt-0.5">{f.note}</div>
                      </td>
                      <td className="p-2.5 text-[#CBD5E1]">{f.requirement}</td>
                      <td className="p-2.5 font-mono text-[#F8F9FF]">{f.actualValue}</td>
                      <td className="p-2.5 text-center">{statusChip(f.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#94A3B8] py-4 text-center">
            {loadingSBC ? 'جاري فحص المخطط المختار مقابل قيود الموجز...' : 'اضغط «إعادة فحص SBC» لتشغيل هذا الوكيل.'}
          </div>
        )}
      </div>

      {/* 2) 3-Tier BOQ Agent */}
      <div className="bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-2 flex-wrap">
            <Calculator className="w-5 h-5 text-[#60A5FA]" />
            <h4 className="text-sm sm:text-base font-black text-[#F8F9FF]">
              وكيل الكميات (BOQ تقريبي) — 3 فئات سعرية (اقتصادي / متوسط / فاخر)
            </h4>
            {boqReport && <AgentSourceBadge source={boqReport.source} />}
          </div>
          <button
            type="button"
            disabled={loadingBOQ}
            onClick={onRegenerateBOQ}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] border border-[#1E293B] text-xs font-bold text-[#CBD5E1] cursor-pointer disabled:opacity-50"
          >
            {loadingBOQ ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-[#60A5FA]" />}
            <span>إعادة تسعير BOQ</span>
          </button>
        </div>

        {errorBOQ && (
          <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs">{errorBOQ}</div>
        )}

        {boqReport ? (
          <div className="space-y-4">
            {/* 3 Tier Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['economical', 'medium', 'luxury'] as const).map((tierKey) => {
                const t = boqReport.tiers[tierKey];
                const accent =
                  tierKey === 'economical'
                    ? 'border-slate-500/40 text-slate-200'
                    : tierKey === 'medium'
                    ? 'border-[#3B82F6]/50 text-[#93C5FD]'
                    : 'border-[#F59E0B]/50 text-[#FDE68A]';
                return (
                  <div key={tierKey} className={`p-3.5 rounded-xl bg-[#0A0F1C] border ${accent} space-y-1.5`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black">الفئة: {t.labelArabic}</span>
                      <span className="text-[10px] font-mono text-[#94A3B8]">
                        {t.costPerM2WithVAT.toLocaleString('ar-SA')} ر.س/م²
                      </span>
                    </div>
                    <div className="text-lg font-black font-mono text-[#F8F9FF]">
                      {t.totalWithVAT.toLocaleString('ar-SA')} <span className="text-xs">ر.س</span>
                    </div>
                    <div className="text-[10px] text-[#94A3B8]">
                      قبل الضريبة: {t.subtotalBeforeVAT.toLocaleString('ar-SA')} · ضريبة 15%: {t.vatAmount15.toLocaleString('ar-SA')}
                    </div>
                    <p className="text-[10px] text-[#CBD5E1] pt-1">{t.specHighlight}</p>
                  </div>
                );
              })}
            </div>

            {/* 3-Tier Line Items Table */}
            <div className="overflow-x-auto rounded-xl border border-[#1E293B]">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="bg-[#0A0F1C] text-[#94A3B8]">
                  <tr>
                    <th className="p-2.5 font-bold">#</th>
                    <th className="p-2.5 font-bold">البند</th>
                    <th className="p-2.5 font-bold text-center">الكمية</th>
                    <th className="p-2.5 font-bold text-left">اقتصادي (ر.س)</th>
                    <th className="p-2.5 font-bold text-left">متوسط (ر.س)</th>
                    <th className="p-2.5 font-bold text-left">فاخر (ر.س)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {boqReport.items.map((it) => (
                    <tr key={it.id} className="hover:bg-[#0A0F1C]/60">
                      <td className="p-2.5 font-mono text-[#F59E0B]">{it.itemNumber}</td>
                      <td className="p-2.5">
                        <div className="font-bold text-[#F8F9FF]">{it.name}</div>
                        <div className="text-[10px] text-[#94A3B8]">
                          {it.category} {it.sbcRef ? `· ${it.sbcRef}` : ''}
                        </div>
                      </td>
                      <td className="p-2.5 text-center font-mono text-[#CBD5E1]">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="p-2.5 text-left font-mono text-slate-200">
                        {it.economicalTotalSAR.toLocaleString('ar-SA')}
                      </td>
                      <td className="p-2.5 text-left font-mono text-[#93C5FD]">
                        {it.mediumTotalSAR.toLocaleString('ar-SA')}
                      </td>
                      <td className="p-2.5 text-left font-mono text-[#FDE68A]">
                        {it.luxuryTotalSAR.toLocaleString('ar-SA')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#94A3B8] py-4 text-center">
            {loadingBOQ ? 'جاري احتساب الكميات للثلاث فئات...' : 'اضغط «إعادة تسعير BOQ» لتشغيل هذا الوكيل.'}
          </div>
        )}
      </div>

      {/* 3) Final Review Agent (Pre-export Gate) */}
      <div className="bg-[#131A2A] rounded-2xl border border-[#F59E0B]/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
          <div className="flex items-center gap-2 flex-wrap">
            <ClipboardCheck className="w-5 h-5 text-[#F59E0B]" />
            <h4 className="text-sm sm:text-base font-black text-[#F8F9FF]">
              وكيل المراجعة النهائية — كشف التناقضات قبل التصدير
            </h4>
            {finalReview && <AgentSourceBadge source={finalReview.source} />}
          </div>
          <button
            type="button"
            disabled={loadingReview}
            onClick={onRegenerateReview}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] border border-[#1E293B] text-xs font-bold text-[#CBD5E1] cursor-pointer disabled:opacity-50"
          >
            {loadingReview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-[#F59E0B]" />}
            <span>إعادة المراجعة النهائية</span>
          </button>
        </div>

        {errorReview && (
          <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 text-xs">{errorReview}</div>
        )}

        {finalReview ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0A0F1C] border border-[#1E293B]">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-[#F8F9FF] flex items-center gap-1.5">
                  {finalReview.readyForConceptExport ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-red-400" />
                  )}
                  <span>{finalReview.executiveSummary}</span>
                </div>
              </div>
              <div className="px-3 py-1 rounded-xl bg-[#131A2A] border border-[#1E293B] font-mono text-xs font-black text-[#F59E0B] shrink-0">
                الاتساق: {finalReview.consistencyScore}%
              </div>
            </div>

            {/* Warnings list */}
            <div className="space-y-2">
              {finalReview.warnings.map((w) => (
                <div key={w.id} className={`p-3 rounded-xl border text-xs space-y-1 ${severityBadge(w.severity)}`}>
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{w.title}</span>
                  </div>
                  <p className="opacity-90 leading-relaxed">{w.detail}</p>
                  <p className="text-[11px] font-semibold">التوصية: {w.recommendation}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#94A3B8] py-4 text-center">
            {loadingReview ? 'جاري مقارنة المخطط والواجهة وجدول الكميات...' : 'اضغط «إعادة المراجعة النهائية» لتشغيل فحص التناقضات.'}
          </div>
        )}

        {/* Export Gate Bar */}
        <div className="pt-4 border-t border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#B0B8D4] flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-[#F59E0B]" />
            <span>جميع المستندات المصدَّرة تحمل عبارة: «مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص»</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportDXF}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير DXF</span>
            </button>
            <button
              type="button"
              onClick={onPrintPDF}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 text-xs font-black cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>تصدير تقرير PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
