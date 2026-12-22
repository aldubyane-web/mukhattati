import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { DocumentUploader } from './components/DocumentUploader';
import { DocumentReviewTable } from './components/DocumentReviewTable';
import { ZoningAnalysisBanner } from './components/ZoningAnalysisBanner';
import { BlueprintOptionCard } from './components/BlueprintOptionCard';
import { BlueprintVisualizer2D } from './components/BlueprintVisualizer2D';
import { Blueprint3DRenders } from './components/Blueprint3DRenders';
import { CommercialStreetShopsControl } from './components/CommercialStreetShopsControl';
import { ComparisonMatrix } from './components/ComparisonMatrix';
import { SBCReportView } from './components/SBCReportView';
import { AIArchitectConsultant } from './components/AIArchitectConsultant';
import { LandDataEditorModal } from './components/LandDataEditorModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MultiAgentStudio } from './components/workflow/MultiAgentStudio';
import { DocumentAnalysisResult, LandDocumentData, CommercialShopsConfig, FacadeOption, FacadeStyleType, BlueprintOption } from './types';
import { AgentFacadeProposal, AgentPlanVariant, DesignBrief } from './types/agents';
import { convertVariantToBlueprintOption } from './agents/planAdapter';
import { SAMPLE_PRESETS, calculateSBCParameters, generateDistinctBlueprints, generateSBCReport } from './utils/sbcRulesEngine';
import { printSBCReportDocument } from './utils/sbcReportExportUtils';
import { downloadFullAutoCAD_DXF } from './utils/autocadDxfExporter';
import { generateFallbackFacades, applyFacadeToBlueprint, ensureFacadeElevationUrl } from './utils/facadeEngine';
import { ShieldCheck, Sparkles, Building2, Layers, CheckCircle2 } from 'lucide-react';

