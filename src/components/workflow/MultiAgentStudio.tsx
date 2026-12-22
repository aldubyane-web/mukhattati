import React, { useEffect, useState } from 'react';
import { FacadeStyleType, LandDocumentData } from '../../types';
import {
  AgentFacadeProposal,
  AgentPlanVariant,
  AgentSession,
  ClientRequirements,
  DesignBrief,
  PlanAgentId,
  TextAgentProvider,
  WorkflowStepId,
} from '../../types/agents';
import { hasClientGeminiKey, isMissingKeyError } from '../../agents/geminiClient';
import { hasClientOpenAIKey } from '../../agents/openaiClient';
import {
  getMissingKeyVarName,
  getProviderLabelArabic,
  hasKeyForProvider,
  isAnyMissingKeyError,
} from '../../agents/textProviderRouter';
import { extractApiErrorDetails } from '../../utils/apiErrorFormat';
import { buildLocalDesignBrief, runOrchestratorAgent } from '../../agents/orchestratorAgent';
import { buildLocalFunctionalPlan, runPlannerFunctionalAgent } from '../../agents/plannerFunctionalAgent';
import { buildLocalMaximizePlan, runPlannerMaximizeAgent } from '../../agents/plannerMaximizeAgent';
import { buildLocalModernLuxuryFacade, runModernLuxuryFacadeAgent } from '../../agents/facadeModernLuxuryAgent';
import { buildLocalSalmanFacade, runSalmanFacadeAgent } from '../../agents/facadeSalmanAgent';
import { buildLocalNeoClassicFacade, runNeoClassicFacadeAgent } from '../../agents/facadeNeoClassicAgent';
import { buildLocalPreliminarySBCReport, runSBCComplianceAgent } from '../../agents/sbcComplianceAgent';
import { buildLocalMultiTierBOQ, runBOQAgent } from '../../agents/boqAgent';
import { buildLocalFinalReview, runFinalReviewAgent } from '../../agents/finalReviewAgent';
import {
  createNewAgentSession,
  loadActiveSessionId,
  loadSessionsFromStorage,
  saveActiveSessionId,
  saveSessionsToStorage,
} from '../../agents/sessionStore';
import { WorkflowStepper } from './WorkflowStepper';
import { ClientRequirementsForm } from './ClientRequirementsForm';
import { DesignBriefConfirmCard } from './DesignBriefConfirmCard';
import { DualPlanComparison } from './DualPlanComparison';
import { FacadeStudioPanel } from './FacadeStudioPanel';
import { SupportAgentsPanel } from './SupportAgentsPanel';

interface MultiAgentStudioProps {
  landData: LandDocumentData;
  onSyncSelection?: (payload: {
    brief: DesignBrief | null;
    plan: AgentPlanVariant | null;
    facade: AgentFacadeProposal | null;
  }) => void;
  onOpenReviewTable?: () => void;
  onExportDXF: () => void;
  onPrintPDF: () => void;
}

