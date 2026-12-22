import React, { useState } from 'react';
import { BOQSummary, BlueprintOption, LandDocumentData } from '../types';
import { 
  Calculator, 
  Printer, 
  Search, 
  Filter, 
  FileSpreadsheet, 
  Percent, 
  CheckCircle2, 
  ShieldCheck, 
  Layers, 
  Building2, 
  DollarSign, 
  HelpCircle,
  Download,
  Info,
  FileText,
  Check
} from 'lucide-react';
import {
  printBOQDocument,
  exportBOQToCSV,
  downloadBOQHTMLReport,
} from '../utils/boqExportUtils';

interface BOQDetailViewProps {
  boq: BOQSummary;
  activeBlueprint: BlueprintOption;
  landData: LandDocumentData;
  onPrint?: () => void;
}

export const BOQDetailView: React.FC<BOQDetailViewProps> = ({
  boq,
  activeBlueprint,
  landData,
  onPrint,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const categories: string[] = Array.from(new Set(boq.items.map((i) => i.category)));

  const filteredItems = boq.items.filter((item) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch = 
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.specifications.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.sbcCodeReference && item.sbcCodeReference.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handlePrint = () => {
    try {
      printBOQDocument(boq, activeBlueprint, landData);
      showToast('🖨️ جاري فتح نافذة الطباعة / حفظ PDF لجدول الكميات...');
    } catch (e) {
      if (onPrint) {
        onPrint();
      } else {
        window.print();
      }
    }
  };

  const handleExportCSV = () => {
    exportBOQToCSV(boq, activeBlueprint, landData);
    showToast('📊 تم تصدير جدول الكميات بصيغة Excel (CSV) بنجاح');
  };

  const handleDownloadHTML = () => {
    downloadBOQHTMLReport(boq, activeBlueprint, landData);
    showToast('📄 تم تنزيل وثيقة جدول الكميات HTML المستقلة');
  };

  return (
    <div id="boq-detailed-section" className="w-full bg-white rounded-2xl border border-gray-200 p-5 sm:p-7 shadow-xs text-gray-800 report-container mb-8">
      
      {/* Mandatory Conceptual Draft Disclaimer */}
      <div className="mb-4 p-2.5 rounded-xl bg-amber-50 border border-amber-400 text-amber-900 text-xs font-bold text-center">
        مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص
      </div>

      {/* Top Banner with Title and VAT Badges */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-6 border-b-2 border-blue-600/30">
        
        <div className="flex items-center gap-3.5">
          <div className="w-13 h-13 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20 shrink-0">
            <Calculator className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-700 tracking-wider">
                المملكة العربية السعودية — إطار كود البناء السعودي (SBC)
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                أسعار تقريبية استرشادية
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-gray-900">
              جدول الكميات والمواصفات الفنية التقريبي (BOQ)
            </h2>
            <p className="text-xs text-gray-500">
              مقايسة تقديرية أولية مع احتساب ضريبة القيمة المضافة (15% VAT) — ليست عرض سعر نهائي
            </p>
          </div>
        </div>

        {/* VAT & Financial Summary Badges */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-left min-w-[130px]">
            <div className="text-[10px] text-blue-700 font-bold">قبل الضريبة:</div>
            <div className="text-sm font-black font-mono text-blue-950">
              {boq.subtotalBeforeVATSAR.toLocaleString('ar-SA')} <span className="text-[10px]">ر.س</span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-left min-w-[130px]">
            <div className="text-[10px] text-amber-700 font-bold">ضريبة (15% VAT):</div>
            <div className="text-sm font-black font-mono text-amber-900">
              {boq.vatAmountSAR.toLocaleString('ar-SA')} <span className="text-[10px]">ر.س</span>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-emerald-600 text-white text-left min-w-[150px] shadow-sm">
            <div className="text-[10px] text-emerald-100 font-bold">الإجمالي شامل الضريبة:</div>
            <div className="text-base font-black font-mono text-white">
              {boq.totalWithVATSAR.toLocaleString('ar-SA')} <span className="text-[10px]">ر.س</span>
            </div>
          </div>
        </div>

      </div>

      {/* Blueprint Info Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5 p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs">
        <div>
          <span className="text-gray-500 block text-[11px]">الفئة السعرية / الخيار:</span>
          <strong className="text-gray-900">
            {activeBlueprint.tierLabelArabic || activeBlueprint.title.split(':')[1] || activeBlueprint.title}
          </strong>
        </div>
        <div>
          <span className="text-gray-500 block text-[11px]">المساحة المبنية الإجمالية (BUA):</span>
          <strong className="text-blue-700 font-mono">{activeBlueprint.builtUpAreaTotal} م²</strong>
        </div>
        <div>
          <span className="text-gray-500 block text-[11px]">مسقط الدور الأرضي:</span>
          <strong className="text-gray-900 font-mono">
            {activeBlueprint.groundFloorFootprint} م² ({activeBlueprint.actualCoveragePercentage}%)
          </strong>
        </div>
        <div>
          <span className="text-gray-500 block text-[11px]">متوسط سعر المتر المربع:</span>
          <strong className="text-emerald-700 font-mono">
            {Math.round(boq.subtotalBeforeVATSAR / Math.max(1, activeBlueprint.builtUpAreaTotal))} ر.س / م²
          </strong>
        </div>
      </div>

      {activeBlueprint.tierTechnicalSummary && (
        <div className="mb-5 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs">
          <div className="font-bold text-blue-900 mb-1">
            المواصفات الفنية المعتمدة لهذه الفئة ({activeBlueprint.tierLabelArabic || activeBlueprint.id}):
          </div>
          <p className="text-gray-700 leading-relaxed">{activeBlueprint.tierTechnicalSummary}</p>
        </div>
      )}

      {/* Category Breakdown Progress Bar */}
      <div className="mb-6 p-4 rounded-xl bg-gray-50 border border-gray-200">
        <div className="flex items-center justify-between text-xs font-bold text-gray-800 mb-2.5">
          <span className="flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-blue-600" />
            <span>توزيع التكلفة التقديرية حسب التخصصات والأعمال:</span>
          </span>
          <span className="text-gray-500 font-normal text-[11px]">
            المجموع قبل الضريبة: {boq.subtotalBeforeVATSAR.toLocaleString('ar-SA')} ر.س
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {boq.breakdownByCategory.map((cat, idx) => (
            <div key={idx} className="p-2 rounded-lg bg-white border border-gray-200 text-xs">
              <div className="text-[10px] text-gray-500 truncate" title={cat.category}>
                {cat.category.split('. ')[1] || cat.category}
              </div>
              <div className="text-xs font-bold font-mono text-gray-900 mt-0.5">
                {(cat.subtotalSAR / 1000).toFixed(0)} ألف ر.س
              </div>
              <div className="text-[10px] text-blue-600 font-bold font-mono">
                {cat.percentage}%
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Controls Bar (Filter, Search, and Print) - hidden when printing */}
      <div className="no-print flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 mb-4">
        
        {/* Category Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer text-xs ${
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
            }`}
          >
            جميع البنود ({boq.items.length})
          </button>

          {categories.map((c, i) => (
            <button
              key={i}
              onClick={() => setSelectedCategory(c)}
              className={`px-2.5 py-1.5 rounded-lg font-bold transition cursor-pointer text-xs whitespace-nowrap ${
                selectedCategory === c
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
              }`}
            >
              {c.split('. ')[1] || c}
            </button>
          ))}
        </div>

        {/* Search & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px] md:w-52">
            <Search className="w-4 h-4 text-gray-400 absolute right-2.5 top-2.5" />
            <input
              type="text"
              placeholder="بحث في البنود والمواصفات..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-3 pr-8 py-1.5 rounded-lg border border-gray-300 text-xs focus:outline-hidden focus:border-blue-500"
            />
          </div>

          {/* 1. Direct Print / PDF */}
          <button
            id="btn-print-boq"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shrink-0 cursor-pointer shadow-xs"
            title="طباعة جدول الكميات كتقرير رسمي مستقل أو حفظه بصيغة PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة الجدول (PDF)</span>
          </button>

          {/* 2. Export Excel (CSV) */}
          <button
            id="btn-export-boq-csv"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shrink-0 cursor-pointer shadow-xs"
            title="تصدير جدول الكميات إلى ملف Excel (CSV معرب) مع كافة الأسعار والبنود"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>تصدير Excel (CSV)</span>
          </button>

          {/* 3. Download HTML Report */}
          <button
            id="btn-download-boq-html"
            onClick={handleDownloadHTML}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 text-xs font-bold transition shrink-0 cursor-pointer"
            title="تنزيل وثيقة جدول الكميات كملف HTML مستقل يمكن فتحه وطباعته من أي جهاز"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            <span>تقرير HTML</span>
          </button>
        </div>

      </div>

      {/* Action Feedback Toast */}
      {toastMessage && (
        <div className="no-print mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between shadow-sm animate-fade-in">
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

      {/* Main BOQ Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-right border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-gray-300 bg-gray-100 text-gray-800">
              <th className="p-3 font-bold text-center w-12">#</th>
              <th className="p-3 font-bold w-1/3">اسم البند والمواصفات الفنية (مطابقة SBC)</th>
              <th className="p-3 font-bold text-center">الوحدة</th>
              <th className="p-3 font-bold text-center">الكمية</th>
              <th className="p-3 font-bold text-center">السعر الإفرادي (ر.س)</th>
              <th className="p-3 font-bold text-left pl-4">السعر الإجمالي (ر.س)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredItems.map((item, idx) => (
              <tr key={item.id} className="hover:bg-blue-50/40 transition">
                
                {/* Item Number */}
                <td className="p-3 font-mono font-bold text-gray-500 text-center bg-gray-50/50">
                  {item.itemNumber}
                </td>

                {/* Name & Technical Specifications */}
                <td className="p-3">
                  <div className="font-bold text-gray-900 text-xs mb-1">
                    {item.name}
                  </div>
                  <p className="text-[11px] text-gray-600 leading-relaxed">
                    {item.specifications}
                  </p>
                  {item.sbcCodeReference && (
                    <span className="inline-block mt-1 text-[10px] font-mono px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold">
                      {item.sbcCodeReference}
                    </span>
                  )}
                </td>

                {/* Unit */}
                <td className="p-3 text-center font-bold text-gray-700">
                  <span className="px-2 py-1 rounded bg-gray-100 text-gray-800 text-[11px]">
                    {item.unit}
                  </span>
                </td>

                {/* Quantity */}
                <td className="p-3 text-center font-mono font-bold text-gray-900">
                  {item.quantity.toLocaleString('ar-SA')}
                </td>

                {/* Unit Price */}
                <td className="p-3 text-center font-mono text-gray-700">
                  {item.unitPriceSAR.toLocaleString('ar-SA')}
                </td>

                {/* Total Price for item */}
                <td className="p-3 text-left pl-4 font-mono font-bold text-blue-900">
                  {item.totalPriceSAR.toLocaleString('ar-SA')}
                </td>

              </tr>
            ))}
          </tbody>

          {/* Grand Totals and VAT Breakdown Footer */}
          <tfoot className="border-t-2 border-gray-300 bg-gray-50 text-xs">
            
            {/* Subtotal */}
            <tr className="border-b border-gray-200">
              <td colSpan={4} className="p-3 font-bold text-gray-700 text-left pr-4">
                المبلغ الإجمالي قبل ضريبة القيمة المضافة (Subtotal before VAT):
              </td>
              <td colSpan={2} className="p-3 text-left pl-4 font-mono font-black text-gray-900 text-sm">
                {boq.subtotalBeforeVATSAR.toLocaleString('ar-SA')} ر.س
              </td>
            </tr>

            {/* VAT 15% */}
            <tr className="border-b border-gray-200 bg-amber-50/50">
              <td colSpan={4} className="p-3 font-bold text-amber-900 text-left pr-4">
                قيمة ضريبة القيمة المضافة (15% VAT - هيئة الزكاة والضريبة والجمارك):
              </td>
              <td colSpan={2} className="p-3 text-left pl-4 font-mono font-black text-amber-900 text-sm">
                + {boq.vatAmountSAR.toLocaleString('ar-SA')} ر.س
              </td>
            </tr>

            {/* Grand Total */}
            <tr className="bg-blue-600 text-white">
              <td colSpan={4} className="p-4 font-black text-sm text-left pr-4">
                المجموع النهائي الإجمالي شامل ضريبة القيمة المضافة 15% (Grand Total):
              </td>
              <td colSpan={2} className="p-4 text-left pl-4 font-mono font-black text-white text-base sm:text-lg">
                {boq.totalWithVATSAR.toLocaleString('ar-SA')} ر.س
              </td>
            </tr>

          </tfoot>
        </table>
      </div>

      {/* Cost Notes & Terms */}
      <div className="mt-5 p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs">
        <div className="font-bold text-gray-900 flex items-center gap-1.5 mb-2">
          <Info className="w-4 h-4 text-blue-600" />
          <span>ملاحظات فنية واعتمادات جدول الكميات:</span>
        </div>
        <ul className="space-y-1 text-[11px] text-gray-600">
          {boq.costNotes.map((note, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </div>

    </div>
  );
};
