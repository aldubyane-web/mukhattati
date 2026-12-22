import React, { useState, useRef } from 'react';
import {
  FileText,
  CheckCircle2,
  Building,
  Sparkles,
  Compass,
  AlertCircle,
  FileCheck,
  ArrowRight,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { SAMPLE_PRESETS } from '../utils/sbcRulesEngine';
import { convertPdfFileToImages, MAX_PDF_PAGES } from '../utils/pdfToImages';

interface DocumentUploaderProps {
  onAnalyze: (payload: {
    files?: { data: string; mimeType: string; name: string }[];
    presetKey?: string;
    manualData?: any;
  }) => void;
  isLoading: boolean;
  onOpenManualEditor: () => void;
  analysisError?: string | null;
  clarificationRequest?: { missingFields: string[]; message: string } | null;
  onDismissFeedback?: () => void;
}

function inferMimeType(file: File): string {
  const raw = (file.type || '').toLowerCase().trim();
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || raw === 'application/x-pdf' || raw === 'application/acrobat') {
    return 'application/pdf';
  }
  if (raw && raw !== 'application/octet-stream' && raw !== 'binary/octet-stream') {
    return raw;
  }
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export const DocumentUploader: React.FC<DocumentUploaderProps> = ({
  onAnalyze,
  isLoading,
  onOpenManualEditor,
  analysisError,
  clarificationRequest,
  onDismissFeedback,
}) => {
  const [qararFiles, setQararFiles] = useState<{ data: string; mimeType: string; name: string }[]>([]);
  const [licenseFiles, setLicenseFiles] = useState<{ data: string; mimeType: string; name: string }[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [isConvertingPdf, setIsConvertingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string[]>([]);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const fileInputRefQarar = useRef<HTMLInputElement>(null);
  const fileInputRefLicense = useRef<HTMLInputElement>(null);

  const readFiles = async (fileList: FileList, type: 'qarar' | 'license') => {
    const incoming = Array.from(fileList);
    setPdfError(null);

    for (const file of incoming) {
      const mime = inferMimeType(file);
      if (mime === 'application/pdf') {
        setIsConvertingPdf(true);
        try {
          const result = await convertPdfFileToImages(file, MAX_PDF_PAGES);
          if (type === 'qarar') {
            setQararFiles((prev) => [...prev, ...result.images]);
          } else {
            setLicenseFiles((prev) => [...prev, ...result.images]);
          }
          if (result.truncated) {
            setPdfNotice((prev) => [
              ...prev,
              `الملف «${file.name}» يحتوي على ${result.totalPages} صفحة — تم تحويل وإرسال أول ${MAX_PDF_PAGES} صفحات فقط كصور.`,
            ]);
          }
          setSelectedPreset(null);
          onDismissFeedback?.();
        } catch (err: any) {
          const rawMsg = err?.message || String(err);
          setPdfError(`تعذر تحويل ملف PDF «${file.name}» إلى صور داخل المتصفح — ${rawMsg}`);
        } finally {
          setIsConvertingPdf(false);
        }
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = reader.result as string;
          const fileObj = { data: base64, mimeType: mime, name: file.name };
          if (type === 'qarar') {
            setQararFiles((prev) => [...prev, fileObj]);
          } else {
            setLicenseFiles((prev) => [...prev, fileObj]);
          }
          setSelectedPreset(null);
          onDismissFeedback?.();
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: 'qarar' | 'license') => {
    if (e.target.files && e.target.files.length > 0) {
      readFiles(e.target.files, type);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent, type: 'qarar' | 'license') => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      readFiles(e.dataTransfer.files, type);
    }
  };

  const handleStartAnalysis = () => {
    const combinedFiles = [...qararFiles, ...licenseFiles];
    if (combinedFiles.length > 0) {
      onAnalyze({ files: combinedFiles });
    } else if (selectedPreset) {
      onAnalyze({ presetKey: selectedPreset });
    } else {
      onAnalyze({ presetKey: 'residential_riyadh' });
    }
  };

  const handlePresetSelect = (key: string) => {
    setSelectedPreset(key);
    setQararFiles([]);
    setLicenseFiles([]);
    setPdfNotice([]);
    setPdfError(null);
    onDismissFeedback?.();
    onAnalyze({ presetKey: key });
  };

  return (
    <div className="w-full bg-[#131A2A] rounded-2xl border border-[#1E293B] shadow-md p-5 sm:p-6 text-[#F8F9FF]">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#1E293B]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-bold shadow-xs">
              1
            </span>
            <h2 className="text-base sm:text-lg font-bold text-[#F8F9FF]">
              رفع المستندات والبيانات المساحية
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#B0B8D4]">
            ارفع ملف القرار المساحي أو رخصة البناء (صور PNG/JPG أو ملفات PDF) لتحليله بالذكاء الاصطناعي وتوليد المخططات وجدول الكميات.
          </p>
        </div>

        <button
          id="btn-open-manual-editor"
          onClick={onOpenManualEditor}
          className="self-start sm:self-auto text-xs px-3.5 py-2 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] text-[#F59E0B] font-semibold border border-[#F59E0B]/30 transition flex items-center gap-1.5 cursor-pointer shadow-sm"
        >
          <Compass className="w-3.5 h-3.5 text-[#F59E0B]" />
          <span>إدخال يدوي / تعديل الأبعاد</span>
        </button>
      </div>

      {/* Upload Dropzones */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-5">
        {/* Qarar Masahi Box */}
        <div
          id="dropzone-qarar"
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => handleDrop(e, 'qarar')}
          onClick={() => fileInputRefQarar.current?.click()}
          className={`relative cursor-pointer rounded-xl border-2 border-dashed p-5 transition-all text-center flex flex-col items-center justify-center min-h-[155px] ${
            qararFiles.length > 0
              ? 'border-[#F59E0B] bg-[#F59E0B]/10'
              : dragActive
              ? 'border-[#F59E0B] bg-[#0A0F1C]/90'
              : 'border-[#1E293B] hover:border-[#F59E0B]/60 bg-[#0A0F1C] hover:bg-[#0A0F1C]/80'
          }`}
        >
          <input
            ref={fileInputRefQarar}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => handleFileChange(e, 'qarar')}
          />

          {qararFiles.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setQararFiles([]);
                if (licenseFiles.length === 0) setPdfNotice([]);
              }}
              className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-[#0A0F1C]/90 text-red-400 hover:bg-red-500/20 border border-[#1E293B] cursor-pointer"
              title="حذف الملفات المرفقة"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="w-11 h-11 rounded-xl bg-[#131A2A] text-[#F59E0B] border border-[#1E293B] flex items-center justify-center mb-2.5">
            {qararFiles.length > 0 ? <FileCheck className="w-6 h-6 text-[#F59E0B]" /> : <FileText className="w-6 h-6" />}
          </div>

          <h3 className="text-sm font-bold text-[#F8F9FF] mb-1 flex items-center gap-1.5">
            القرار المساحي (المعتمد)
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#F59E0B] font-bold border border-[#F59E0B]/30">
              مستحسن
            </span>
          </h3>

          {qararFiles.length > 0 ? (
            <div className="mt-1.5 text-xs text-[#F59E0B] font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>تم إرفاق: {qararFiles.map((f) => f.name).join('، ')}</span>
            </div>
          ) : (
            <p className="text-xs text-[#B0B8D4]">
              صورة PNG/JPG أو PDF يوضح مساحة الأرض، الأبعاد، والحدود والشوارع
            </p>
          )}

          <span className="mt-2.5 text-[11px] text-[#B0B8D4] font-medium bg-[#131A2A] border border-[#1E293B] px-3 py-1 rounded-md shadow-xs">
            اسحب الملف هنا أو انقر للتصفح
          </span>
        </div>

        {/* Building License Box */}
        <div
          id="dropzone-license"
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => handleDrop(e, 'license')}
          onClick={() => fileInputRefLicense.current?.click()}
          className={`relative cursor-pointer rounded-xl border-2 border-dashed p-5 transition-all text-center flex flex-col items-center justify-center min-h-[155px] ${
            licenseFiles.length > 0
              ? 'border-[#3B82F6] bg-[#3B82F6]/10'
              : 'border-[#1E293B] hover:border-[#3B82F6]/60 bg-[#0A0F1C] hover:bg-[#0A0F1C]/80'
          }`}
        >
          <input
            ref={fileInputRefLicense}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => handleFileChange(e, 'license')}
          />

          {licenseFiles.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLicenseFiles([]);
                if (qararFiles.length === 0) setPdfNotice([]);
              }}
              className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-[#0A0F1C]/90 text-red-400 hover:bg-red-500/20 border border-[#1E293B] cursor-pointer"
              title="حذف الملفات المرفقة"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="w-11 h-11 rounded-xl bg-[#131A2A] text-[#3B82F6] border border-[#1E293B] flex items-center justify-center mb-2.5">
            {licenseFiles.length > 0 ? <FileCheck className="w-6 h-6 text-[#3B82F6]" /> : <Building className="w-6 h-6" />}
          </div>

          <h3 className="text-sm font-bold text-[#F8F9FF] mb-1 flex items-center gap-1.5">
            رخصة البناء / الاشتراطات البلدية
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#3B82F6]/20 text-[#3B82F6] font-bold border border-[#3B82F6]/30">
              اختياري
            </span>
          </h3>

          {licenseFiles.length > 0 ? (
            <div className="mt-1.5 text-xs text-[#3B82F6] font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>تم إرفاق: {licenseFiles.map((f) => f.name).join('، ')}</span>
            </div>
          ) : (
            <p className="text-xs text-[#B0B8D4]">
              ملف PDF أو صورة لبيانات الرخصة الرسمية، نسب البناء، وعدد الأدوار
            </p>
          )}

          <span className="mt-2.5 text-[11px] text-[#B0B8D4] font-medium bg-[#131A2A] border border-[#1E293B] px-3 py-1 rounded-md shadow-xs">
            اسحب الملف هنا أو انقر للتصفح
          </span>
        </div>
      </div>

      {/* PDF conversion status / truncation notice / conversion error */}
      {isConvertingPdf && (
        <div className="mt-3 p-3 rounded-xl bg-[#0A0F1C] border border-[#3B82F6]/40 text-xs text-[#93C5FD] flex items-center gap-2 font-bold">
          <div className="w-4 h-4 border-2 border-[#3B82F6]/30 border-t-[#3B82F6] rounded-full animate-spin shrink-0" />
          <span>جاري تحويل صفحات ملف PDF إلى صور عالية الوضوح داخل المتصفح...</span>
        </div>
      )}

      {pdfNotice.length > 0 && !isConvertingPdf && (
        <div className="mt-3 p-3 rounded-xl bg-amber-950/35 border border-[#F59E0B]/45 text-xs text-[#FDE68A] space-y-1">
          {pdfNotice.map((msg, i) => (
            <div key={i} className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <span>{msg}</span>
            </div>
          ))}
        </div>
      )}

      {pdfError && !isConvertingPdf && (
        <div className="mt-3 p-3 rounded-xl bg-red-950/40 border border-red-500/50 text-xs text-red-100 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="break-words">{pdfError}</span>
        </div>
      )}

      {/* Action CTA Button when files are attached */}
      {(qararFiles.length > 0 || licenseFiles.length > 0) && (
        <div className="mt-4 flex justify-center">
          <button
            id="btn-analyze-attached-files"
            onClick={handleStartAnalysis}
            disabled={isLoading || isConvertingPdf}
            className="w-full sm:w-auto px-8 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 font-bold text-xs sm:text-sm shadow-md shadow-[#F59E0B]/25 flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                <span>جاري قراءة المستند واستخراج البيانات حرفياً...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>قراءة المستند حرفياً ومراجعة البيانات قبل الرسم</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Real-time Loading Steps Feedback */}
      {isLoading && (
        <div className="mt-5 p-4 rounded-xl bg-[#0A0F1C] border border-[#F59E0B]/40 text-xs">
          <div className="flex items-center gap-2 mb-3 text-[#F59E0B] font-bold">
            <div className="w-4 h-4 border-2 border-[#F59E0B]/30 border-t-[#F59E0B] rounded-full animate-spin" />
            <span>جاري قراءة القرار المساحي / رخصة البناء واستخراج الجداول حرفياً...</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[#B0B8D4]">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>1. استخراج الحدود والأطوال والمساحات حرفياً</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>2. استخراج جدول مكونات البناء والوحدات</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>3. تجهيز جدول المراجعة والتأكيد قبل الرسم</span>
            </div>
          </div>
        </div>
      )}

      {/* Clarification Prompt when document is blurry or missing critical dimensions */}
      {clarificationRequest && !isLoading && (
        <div className="mt-5 p-4 rounded-xl bg-amber-950/40 border border-[#F59E0B]/60 text-xs space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1.5">
              <h4 className="font-bold text-[#F59E0B] text-sm">
                يرجى توضيح الأبعاد أو البيانات الناقصة في المستند المرفق
              </h4>
              <p className="text-[#F8F9FF] leading-relaxed">{clarificationRequest.message}</p>
              {clarificationRequest.missingFields.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {clarificationRequest.missingFields.map((field, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-md bg-[#0A0F1C] border border-[#F59E0B]/40 text-[#F59E0B] font-semibold text-[11px]"
                    >
                      • {field}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenManualEditor}
              className="px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>إدخال يدوي / تعديل الأبعاد الناقصة</span>
            </button>
          </div>
        </div>
      )}

      {/* Error Alert if Gemini analysis failed */}
      {analysisError && !isLoading && (
        <div className="mt-5 p-4 rounded-xl bg-red-950/40 border border-red-500/50 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <h4 className="font-bold text-red-300 text-sm">تعذر إتمام التحليل الآلي للمستند</h4>
              <p className="text-red-100/90 leading-relaxed whitespace-pre-line break-words">{analysisError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenManualEditor}
            className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] text-[#F59E0B] font-bold border border-[#F59E0B]/40 shrink-0 cursor-pointer"
          >
            إدخال يدوي / تعديل الأبعاد
          </button>
        </div>
      )}

      {/* Preset Quick Selectors */}
      <div className="mt-4 pt-4 border-t border-[#1E293B]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#F59E0B]" />
            <span className="text-xs font-bold text-[#F8F9FF]">
              أو اختر نموذج أرض معتمد للتجربة والمطابقة الفورية:
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(SAMPLE_PRESETS).map(([key, preset]) => {
            const isSelected = selectedPreset === key;
            return (
              <button
                key={key}
                id={`btn-preset-${key}`}
                onClick={() => handlePresetSelect(key)}
                className={`p-3.5 rounded-xl text-right transition-all border flex flex-col justify-between cursor-pointer ${
                  isSelected
                    ? 'bg-[#172033] border-[#F59E0B] ring-2 ring-[#F59E0B]/20 shadow-md'
                    : 'bg-[#0A0F1C] border-[#1E293B] hover:border-[#3B82F6] hover:bg-[#131A2A]'
                }`}
              >
                <div>
                  <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md mb-1.5 bg-[#131A2A] text-[#F59E0B] border border-[#1E293B]">
                    {preset.tag}
                  </span>
                  <div className="text-xs font-bold text-[#F8F9FF] mb-1">{preset.label}</div>
                  <p className="text-[11px] text-[#B0B8D4] line-clamp-2 leading-relaxed">{preset.description}</p>
                </div>
                <div className="mt-2.5 text-[10px] text-[#F59E0B] font-bold flex items-center gap-1">
                  <span>تحميل ومطابقة الكود</span>
                  <ArrowRight className="w-3 h-3 rotate-180" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