export const MultiAgentStudio: React.FC<MultiAgentStudioProps> = ({
  landData,
  onSyncSelection,
  onOpenReviewTable,
  onExportDXF,
  onPrintPDF,
}) => {
  const clientKeyAvailable = hasClientGeminiKey();
  const openAIKeyAvailable = hasClientOpenAIKey();

  const [sessions, setSessions] = useState<AgentSession[]>(() => {
    const existing = loadSessionsFromStorage();
    if (existing.length > 0) return existing;
    return [createNewAgentSession(undefined, landData)];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const storedId = loadActiveSessionId();
    const existing = loadSessionsFromStorage();
    if (storedId && existing.some((s) => s.id === storedId)) return storedId;
    return existing[0]?.id || sessions[0].id;
  });

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];
  const activeProvider: TextAgentProvider =
    activeSession.textProvider === 'openai' ? 'openai' : 'gemini';
  const activeProviderHasKey = hasKeyForProvider(activeProvider);
  const activeProviderLabel = getProviderLabelArabic(activeProvider);
  const activeMissingKeyName = getMissingKeyVarName(activeProvider);
  const isUnconfirmedUpload = Boolean(landData.extractedByAI && !landData.isUserConfirmed);

  const buildLandSig = (d?: LandDocumentData | null) =>
    d
      ? [
          d.plotNumber || '',
          d.totalArea || 0,
          d.boundaries?.north?.length || 0,
          d.boundaries?.south?.length || 0,
          d.boundaries?.east?.length || 0,
          d.boundaries?.west?.length || 0,
          d.boundaries?.north?.actualSetback || 0,
          d.boundaries?.south?.actualSetback || 0,
          d.boundaries?.east?.actualSetback || 0,
          d.boundaries?.west?.actualSetback || 0,
          d.allowedCoveragePercentage || 0,
          d.upperFloorCoveragePercentage ?? '',
          d.maxFloors || 0,
          d.maxHeightMeters || 0,
          d.parkingSpotsRequired || 0,
          (d.specialConditions || []).join('|'),
        ].join('::')
      : '';

  // Ephemeral loading/error states per agent (never overwrites persisted session data)
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [errorBrief, setErrorBrief] = useState<string | null>(null);

  const [loadingPlanA, setLoadingPlanA] = useState(false);
  const [loadingPlanB, setLoadingPlanB] = useState(false);
  const [errorPlanA, setErrorPlanA] = useState<string | null>(null);
  const [errorPlanB, setErrorPlanB] = useState<string | null>(null);

  const [facadeLoading, setFacadeLoading] = useState<Partial<Record<FacadeStyleType, boolean>>>({});
  const [facadeErrors, setFacadeErrors] = useState<Partial<Record<FacadeStyleType, string>>>({});

  const [loadingSBC, setLoadingSBC] = useState(false);
  const [loadingBOQ, setLoadingBOQ] = useState(false);
  const [loadingReview, setLoadingReview] = useState(false);
  const [errorSBC, setErrorSBC] = useState<string | null>(null);
  const [errorBOQ, setErrorBOQ] = useState<string | null>(null);
  const [errorReview, setErrorReview] = useState<string | null>(null);

  // Persist sessions & active id
  useEffect(() => {
    saveSessionsToStorage(sessions);
  }, [sessions]);

  useEffect(() => {
    saveActiveSessionId(activeSession.id);
  }, [activeSession.id]);

  // Reset stale downstream outputs whenever a DIFFERENT confirmed document becomes the single source of truth
  const currentLandSig = buildLandSig(landData);
  const sessionLandSig = buildLandSig(activeSession.sourceLandData);
  useEffect(() => {
    if (!landData.isUserConfirmed) return;
    if (!activeSession.sourceLandData || currentLandSig === sessionLandSig) return;
    const hasAnyOutputs = Boolean(
      activeSession.brief ||
        activeSession.planA ||
        activeSession.planB ||
        Object.keys(activeSession.facades || {}).length > 0 ||
        activeSession.sbcReport ||
        activeSession.boqReport ||
        activeSession.finalReview
    );
    if (!hasAnyOutputs) {
      patchSession((s) => ({ ...s, sourceLandData: landData }));
      return;
    }
    patchSession((s) => ({
      ...s,
      sourceLandData: landData,
      brief: null,
      briefConfirmed: false,
      planA: null,
      planB: null,
      selectedPlanId: null,
      facades: {},
      selectedFacadeId: null,
      sbcReport: null,
      boqReport: null,
      finalReview: null,
      activeStep: 'brief',
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentLandSig, landData.isUserConfirmed, activeSession.id]);

  // Sync chosen plan & facade to parent App so 2D CAD, 3D viewer, DXF, PDF stay aligned
  useEffect(() => {
    if (!onSyncSelection) return;
    const plan =
      activeSession.selectedPlanId === 'plan_a_functional'
        ? activeSession.planA
        : activeSession.selectedPlanId === 'plan_b_maximize'
        ? activeSession.planB
        : null;
    const facade = activeSession.selectedFacadeId
      ? activeSession.facades[activeSession.selectedFacadeId] || null
      : null;
    onSyncSelection({
      brief: activeSession.brief,
      plan,
      facade,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession.id, activeSession.selectedPlanId, activeSession.selectedFacadeId, activeSession.brief]);

  const patchSession = (updater: (prev: AgentSession) => AgentSession) => {
    setSessions((prevList) =>
      prevList.map((s) =>
        s.id === activeSession.id
          ? { ...updater(s), updatedAt: new Date().toISOString() }
          : s
      )
    );
  };

  const handleNewSession = () => {
    const fresh = createNewAgentSession(undefined, landData);
    setSessions((prev) => [fresh, ...prev].slice(0, 12));
    setActiveSessionId(fresh.id);
    setErrorBrief(null);
    setErrorPlanA(null);
    setErrorPlanB(null);
    setFacadeErrors({});
    setErrorSBC(null);
    setErrorBOQ(null);
    setErrorReview(null);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (next.length === 0) {
        const fresh = createNewAgentSession(undefined, landData);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSessionId) {
        setActiveSessionId(next[0].id);
      }
      return next;
    });
  };

  // 1) Orchestrator
  const handleRunOrchestrator = async (mode: 'provider' | 'local') => {
    if (isUnconfirmedUpload) {
      setErrorBrief('يرجى مراجعة البيانات المستخرجة والضغط على «تأكيد البيانات» أولاً قبل تشغيل المنسّق.');
      return;
    }
    setLoadingBrief(true);
    setErrorBrief(null);
    try {
      const brief =
        mode === 'provider'
          ? await runOrchestratorAgent(landData, activeSession.requirements, activeProvider)
          : buildLocalDesignBrief(landData, activeSession.requirements);

      patchSession((s) => ({
        ...s,
        sourceLandData: landData,
        brief,
        briefConfirmed: false,
        includeNeoClassicFacade: s.requirements.includeNeoClassicFacade,
        activeStep: 'confirm',
      }));
    } catch (err: any) {
      const apiErr = extractApiErrorDetails(err);
      setErrorBrief(
        isAnyMissingKeyError(err)
          ? `مفتاح ${activeMissingKeyName} غير مضبوط في متغيرات البيئة لتشغيل (${activeProviderLabel}). يمكنك ضبطه أو استخدام زر «معاينة أولية بالمحرك المحلي» أدناه.`
          : `تعذر تشغيل المنسّق (${activeProviderLabel}): ${apiErr.rawLine}`
      );
    } finally {
      setLoadingBrief(false);
    }
  };

  // 2) Parallel Planners A + B on the SAME confirmed brief
  const runSinglePlanner = async (
    target: PlanAgentId,
    brief: DesignBrief,
    useProvider: boolean,
    provider: TextAgentProvider = activeProvider
  ) => {
    const missingVar = getMissingKeyVarName(provider);
    if (target === 'plan_a_functional') {
      setLoadingPlanA(true);
      setErrorPlanA(null);
      try {
        const plan = useProvider
          ? await runPlannerFunctionalAgent(brief, provider)
          : buildLocalFunctionalPlan(brief);
        patchSession((s) => ({ ...s, planA: plan }));
      } catch (err: any) {
        const apiErr = extractApiErrorDetails(err);
        setErrorPlanA(
          isAnyMissingKeyError(err)
            ? `مفتاح ${missingVar} غير مضبوط — أعد التوليد بعد ضبط المفتاح في متغيرات البيئة أو شغّل المعاينة المحلية.`
            : `تعذر توليد المخطط أ: ${apiErr.rawLine}`
        );
      } finally {
        setLoadingPlanA(false);
      }
    } else {
      setLoadingPlanB(true);
      setErrorPlanB(null);
      try {
        const plan = useProvider
          ? await runPlannerMaximizeAgent(brief, provider)
          : buildLocalMaximizePlan(brief);
        patchSession((s) => ({ ...s, planB: plan }));
      } catch (err: any) {
        const apiErr = extractApiErrorDetails(err);
        setErrorPlanB(
          isAnyMissingKeyError(err)
            ? `مفتاح ${missingVar} غير مضبوط — أعد التوليد بعد ضبط المفتاح في متغيرات البيئة أو شغّل المعاينة المحلية.`
            : `تعذر توليد المخطط ب: ${apiErr.rawLine}`
        );
      } finally {
        setLoadingPlanB(false);
      }
    }
  };

  const handleConfirmAndGeneratePlans = async () => {
    if (!activeSession.brief || isUnconfirmedUpload) return;
    const confirmedBrief = activeSession.brief;
    patchSession((s) => ({
      ...s,
      briefConfirmed: true,
      activeStep: 'plans',
    }));
    const useProvider = activeProviderHasKey && confirmedBrief.source !== 'local_engine';
    await Promise.allSettled([
      runSinglePlanner('plan_a_functional', confirmedBrief, useProvider, activeProvider),
      runSinglePlanner('plan_b_maximize', confirmedBrief, useProvider, activeProvider),
    ]);
  };

  // 3) Parallel Facade Agents on the SELECTED plan ONLY
  const getSelectedPlan = (): AgentPlanVariant | null =>
    activeSession.selectedPlanId === 'plan_a_functional'
      ? activeSession.planA
      : activeSession.selectedPlanId === 'plan_b_maximize'
      ? activeSession.planB
      : null;

  const runSingleFacade = async (
    styleId: FacadeStyleType,
    plan: AgentPlanVariant,
    brief: DesignBrief,
    useGemini: boolean
  ) => {
    setFacadeLoading((prev) => ({ ...prev, [styleId]: true }));
    setFacadeErrors((prev) => ({ ...prev, [styleId]: undefined }));
    try {
      let proposal: AgentFacadeProposal;
      if (styleId === 'modern_luxury') {
        proposal = useGemini
          ? await runModernLuxuryFacadeAgent(plan, brief, landData)
          : buildLocalModernLuxuryFacade(plan, brief, landData);
      } else if (styleId === 'saudi_heritage_luxury') {
        proposal = useGemini
          ? await runSalmanFacadeAgent(plan, brief, landData)
          : buildLocalSalmanFacade(plan, brief, landData);
      } else {
        proposal = useGemini
          ? await runNeoClassicFacadeAgent(plan, brief, landData)
          : buildLocalNeoClassicFacade(plan, brief, landData);
      }

      patchSession((s) => ({
        ...s,
        facades: { ...s.facades, [styleId]: proposal },
      }));
    } catch (err: any) {
      const apiErr = extractApiErrorDetails(err);
      setFacadeErrors((prev) => ({
        ...prev,
        [styleId]: isMissingKeyError(err)
          ? 'مفتاح VITE_GEMINI_API_KEY غير مضبوط.'
          : `تعذر توليد الواجهة: ${apiErr.rawLine}`,
      }));
    } finally {
      setFacadeLoading((prev) => ({ ...prev, [styleId]: false }));
    }
  };

  const handleGenerateAllFacades = async (planOverride?: AgentPlanVariant) => {
    const plan = planOverride || getSelectedPlan();
    const brief = activeSession.brief;
    if (!plan || !brief || isUnconfirmedUpload) return;

    const useGemini = clientKeyAvailable && plan.source !== 'local_engine';
    const styles: FacadeStyleType[] = ['modern_luxury', 'saudi_heritage_luxury'];
    if (activeSession.includeNeoClassicFacade) styles.push('neoclassic_luxury');

    await Promise.allSettled(styles.map((st) => runSingleFacade(st, plan, brief, useGemini)));
  };

  const handleSelectPlan = async (id: PlanAgentId) => {
    const chosen = id === 'plan_a_functional' ? activeSession.planA : activeSession.planB;
    if (!chosen) return;
    patchSession((s) => ({
      ...s,
      selectedPlanId: id,
      activeStep: 'facades',
    }));
    // Trigger parallel facades automatically on the chosen plan if none yet
    if (Object.keys(activeSession.facades || {}).length === 0) {
      await handleGenerateAllFacades(chosen);
    }
  };

  // 4) Supporting Agents (SBC + BOQ + Final Review)
  const runSBC = async (
    plan: AgentPlanVariant,
    brief: DesignBrief,
    useProvider: boolean,
    provider: TextAgentProvider = activeProvider
  ) => {
    setLoadingSBC(true);
    setErrorSBC(null);
    try {
      const report = useProvider
        ? await runSBCComplianceAgent(plan, brief, provider)
        : buildLocalPreliminarySBCReport(plan, brief);
      patchSession((s) => ({ ...s, sbcReport: report }));
      return report;
    } catch (err: any) {
      const apiErr = extractApiErrorDetails(err);
      setErrorSBC(
        isAnyMissingKeyError(err)
          ? `مفتاح ${getMissingKeyVarName(provider)} غير مضبوط لتشغيل (${getProviderLabelArabic(provider)}).`
          : `خطأ في فحص SBC: ${apiErr.rawLine}`
      );
      return null;
    } finally {
      setLoadingSBC(false);
    }
  };

  const runBOQ = async (
    plan: AgentPlanVariant,
    brief: DesignBrief,
    facade: AgentFacadeProposal | null,
    useProvider: boolean,
    provider: TextAgentProvider = activeProvider
  ) => {
    setLoadingBOQ(true);
    setErrorBOQ(null);
    try {
      const report = useProvider
        ? await runBOQAgent(plan, brief, facade, provider)
        : buildLocalMultiTierBOQ(plan, brief, facade);
      patchSession((s) => ({ ...s, boqReport: report }));
      return report;
    } catch (err: any) {
      const apiErr = extractApiErrorDetails(err);
      setErrorBOQ(
        isAnyMissingKeyError(err)
          ? `مفتاح ${getMissingKeyVarName(provider)} غير مضبوط لتشغيل (${getProviderLabelArabic(provider)}).`
          : `خطأ في جدول الكميات: ${apiErr.rawLine}`
      );
      return null;
    } finally {
      setLoadingBOQ(false);
    }
  };

  const runReview = async (
    brief: DesignBrief,
    plan: AgentPlanVariant,
    facade: AgentFacadeProposal | null,
    boq: any,
    sbc: any,
    useProvider: boolean,
    provider: TextAgentProvider = activeProvider
  ) => {
    setLoadingReview(true);
    setErrorReview(null);
    try {
      const report = useProvider
        ? await runFinalReviewAgent(brief, plan, facade, boq, sbc, provider)
        : buildLocalFinalReview(brief, plan, facade, boq, sbc);
      patchSession((s) => ({ ...s, finalReview: report }));
    } catch (err: any) {
      const apiErr = extractApiErrorDetails(err);
      setErrorReview(
        isAnyMissingKeyError(err)
          ? `مفتاح ${getMissingKeyVarName(provider)} غير مضبوط لتشغيل (${getProviderLabelArabic(provider)}).`
          : `خطأ في المراجعة النهائية: ${apiErr.rawLine}`
      );
    } finally {
      setLoadingReview(false);
    }
  };

  const handleRunAllSupport = async (facadeOverride?: AgentFacadeProposal | null) => {
    const plan = getSelectedPlan();
    const brief = activeSession.brief;
    if (!plan || !brief || isUnconfirmedUpload) return;

    const facade =
      facadeOverride !== undefined
        ? facadeOverride
        : activeSession.selectedFacadeId
        ? activeSession.facades[activeSession.selectedFacadeId] || null
        : null;
    const useProvider = activeProviderHasKey && plan.source !== 'local_engine';

    const [sbcRes, boqRes] = await Promise.all([
      runSBC(plan, brief, useProvider, activeProvider),
      runBOQ(plan, brief, facade, useProvider, activeProvider),
    ]);

    await runReview(brief, plan, facade, boqRes, sbcRes, useProvider, activeProvider);
  };

  const handleSelectFacade = async (styleId: FacadeStyleType) => {
    const facade = activeSession.facades[styleId] || null;
    patchSession((s) => ({
      ...s,
      selectedFacadeId: styleId,
      activeStep: 'support',
    }));
    await handleRunAllSupport(facade);
  };

  const selectedPlan = getSelectedPlan();

  return (
    <section id="multi-agent-studio" className="no-print space-y-5">
      <WorkflowStepper
        session={activeSession}
        sessions={sessions}
        activeStep={activeSession.activeStep}
        hasClientKey={clientKeyAvailable}
        hasOpenAIKey={openAIKeyAvailable}
        textProvider={activeProvider}
        onChangeProvider={(provider) => {
          patchSession((s) => ({ ...s, textProvider: provider }));
          setErrorBrief(null);
          setErrorPlanA(null);
          setErrorPlanB(null);
          setErrorSBC(null);
          setErrorBOQ(null);
          setErrorReview(null);
        }}
        onSelectStep={(step: WorkflowStepId) => patchSession((s) => ({ ...s, activeStep: step }))}
        onSelectSession={(id) => setActiveSessionId(id)}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
      />

      {/* Step 1: Brief (Client Requirements + Orchestrator) */}
      {activeSession.activeStep === 'brief' && (
        <ClientRequirementsForm
          landData={landData}
          requirements={activeSession.requirements}
          isGenerating={loadingBrief}
          errorMessage={errorBrief}
          hasClientKey={activeProviderHasKey}
          providerLabel={activeProviderLabel}
          onChange={(next: ClientRequirements) =>
            patchSession((s) => ({
              ...s,
              requirements: next,
              includeNeoClassicFacade: next.includeNeoClassicFacade,
            }))
          }
          onRunGemini={() => handleRunOrchestrator('provider')}
          onRunLocal={() => handleRunOrchestrator('local')}
          onOpenReviewTable={onOpenReviewTable}
        />
      )}

      {/* Step 2: Confirm Unified Design Brief */}
      {activeSession.activeStep === 'confirm' && activeSession.brief && (
        <DesignBriefConfirmCard
          brief={activeSession.brief}
          isConfirmed={activeSession.briefConfirmed}
          isRegenerating={loadingBrief}
          isGeneratingPlans={loadingPlanA || loadingPlanB}
          errorMessage={errorBrief}
          onUpdateBrief={(updated) => patchSession((s) => ({ ...s, brief: updated }))}
          onRegenerateBrief={() => handleRunOrchestrator('provider')}
          onConfirmAndGeneratePlans={handleConfirmAndGeneratePlans}
        />
      )}

      {/* Step 3 & 4: Dual Plan Comparison & Selection */}
      {(activeSession.activeStep === 'plans' || activeSession.activeStep === 'select') &&
        activeSession.brief && (
          <DualPlanComparison
            brief={activeSession.brief}
            planA={activeSession.planA}
            planB={activeSession.planB}
            selectedPlanId={activeSession.selectedPlanId}
            isLoadingA={loadingPlanA}
            isLoadingB={loadingPlanB}
            errorA={errorPlanA}
            errorB={errorPlanB}
            onRegenerateA={() =>
              runSinglePlanner('plan_a_functional', activeSession.brief!, true, activeProvider)
            }
            onRegenerateB={() =>
              runSinglePlanner('plan_b_maximize', activeSession.brief!, true, activeProvider)
            }
            onRegenerateBoth={async () => {
              await Promise.allSettled([
                runSinglePlanner('plan_a_functional', activeSession.brief!, true, activeProvider),
                runSinglePlanner('plan_b_maximize', activeSession.brief!, true, activeProvider),
              ]);
            }}
            onSelectPlan={handleSelectPlan}
          />
        )}

      {/* Step 5: Parallel Facade Agents on Selected Plan (ALWAYS Gemini) */}
      {activeSession.activeStep === 'facades' && selectedPlan && activeSession.brief && (
        <FacadeStudioPanel
          selectedPlan={selectedPlan}
          facades={activeSession.facades}
          selectedFacadeId={activeSession.selectedFacadeId}
          includeNeoClassic={activeSession.includeNeoClassicFacade}
          loadingMap={facadeLoading}
          errorsMap={facadeErrors}
          onToggleNeoClassic={(val) =>
            patchSession((s) => ({ ...s, includeNeoClassicFacade: val }))
          }
          onGenerateAllFacades={() => handleGenerateAllFacades(selectedPlan)}
          onRegenerateFacade={(st) =>
            runSingleFacade(st, selectedPlan, activeSession.brief!, true)
          }
          onSelectFacade={handleSelectFacade}
        />
      )}

      {/* Step 6 & 7: Supporting Agents & Export Gate */}
      {(activeSession.activeStep === 'support' || activeSession.activeStep === 'export') &&
        selectedPlan &&
        activeSession.brief && (
          <SupportAgentsPanel
            sbcReport={activeSession.sbcReport}
            boqReport={activeSession.boqReport}
            finalReview={activeSession.finalReview}
            loadingSBC={loadingSBC}
            loadingBOQ={loadingBOQ}
            loadingReview={loadingReview}
            errorSBC={errorSBC}
            errorBOQ={errorBOQ}
            errorReview={errorReview}
            onRunAllSupport={() => handleRunAllSupport()}
            onRegenerateSBC={() =>
              runSBC(selectedPlan, activeSession.brief!, true, activeProvider)
            }
            onRegenerateBOQ={() => {
              const facade = activeSession.selectedFacadeId
                ? activeSession.facades[activeSession.selectedFacadeId] || null
                : null;
              runBOQ(selectedPlan, activeSession.brief!, facade, true, activeProvider);
            }}
            onRegenerateReview={() => {
              const facade = activeSession.selectedFacadeId
                ? activeSession.facades[activeSession.selectedFacadeId] || null
                : null;
              runReview(
                activeSession.brief!,
                selectedPlan,
                facade,
                activeSession.boqReport,
                activeSession.sbcReport,
                true,
                activeProvider
              );
            }}
            onExportDXF={onExportDXF}
            onPrintPDF={onPrintPDF}
          />
        )}
    </section>
  );
};
