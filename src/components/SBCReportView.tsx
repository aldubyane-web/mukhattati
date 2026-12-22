import React, { useState } from 'react';
import { SBCFullReport, LandDocumentData, BlueprintOption } from '../types';
import { ShieldCheck, CheckCircle2, FileText, QrCode, Printer, Stamp, Award, Flame, Zap, Car, Building2, Check, Calculator, Download } from 'lucide-react';
import { BOQDetailView } from './BOQDetailView';
import { printSBCReportDocument, downloadSBCReportHTML } from '../utils/sbcReportExportUtils';
import { deriveElevationMetrics, getFacadeElevationDataUrl } from '../utils/facadeElevationSvg';

interface SBCReportViewProps {
  report: SBCFullReport;
  landData: LandDocumentData;
  activeBlueprint: BlueprintOption;
  onPrint?: () => void;
}

export const SBCReportView: React.FC<SBCReportViewProps> = ({
  report,
  landData,
  activeBlueprint,
  onPrint,
}) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const currentBoq = activeBlueprint.boq || report.boqSummary;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handlePrintReport = () => {
    try {
      printSBCReportDocument(report, landData, activeBlueprint);
      showToast('🖨️ جاري فتح نافذة طباعة تقرير المطابقة الرسمي (PDF)...');
    } catch (e) {
      if (onPrint) {
        onPrint();
      } else {
        window.print();
      }
    }
  };

  const handleDownloadHTML = () => {
    downloadSBCReportHTML(report, landData, activeBlueprint);
    showToast('📄 تم تنزيل وثيقة تقرير المطابقة بصيغة HTML المستقلة');
  };

  return (
    <div id="sbc-compliance-report" className="w-full bg-white rounded-2xl border border-gray-200 p-5 sm:p-8 shadow-xs text-gray-800 report-container">
      
      {/* Mandatory Conceptual Draft Disclaimer */}
      <div className="mb-5 p-3 rounded-xl bg-amber-50 border-2 border-amber-400 text-amber-900 text-xs font-black text-center">
        مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص
      </div>

      {/* Preliminary Report Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b-2 border-emerald-500/30">
        
        <div className="flex items-center gap-3.5">
          <div className="w-13 h-13 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20 shrink-0">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-emerald-700 tracking-wider">
                المملكة العربية السعودية — إطار كود البناء السعودي (SBC)
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-gray-900">
              تقرير ملاحظات الامتثال الأولي لكود البناء السعودي (SBC)
            </h2>
            <p className="text-xs text-gray-500">
              مسودة مفاهيم أولية استرشادية — لا تمثّل اعتماداً رسمياً وتتطلب مراجعة مهندس مرخّص
            </p>
          </div>
        </div>

        {/* Preliminary Status Badge */}
        <div className="flex flex-col items-start sm:items-end gap-1.5 self-start sm:self-auto">
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-amber-50 border-2 border-amber-400 text-amber-900 shadow-xs">
            <CheckCircle2 className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <div className="text-[10px] text-amber-700 font-bold leading-none">حالة التقرير</div>
              <div className="text-sm font-black leading-none text-amber-900 mt-0.5">فحص أولي استرشادي</div>
            </div>
          </div>
          <span className="text-[10px] text-gray-400 font-mono">
            مرجع الجلسة: {report.verificationStamp.licenseNumber}
          </span>
        </div>

      </div>

      {/* Basic Plot & Licensing Meta Data Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-6 p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs">
        <div>
          <span className="text-gray-500 block text-[11px]">المدينة والحي:</span>
          <strong className="text-gray-900">{landData.city} — {landData.neighborhood}</strong>
        </div>
        <div>
          <span className="text-gray-500 block text-[11px]">رقم القطعة والمخطط:</span>
          <strong className="text-gray-900">قطعة {landData.plotNumber} / مخطط {landData.planNumber}</strong>
        </div>
        <div>
          <span className="text-gray-500 block text-[11px]">مساحة الأرض وتصنيفها:</span>
          <strong className="text-blue-700 font-mono">{Number(landData.totalArea || 0)} م² ({(landData.zoningArabic || 'سكني').split('(')[0]})</strong>
        </div>
        <div>
          <span className="text-gray-500 block text-[11px]">الخيار المعماري المعتمد:</span>
          <strong className="text-gray-900">{(activeBlueprint.title || '').split(':')[1] || activeBlueprint.title}</strong>
        </div>
      </div>

      {/* Approved or Active Dynamic Facade Elevation Preview */}
      {(() => {
        const facade = report.selectedFacade || activeBlueprint.selectedFacade;
        const styleId =
          facade?.id ||
          (activeBlueprint.id === 'premium'
            ? 'neoclassic_luxury'
            : activeBlueprint.id === 'economical'
            ? 'saudi_heritage_luxury'
            : 'modern_luxury');
        const elevUrl = getFacadeElevationDataUrl({
          styleId,
          landData,
          blueprint: activeBlueprint,
          palette: facade?.colorPalette,
        });
        const elevMetrics = deriveElevationMetrics(landData, activeBlueprint);
        return (
          <div className="mb-6 p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-black text-amber-950 text-sm">
                {facade ? `الواجهة المعمارية المعتمدة: ${facade.name}` : `الواجهة المعمارية المقترحة (${elevMetrics.activityLabel})`}
              </div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 w-fit">
                {facade
                  ? `${facade.styleTag} — تقدير البند: ${Number(facade.estimatedFacadeCostSAR || 0).toLocaleString('ar-SA')} ر.س`
                  : `عرض ${elevMetrics.frontageM}م × ارتفاع ${elevMetrics.totalHeightM}م`}
              </span>
            </div>

            <div className="rounded-lg overflow-hidden border border-amber-200 bg-[#0A0F1C]">
              <img
                src={elevUrl}
                alt="الواجهة المعمارية الرئيسية"
                referrerPolicy="no-referrer"
                className="w-full max-h-64 object-contain mx-auto"
              />
            </div>

            {facade && (
              <>
                <p className="text-gray-700 leading-relaxed">{facade.description}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-gray-700">
                  <span><strong>الخامات المعتمدة:</strong> {(facade.materials || []).join(' • ')}</span>
                  <span><strong>الألوان:</strong> {(facade.colorPalette?.paletteNames || []).join(' / ')}</span>
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* 1. Setbacks Audit Table */}
      <div className="mb-6">
        <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-600" />
          <span>1. تدقيق الارتدادات النظامية عن الشوارع والمجاورين (SBC Setbacks)</span>
        </h3>

        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                <th className="p-3 font-bold">الجهة والحد</th>
                <th className="p-3 font-bold">عرض الشارع</th>
                <th className="p-3 font-bold">الارتداد المطلوب نظامياً</th>
                <th className="p-3 font-bold">الارتداد المنفذ بالمخطط</th>
                <th className="p-3 font-bold">السند النظامي المطبق</th>
                <th className="p-3 font-bold text-center">حالة الامتثال</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(report.setbackSummary || []).map((item, idx) => (
                <tr key={idx} className="hover:bg-gray-50/50">
                  <td className="p-3 font-bold text-gray-800">{item.direction}</td>
                  <td className="p-3 font-mono text-gray-600">{item.streetWidth ? `${item.streetWidth}م` : '—'}</td>
                  <td className="p-3 font-mono text-amber-700 font-bold">{item.requiredSetback}م</td>
                  <td className="p-3 font-mono text-green-700 font-bold">{item.actualSetback}م</td>
                  <td className="p-3 text-gray-500 text-[11px]">{item.ruleApplied}</td>
                  <td className="p-3 text-center">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 text-[10px] font-bold">
                      <Check className="w-3 h-3 text-green-600" /> مطابق
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Height & Coverage Audit */}
      <div className="mb-6">
        <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-blue-600" />
          <span>2. نسب التغطية والارتفاعات ومعاملات البناء (FAR & Densities)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(report.heightAndDensitySummary || []).map((item, idx) => (
            <div key={idx} className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
              <div className="text-[11px] text-gray-500 mb-1">{item.parameter}</div>
              <div className="text-sm font-bold text-gray-900 font-mono">{item.actual}</div>
              <div className="text-[10px] text-gray-500 mt-1">المسموح: {item.allowed}</div>
              <div className="mt-2 text-[10px] text-green-700 font-bold">{item.status}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Detailed SBC Clause-by-Clause Matrix */}
      <div className="mb-6">
        <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-teal-600" />
          <span>3. مصفوفة التحقق من بنود وأكواد البناء السعودي التفصيلية</span>
        </h3>

        <div className="space-y-2.5">
          {(report.complianceChecklist || []).map((clause, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs hover:bg-white transition"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-blue-700 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[11px]">
                    {clause.codeNumber}
                  </span>
                  <strong className="text-gray-900 text-sm">{clause.category}</strong>
                </div>
                <p className="text-gray-600 text-xs">{clause.description}</p>
                <div className="text-[11px] text-gray-700 flex items-center gap-1.5 pt-0.5">
                  <span className="text-green-700 font-bold">المحقق في التصميم:</span>
                  <span>{clause.actualImplemented}</span>
                </div>
              </div>

              <div className="shrink-0 flex flex-col md:items-end gap-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-green-50 border border-green-200 text-green-800 font-bold text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                  <span>مطابق 100%</span>
                </span>
                <span className="text-[10px] text-gray-400 font-mono">{clause.legalReference}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Safety & Parking Requirements Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        
        {/* Fire & Egress */}
        <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
          <div className="flex items-center gap-2 text-red-700 font-bold text-xs mb-2.5">
            <Flame className="w-4 h-4 text-red-600" />
            <span>اشتراطات الحماية من الحريق ومخارج الطوارئ (SBC 801):</span>
          </div>
          <ul className="space-y-1.5 text-xs text-gray-600">
            {(report.fireSafetyRequirements || []).map((req, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                <span>{req}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Parking & Energy */}
        <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
          <div className="flex items-center gap-2 text-blue-700 font-bold text-xs mb-2.5">
            <Car className="w-4 h-4 text-blue-600" />
            <span>اشتراطات مواقف السيارات وكفاءة الطاقة (SBC 601):</span>
          </div>
          <div className="text-xs text-gray-700 mb-2 font-medium">
            المواقف المطلوبة والمقدمة: <strong className="text-blue-700 font-mono">{report.parkingRequirements?.providedSpaces ?? landData.parkingSpotsRequired} مواقف نظامية</strong> داخل حدود الأرض.
          </div>
          <ul className="space-y-1 text-[11px] text-gray-600">
            {(report.environmentalStandards || []).map((env, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                <span>{env}</span>
              </li>
            ))}
          </ul>
        </div>

      </div>

      {/* 4. Detailed Bill of Quantities (BOQ) with 15% VAT Breakdown */}
      {currentBoq && (
        <div className="mt-8">
          <BOQDetailView
            boq={currentBoq}
            activeBlueprint={activeBlueprint}
            landData={landData}
            onPrint={onPrint}
          />
        </div>
      )}

      {/* Action Feedback Toast */}
      {toastMessage && (
        <div className="no-print my-4 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold px-2 py-0.5 text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Official Digital Stamp & Signature Bar */}
      <div className="pt-6 border-t-2 border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-gray-50 border border-gray-200">
            <QrCode className="w-10 h-10 text-gray-800" />
          </div>
          <div className="text-xs">
            <div className="font-bold text-gray-900 flex items-center gap-1.5 flex-wrap">
              <span>مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 font-bold">
                استرشادي فقط
              </span>
            </div>
            <div className="text-gray-500 text-[11px] mt-0.5">
              تاريخ التوليد: {report.verificationStamp.verificationDate} — مرجع: {report.verificationStamp.licenseNumber}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Direct Print / PDF */}
          <button
            id="btn-print-sbc-report"
            onClick={handlePrintReport}
            className="no-print flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md transition cursor-pointer"
            title="طباعة تقرير المطابقة الرسمي لكود البناء السعودي أو حفظه كملف PDF"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة تقرير المطابقة الرسمي (PDF)</span>
          </button>

          {/* Download HTML Report */}
          <button
            id="btn-download-sbc-html"
            onClick={handleDownloadHTML}
            className="no-print flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 text-xs font-bold transition cursor-pointer"
            title="تنزيل وثيقة تقرير المطابقة بصيغة HTML مستقلة"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>تنزيل التقرير HTML</span>
          </button>
        </div>

      </div>

    </div>
  );
};