export function App() {
  const [analysisResult, setAnalysisResult] = useState<DocumentAnalysisResult | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<'optimal' | 'economical' | 'premium'>('optimal');
  const [isLoading, setIsLoading] = useState(false);
  const [isManualEditorOpen, setIsManualEditorOpen] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [clarificationRequest, setClarificationRequest] = useState<{
    missingFields: string[];
    message: string;
  } | null>(null);
  const [pendingReview, setPendingReview] = useState<{
    data: LandDocumentData;
    missingFields?: string[];
    message?: string;
  } | null>(null);
  const [editorDraftLandData, setEditorDraftLandData] = useState<LandDocumentData | null>(null);
  const [facadeOptions, setFacadeOptions] = useState<FacadeOption[]>([]);
  const [selectedFacadeId, setSelectedFacadeId] = useState<FacadeStyleType | null>(null);
  const [isGeneratingFacades, setIsGeneratingFacades] = useState(false);
  const [facadeSource, setFacadeSource] = useState<'gemini' | 'fallback'>('fallback');
  const [dxfNotice, setDxfNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [agentSelection, setAgentSelection] = useState<{
    brief: DesignBrief | null;
    plan: AgentPlanVariant | null;
    facade: AgentFacadeProposal | null;
  }>({ brief: null, plan: null, facade: null });
  const didInitRef = useRef(false);
  const facadeSeqRef = useRef(0);

  // Initialize with the standard Riyadh Residential land preset on start (StrictMode-safe)
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    handleAnalyze({ presetKey: 'residential_riyadh' });
  }, []);

  const fetchLuxuryFacades = async (landData: LandDocumentData, blueprint: any) => {
    const reqId = ++facadeSeqRef.current;
    const attachDynamicElevation = (f: FacadeOption): FacadeOption =>
      ensureFacadeElevationUrl(f, landData, blueprint);

    const fallback = generateFallbackFacades(landData, blueprint).map(attachDynamicElevation);
    setFacadeOptions(fallback);
    setFacadeSource('fallback');
    setIsGeneratingFacades(true);

    try {
      const compactBlueprint = {
        id: blueprint?.id || 'optimal',
        title: blueprint?.title || 'الخيار الذهبي المتوازن',
        builtUpAreaTotal: blueprint?.builtUpAreaTotal || 600,
        floors: Array.isArray(blueprint?.floors)
          ? blueprint.floors.map((fl: any) => ({ floorId: fl.floorId }))
          : [{ floorId: 'ground' }, { floorId: 'first' }],
      };
      const res = await fetch('/api/generate-facades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ landData, blueprint: compactBlueprint }),
      });
      if (res.ok && reqId === facadeSeqRef.current) {
        const data = await res.json();
        if (Array.isArray(data?.facades) && data.facades.length > 0) {
          const normalized = data.facades.map(attachDynamicElevation);
          setFacadeOptions(normalized);
          setFacadeSource(data.source === 'gemini' ? 'gemini' : 'fallback');
        }
      }
    } catch {
      // Keep seamless fallback facades so user experience never blocks
    } finally {
      if (reqId === facadeSeqRef.current) {
        setIsGeneratingFacades(false);
      }
    }
  };

  const buildPartialLandShell = (partial?: Partial<LandDocumentData>): LandDocumentData => {
    const base = analysisResult?.landData || (SAMPLE_PRESETS.residential_riyadh.data as LandDocumentData);
    return {
      ...base,
      ...partial,
      totalArea: partial?.totalArea ?? 0,
      boundaries: {
        north: { ...base.boundaries.north, ...(partial?.boundaries?.north || {}) },
        south: { ...base.boundaries.south, ...(partial?.boundaries?.south || {}) },
        east: { ...base.boundaries.east, ...(partial?.boundaries?.east || {}) },
        west: { ...base.boundaries.west, ...(partial?.boundaries?.west || {}) },
      },
      notes: partial?.notes || base.notes || [],
    };
  };

  const handleAnalyze = async (payload: {
    files?: { data: string; mimeType: string; name: string }[];
    presetKey?: string;
    manualData?: LandDocumentData;
    confirmedData?: LandDocumentData;
  }) => {
    setIsLoading(true);
    setAnalysisError(null);
    setClarificationRequest(null);

    const hasUploadedFiles = Boolean(payload.files && payload.files.length > 0);
    if (hasUploadedFiles) {
      // Do not keep stale drawings visible while reviewing newly uploaded documents
      setAnalysisResult(null);
    }

    try {
      const res = await fetch('/api/analyze-documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data: any = await res.json().catch(() => ({}));

      if (res.ok) {
        if (data?.needsReview && data?.extractedData) {
          const extractedLand = data.extractedData as LandDocumentData;
          setPendingReview({
            data: extractedLand,
            missingFields: data.missingFields || [],
            message: data.clarificationMessage,
          });
          setAnalysisResult(null);
          setTimeout(() => {
            document.getElementById('document-review-stage')?.scrollIntoView({ behavior: 'smooth' });
          }, 80);
          return;
        }

        if (data?.needsClarification) {
          setClarificationRequest({
            missingFields: data.missingFields || [],
            message:
              data.clarificationMessage ||
              'بعض أبعاد الأرض في الملف المرفق غير واضحة أو ناقصة. يرجى إدخال البعد الناقص يدوياً.',
          });
          setEditorDraftLandData(buildPartialLandShell(data.partialLandData));
          setIsManualEditorOpen(true);
          return;
        }

        const typedResult = data as DocumentAnalysisResult;
        setPendingReview(null);
        setAnalysisResult(typedResult);
        setEditorDraftLandData(null);
        setSelectedOptionId('optimal');
        setSelectedFacadeId(null);
        fetchLuxuryFacades(typedResult.landData, typedResult.blueprints.optimal);
      } else if (hasUploadedFiles) {
        const generalMsg =
          data?.error ||
          'تعذر قراءة المستند المرفق عبر Gemini API. يرجى التحقق من وضوح الملف أو استخدام الإدخال اليدوي.';
        const rawStatus = data?.apiStatus ?? res.status;
        const rawApiMsg = data?.apiMessage ? String(data.apiMessage).trim() : '';
        const detailLine = rawApiMsg
          ? `\nتفاصيل الخطأ من الـAPI [HTTP/Code: ${rawStatus}]: ${rawApiMsg}`
          : `\nرمز الحالة: [HTTP ${res.status}]`;
        setAnalysisError(`${generalMsg}${detailLine}`);
      } else {
        fallbackClientEngine(payload);
      }
    } catch (err: any) {
      if (hasUploadedFiles) {
        setAnalysisError(
          `حدث خطأ في الاتصال بالخادم أثناء تحليل الملف. يمكنك استخدام الإدخال اليدوي للأبعاد.\nتفاصيل الخطأ: ${err?.message || String(err)}`
        );
      } else {
        console.warn('Using client-side SBC calculation engine:', err);
        fallbackClientEngine(payload);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const fallbackClientEngine = (payload: {
    presetKey?: string;
    manualData?: LandDocumentData;
    confirmedData?: LandDocumentData;
  }) => {
    const customInput = payload.confirmedData || payload.manualData;
    const rawData =
      (payload.presetKey && SAMPLE_PRESETS[payload.presetKey]?.data) ||
      customInput ||
      SAMPLE_PRESETS.residential_riyadh.data;

    const preserve = (val: any) =>
      customInput
        ? typeof val === 'string' && val.trim()
          ? val.trim()
          : 'غير مذكور في المستند'
        : val;

    const initialLand: LandDocumentData = {
      documentType: rawData.documentType || 'qarar_masahi',
      documentNumber: preserve(rawData.documentNumber),
      licenseNumber: preserve(rawData.licenseNumber),
      plotNumber: preserve(rawData.plotNumber),
      planNumber: preserve(rawData.planNumber),
      neighborhood: preserve(rawData.neighborhood),
      city: preserve(rawData.city),
      totalArea: customInput ? Number(rawData.totalArea) || 0 : Number(rawData.totalArea) || 600,
      totalBuiltUpAreaM2: rawData.totalBuiltUpAreaM2 ?? null,
      deedNumber: preserve(rawData.deedNumber),
      ownerName: preserve(rawData.ownerName),
      buildingTypeLiteral: rawData.buildingTypeLiteral,
      totalUnitsCount: rawData.totalUnitsCount ?? null,
      extractedComponents: rawData.extractedComponents,
      literalSetbacksMentioned: rawData.literalSetbacksMentioned,
      isUserConfirmed: Boolean(payload.confirmedData || rawData.isUserConfirmed),
      missingOrUnclearFields: rawData.missingOrUnclearFields,
      rawDocumentSummary: rawData.rawDocumentSummary,
      zoning: rawData.zoning || 'residential',
      zoningArabic: rawData.zoningArabic || 'سكني',
      zoningReason: rawData.zoningReason || 'تصنيف معتمد وفق كود البناء السعودي SBC',
      boundaries: rawData.boundaries!,
      allowedCoveragePercentage: rawData.allowedCoveragePercentage || 60,
      upperFloorCoveragePercentage: rawData.upperFloorCoveragePercentage ?? null,
      maxFloors: rawData.maxFloors || 2,
      maxHeightMeters: rawData.maxHeightMeters || 12.0,
      floorAreaRatioFAR: rawData.floorAreaRatioFAR || 1.8,
      parkingSpotsRequired: rawData.parkingSpotsRequired || 2,
      netFloorAreas: rawData.netFloorAreas,
      sbcCodesApplied: rawData.sbcCodesApplied,
      extractedByAI: rawData.extractedByAI,
      commercialShopsConfig: rawData.commercialShopsConfig,
      specialConditions: rawData.specialConditions || [],
      notes: rawData.notes?.length ? rawData.notes : ['تمت المطابقة مع الكود السعودي'],
    };

    const sbc = calculateSBCParameters(initialLand);
    const keepConfirmed = Boolean(initialLand.literalSetbacksMentioned || initialLand.isUserConfirmed);
    const pickSetback = (b: any, calcVal: number) =>
      keepConfirmed && Number(b?.actualSetback) > 0 ? Number(b.actualSetback) : calcVal;

    const fullLand: LandDocumentData = {
      ...initialLand,
      zoning: sbc.zoning,
      zoningArabic: sbc.zoningArabic,
      zoningReason: sbc.zoningReason,
      boundaries: {
        north: { ...initialLand.boundaries.north, requiredSetback: sbc.setbacks.north, actualSetback: pickSetback(initialLand.boundaries.north, sbc.setbacks.north) },
        south: { ...initialLand.boundaries.south, requiredSetback: sbc.setbacks.south, actualSetback: pickSetback(initialLand.boundaries.south, sbc.setbacks.south) },
        east: { ...initialLand.boundaries.east, requiredSetback: sbc.setbacks.east, actualSetback: pickSetback(initialLand.boundaries.east, sbc.setbacks.east) },
        west: { ...initialLand.boundaries.west, requiredSetback: sbc.setbacks.west, actualSetback: pickSetback(initialLand.boundaries.west, sbc.setbacks.west) },
      },
      allowedCoveragePercentage:
        keepConfirmed && Number(initialLand.allowedCoveragePercentage) > 0
          ? Number(initialLand.allowedCoveragePercentage)
          : sbc.allowedCoveragePercentage,
      upperFloorCoveragePercentage: initialLand.upperFloorCoveragePercentage ?? null,
      maxFloors:
        keepConfirmed && Number(initialLand.maxFloors) > 0
          ? Number(initialLand.maxFloors)
          : sbc.maxFloors,
      maxHeightMeters:
        keepConfirmed && Number(initialLand.maxHeightMeters) > 0
          ? Number(initialLand.maxHeightMeters)
          : sbc.maxHeightMeters,
      floorAreaRatioFAR: sbc.floorAreaRatioFAR,
      parkingSpotsRequired:
        keepConfirmed && Number(initialLand.parkingSpotsRequired) > 0
          ? Number(initialLand.parkingSpotsRequired)
          : sbc.parkingSpotsRequired,
      netFloorAreas: sbc.netFloorAreas,
      sbcCodesApplied: sbc.sbcCodesApplied,
      specialConditions: initialLand.specialConditions || [],
    };

    const blueprints = generateDistinctBlueprints(fullLand);
    const sbcReport = generateSBCReport(fullLand, blueprints.optimal);

    setPendingReview(null);
    setAnalysisResult({
      landData: fullLand,
      blueprints,
      sbcReport,
      aiAnalysisSummary: `تم اعتماد البيانات وتصنيف العقار كـ (${fullLand.buildingTypeLiteral || fullLand.zoningArabic}) وتوليد المخططات المطابقة لكود البناء السعودي SBC.`,
      extractionSource: customInput ? 'manual' : 'preset',
    });
    setSelectedOptionId('optimal');
    setSelectedFacadeId(null);
    fetchLuxuryFacades(fullLand, blueprints.optimal);
  };

  const handleConfirmReviewedData = (confirmedData: LandDocumentData) => {
    handleAnalyze({ confirmedData });
  };

  const handleManualDataSave = (updatedData: LandDocumentData) => {
    setClarificationRequest(null);
    setEditorDraftLandData(null);
    handleAnalyze({ manualData: updatedData });
  };

  const handleSelectBlueprintOption = (id: 'optimal' | 'economical' | 'premium') => {
    setSelectedOptionId(id);
    if (analysisResult) {
      const chosenBlueprint = analysisResult.blueprints[id];
      setFacadeOptions((prevFacades) =>
        prevFacades.length > 0
          ? prevFacades.map((f) => ensureFacadeElevationUrl(f, analysisResult.landData, chosenBlueprint))
          : generateFallbackFacades(analysisResult.landData, chosenBlueprint)
      );
    }
    setAnalysisResult((prev) => {
      if (!prev) return prev;
      const chosen = prev.blueprints[id];
      const activeFacade = chosen?.selectedFacade
        ? ensureFacadeElevationUrl(chosen.selectedFacade, prev.landData, chosen)
        : prev.sbcReport.selectedFacade;
      return {
        ...prev,
        sbcReport: {
          ...prev.sbcReport,
          selectedFacade: activeFacade,
          boqSummary: chosen?.boq || prev.sbcReport.boqSummary,
        },
      };
    });
  };

  const handleSelectFacade = (facade: FacadeOption) => {
    setSelectedFacadeId(facade.id);
    setAnalysisResult((prev) => {
      if (!prev) return prev;
      const facadeOpt = ensureFacadeElevationUrl(facade, prev.landData, prev.blueprints.optimal);
      const facadeEco = ensureFacadeElevationUrl(facade, prev.landData, prev.blueprints.economical);
      const facadePre = ensureFacadeElevationUrl(facade, prev.landData, prev.blueprints.premium);
      const updatedBlueprints = {
        optimal: applyFacadeToBlueprint(prev.blueprints.optimal, facadeOpt),
        economical: applyFacadeToBlueprint(prev.blueprints.economical, facadeEco),
        premium: applyFacadeToBlueprint(prev.blueprints.premium, facadePre),
      };
      const activeUpdated = updatedBlueprints[selectedOptionId];
      return {
        ...prev,
        blueprints: updatedBlueprints,
        sbcReport: {
          ...prev.sbcReport,
          selectedFacade: activeUpdated.selectedFacade || facadeOpt,
          boqSummary: activeUpdated.boq || prev.sbcReport.boqSummary,
        },
      };
    });
  };

  const handleExportDXF = () => {
    if (!analysisResult || !activeBlueprint) return;
    try {
      downloadFullAutoCAD_DXF(activeBlueprint, analysisResult.landData);
      setDxfNotice({
        type: 'success',
        text: 'تم تصدير ملف أوتوكاد (AutoCAD DXF R2010) بجميع الطبقات واللوحات بمقياس 1:1 بنجاح.',
      });
      setTimeout(() => setDxfNotice(null), 5000);
    } catch (err: any) {
      console.error('DXF export error:', err);
      setDxfNotice({
        type: 'error',
        text: `تعذر تصدير ملف DXF: ${err?.message || 'حدث خطأ غير متوقع'}`,
      });
      setTimeout(() => setDxfNotice(null), 6000);
    }
  };

  const handlePrint = () => {
    if (analysisResult && activeBlueprint) {
      printSBCReportDocument(analysisResult.sbcReport, analysisResult.landData, activeBlueprint);
    } else {
      window.print();
    }
  };

  const scrollToReport = () => {
    document.getElementById('sbc-compliance-report')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToBOQ = () => {
    document.getElementById('boq-detailed-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollTo3D = () => {
    document.getElementById('renders-3d-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToVisualizer = () => {
    document.getElementById('blueprint-2d-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleUpdateShopsConfig = (newConfig: CommercialShopsConfig) => {
    if (!analysisResult) return;
    const updatedLand: LandDocumentData = {
      ...analysisResult.landData,
      commercialShopsConfig: newConfig,
    };
    handleAnalyze({ manualData: updatedLand });
  };

  const handleReset = () => {
    setAnalysisError(null);
    setClarificationRequest(null);
    setPendingReview(null);
    setEditorDraftLandData(null);
    handleAnalyze({ presetKey: 'residential_riyadh' });
  };

  const baseActiveBlueprint = analysisResult ? analysisResult.blueprints[selectedOptionId] : null;
  const activeBlueprint: BlueprintOption | null =
    baseActiveBlueprint && agentSelection.plan && agentSelection.brief
      ? convertVariantToBlueprintOption(
          agentSelection.plan,
          agentSelection.brief,
          baseActiveBlueprint,
          agentSelection.facade
        )
      : baseActiveBlueprint;
  const modalLandData = editorDraftLandData || analysisResult?.landData || (SAMPLE_PRESETS.residential_riyadh.data as LandDocumentData);

  return (
    <div className="min-h-screen bg-[#0A0F1C] text-[#F8F9FF] flex flex-col selection:bg-[#F59E0B] selection:text-slate-950 pb-16">
      
      {/* Top Application Header */}
      <Header
        onReset={handleReset}
        onPrint={handlePrint}
        onExportDXF={handleExportDXF}
        onScrollToReport={scrollToReport}
        onScrollToVisualizer={scrollToVisualizer}
        onScrollToBOQ={scrollToBOQ}
        onScrollTo3D={scrollTo3D}
        activeOptionTitle={activeBlueprint?.title}
        hasData={!!analysisResult}
      />

      {/* Non-blocking DXF Export Status Banner */}
      {dxfNotice && (
        <div className="no-print max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-3">
          <div
            className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
              dxfNotice.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                : 'bg-red-950/60 border-red-500/40 text-red-300'
            }`}
          >
            <span>{dxfNotice.text}</span>
            <button
              type="button"
              onClick={() => setDxfNotice(null)}
              className="px-2 py-0.5 rounded hover:bg-white/10 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main App Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-7">
        
        {/* Step 1: Document Uploader & Preset Selector */}
        <section className="no-print">
          <DocumentUploader
            onAnalyze={handleAnalyze}
            isLoading={isLoading}
            onOpenManualEditor={() => setIsManualEditorOpen(true)}
            analysisError={analysisError}
            clarificationRequest={clarificationRequest}
            onDismissFeedback={() => {
              setAnalysisError(null);
              setClarificationRequest(null);
            }}
          />
        </section>

        {/* Mandatory Step 1.5: Literal Extracted Data Review & Confirmation Stage Before Drawing */}
        {pendingReview && (
          <section className="no-print">
            <DocumentReviewTable
              extractedData={pendingReview.data}
              missingFields={pendingReview.missingFields}
              clarificationMessage={pendingReview.message}
              isLoading={isLoading}
              onConfirm={handleConfirmReviewedData}
              onCancel={() => {
                setPendingReview(null);
                if (!analysisResult) {
                  handleAnalyze({ presetKey: 'residential_riyadh' });
                }
              }}
            />
          </section>
        )}

        {/* If Analysis is ready */}
        {analysisResult && activeBlueprint && (
          <>
            {/* Step 1 Outcome: Automatic Zoning & Land Data Banner */}
            <section>
              <ZoningAnalysisBanner
                landData={analysisResult.landData}
                onEditData={() => setIsManualEditorOpen(true)}
                onOpenReviewTable={() => {
                  setPendingReview({
                    data: analysisResult.landData,
                    missingFields: analysisResult.landData.missingOrUnclearFields,
                    message: 'يمكنك مراجعة وتعديل مكونات البناء والأبعاد المعتمدة أدناه ثم إعادة توليد المخطط.',
                  });
                  setTimeout(() => {
                    document.getElementById('document-review-stage')?.scrollIntoView({ behavior: 'smooth' });
                  }, 60);
                }}
              />
            </section>

            {/* Commercial Street Shops Options Control */}
            <section className="no-print">
              <CommercialStreetShopsControl
                landData={analysisResult.landData}
                onUpdateShopsConfig={handleUpdateShopsConfig}
              />
            </section>

            {/* Coordinated Multi-Agent Design Studio (Brief -> Confirm -> Dual Plans -> Select -> Facades -> Support -> Export) */}
            <ErrorBoundary sectionTitle="تعذر عرض فريق التصميم متعدد الوكلاء">
              <MultiAgentStudio
                landData={analysisResult.landData}
                onSyncSelection={(sel) => setAgentSelection(sel)}
                onOpenReviewTable={() => {
                  setPendingReview({
                    data: analysisResult.landData,
                    missingFields: analysisResult.landData.missingOrUnclearFields,
                    message: 'يمكنك مراجعة وتعديل البيانات المستخرجة ثم الضغط على «تأكيد البيانات» لتصبح المصدر الوحيد للحقيقة لجميع الوكلاء.',
                  });
                  setTimeout(() => {
                    document.getElementById('document-review-stage')?.scrollIntoView({ behavior: 'smooth' });
                  }, 60);
                }}
                onExportDXF={handleExportDXF}
                onPrintPDF={handlePrint}
              />
            </ErrorBoundary>

            {/* Step 2: The 3 Differentiated Architectural Blueprints */}
            <section className="no-print space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B] text-slate-950 text-xs font-bold shadow-xs">
                      2
                    </span>
                    <h2 className="text-lg sm:text-xl font-bold text-[#F8F9FF]">
                      الخيارات المعمارية الثلاثة المتمايزة
                    </h2>
                  </div>
                  <p className="text-xs text-[#B0B8D4]">
                    تم توليد 3 خيارات مختلفة جوهرياً في التوزيع الإنشائي والوظيفي والاقتصادي — اختر المخطط لعرض تفاصيله
                  </p>
                </div>

                <span className="text-xs text-[#B0B8D4] font-medium">
                  انقر على أي بطاقة لتفعيل وتحديث المسقط الأفقي 2D والتصميم المرئي 3D
                </span>
              </div>

              {/* 3 Option Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <BlueprintOptionCard
                  option={analysisResult.blueprints.optimal}
                  isSelected={selectedOptionId === 'optimal'}
                  onSelect={() => handleSelectBlueprintOption('optimal')}
                  index={0}
                />
                <BlueprintOptionCard
                  option={analysisResult.blueprints.economical}
                  isSelected={selectedOptionId === 'economical'}
                  onSelect={() => handleSelectBlueprintOption('economical')}
                  index={1}
                />
                <BlueprintOptionCard
                  option={analysisResult.blueprints.premium}
                  isSelected={selectedOptionId === 'premium'}
                  onSelect={() => handleSelectBlueprintOption('premium')}
                  index={2}
                />
              </div>
            </section>

            {/* 3D Architectural Visualizer Stage */}
            <section className="no-print">
              <ErrorBoundary sectionTitle="تعذر عرض قسم التصميم ثلاثي الأبعاد والواجهات">
                <Blueprint3DRenders
                  blueprint={activeBlueprint}
                  landData={analysisResult.landData}
                  onSelectOption={(id) => handleSelectBlueprintOption(id)}
                  facadeOptions={facadeOptions}
                  selectedFacadeId={selectedFacadeId}
                  isGeneratingFacades={isGeneratingFacades}
                  facadeSource={facadeSource}
                  onGenerateFacades={() => fetchLuxuryFacades(analysisResult.landData, activeBlueprint)}
                  onSelectFacade={handleSelectFacade}
                />
              </ErrorBoundary>
            </section>

            {/* Interactive 2D Blueprint Stage & AI Consultant */}
            <section id="blueprint-2d-section" className="no-print grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* 2D Canvas Stage (Takes 2 Columns on Desktop) */}
              <div className="lg:col-span-2">
                <ErrorBoundary sectionTitle="تعذر عرض المخطط الهندسي 2D">
                  <BlueprintVisualizer2D
                    blueprint={activeBlueprint}
                    landData={analysisResult.landData}
                  />
                </ErrorBoundary>
              </div>

              {/* AI Architect Consultant (Takes 1 Column) */}
              <div className="lg:col-span-1">
                <AIArchitectConsultant
                  landData={analysisResult.landData}
                  activeBlueprint={activeBlueprint}
                />
              </div>

            </section>

            {/* Step 2 Comparison Table */}
            <section className="no-print">
              <ComparisonMatrix
                blueprints={analysisResult.blueprints}
                selectedId={selectedOptionId}
                onSelectOption={(id) => handleSelectBlueprintOption(id)}
              />
            </section>

            {/* Step 3: Full Saudi Building Code SBC Compliance Audit Report */}
            <section>
              <ErrorBoundary sectionTitle="تعذر عرض تقرير الامتثال وجدول الكميات">
                <SBCReportView
                  report={analysisResult.sbcReport}
                  landData={analysisResult.landData}
                  activeBlueprint={activeBlueprint}
                  onPrint={handlePrint}
                />
              </ErrorBoundary>
            </section>
          </>
        )}

      </main>

      {/* Manual Land & Boundary Modal Editor */}
      <LandDataEditorModal
        isOpen={isManualEditorOpen}
        onClose={() => setIsManualEditorOpen(false)}
        landData={modalLandData}
        onSave={handleManualDataSave}
        missingFields={clarificationRequest?.missingFields}
      />

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-4 border-t border-[#1E293B] text-center text-xs text-[#B0B8D4]/60 no-print">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© {new Date().getFullYear()} مُخطّطاتي — المنظومة الذكية للتصاميم المعمارية وكود البناء السعودي SBC</p>
          <div className="flex items-center gap-3 text-[#B0B8D4]/60 font-medium">
            <span>SBC 1101</span>
            <span>•</span>
            <span>SBC 201</span>
            <span>•</span>
            <span>SBC 801</span>
            <span>•</span>
            <span>لوائح منصة بلدي</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
export default App;
