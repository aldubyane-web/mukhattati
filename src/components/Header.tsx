import React from 'react';
import { Building2, ShieldCheck, Printer, RefreshCw, Layers, Sparkles, FileText, CheckCircle, UserCheck, Calculator } from 'lucide-react';

interface HeaderProps {
  onReset: () => void;
  onPrint: () => void;
  onExportDXF?: () => void;
  onScrollToReport: () => void;
  onScrollToVisualizer: () => void;
  onScrollToBOQ?: () => void;
  onScrollTo3D?: () => void;
  activeOptionTitle?: string;
  hasData: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onReset,
  onPrint,
  onExportDXF,
  onScrollToReport,
  onScrollToVisualizer,
  onScrollToBOQ,
  onScrollTo3D,
  activeOptionTitle,
  hasData,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-[#0A0F1C]/95 backdrop-blur-md border-b border-[#1E293B] text-[#F8F9FF] shadow-lg transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
          
          {/* Logo & Title */}
          <div className="flex items-center gap-3.5 w-full sm:w-auto justify-between sm:justify-start">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#F59E0B] rounded-xl flex items-center justify-center font-bold text-xl text-slate-950 shadow-md shadow-[#F59E0B]/20">
                <span>م</span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-black tracking-tight text-[#F8F9FF] flex items-center gap-2">
                    <span className="text-[#F59E0B]">مُخطّطاتي</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#131A2A] text-[#F59E0B] border border-[#F59E0B]/30">
                      SBC v2.4
                    </span>
                  </h1>
                </div>
                <p className="text-xs text-[#B0B8D4] font-medium">
                  مصمم المخططات الهندسية الذكي ومطابقة كود البناء السعودي
                </p>
              </div>
            </div>

            {/* Mobile Action trigger */}
            {hasData && (
              <button
                onClick={onReset}
                className="sm:hidden p-2 rounded-lg bg-[#131A2A] text-[#B0B8D4] hover:text-[#F8F9FF] border border-[#1E293B]"
                title="إعادة تعيين"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Center Badges & User Name */}
          <div className="hidden lg:flex items-center gap-2.5 text-xs">
            <div className="flex items-center gap-1.5 px-3 py-1 bg-[#131A2A] text-[#F59E0B] text-xs font-bold rounded-full border border-[#F59E0B]/30 shadow-xs">
              <UserCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>المهندس احمد الذبياني</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1 bg-[#131A2A] text-amber-300 text-xs font-bold rounded-full border border-amber-500/30">
              <CheckCircle className="w-3.5 h-3.5 text-amber-400" />
              <span>مسودة مفاهيم أولية · إطار SBC</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            {hasData && (
              <>
                <button
                  id="btn-nav-visualizer"
                  onClick={onScrollToVisualizer}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131A2A] hover:bg-[#1E293B] text-[#F8F9FF] text-xs font-semibold border border-[#1E293B] transition cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>المخطط 2D</span>
                </button>

                {onScrollTo3D && (
                  <button
                    id="btn-nav-3d"
                    onClick={onScrollTo3D}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131A2A] hover:bg-[#1E293B] text-[#F59E0B] text-xs font-semibold border border-[#F59E0B]/30 transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>التصميم 3D</span>
                  </button>
                )}

                {onScrollToBOQ && (
                  <button
                    id="btn-nav-boq"
                    onClick={onScrollToBOQ}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131A2A] hover:bg-[#1E293B] text-[#60A5FA] text-xs font-semibold border border-[#60A5FA]/30 transition cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>جدول الكميات والضريبة</span>
                  </button>
                )}

                <button
                  id="btn-nav-report"
                  onClick={onScrollToReport}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131A2A] hover:bg-[#1E293B] text-[#10B981] text-xs font-semibold border border-[#10B981]/30 transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>تقرير الامتثال</span>
                </button>

                {onExportDXF && (
                  <button
                    id="btn-export-dxf"
                    onClick={onExportDXF}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-bold text-xs border border-cyan-500/40 shadow-sm transition cursor-pointer"
                    title="تصدير جميع اللوحات والطبقات القياسية بمقياس 1:1 (AutoCAD DXF R2010)"
                  >
                    <Layers className="w-3.5 h-3.5 text-cyan-400" />
                    <span>تصدير أوتوكاد (DXF)</span>
                  </button>
                )}

                <button
                  id="btn-print-report"
                  onClick={onPrint}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 font-bold text-xs shadow-md shadow-[#F59E0B]/20 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة التقرير (PDF)</span>
                </button>

                <button
                  id="btn-reset-app"
                  onClick={onReset}
                  className="hidden sm:flex items-center gap-1 p-2 rounded-lg bg-[#131A2A] hover:bg-[#1E293B] text-[#B0B8D4] hover:text-[#F8F9FF] text-xs border border-[#1E293B] transition cursor-pointer"
                  title="أرض جديدة"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

        </div>
      </div>
    </header>
  );
};
