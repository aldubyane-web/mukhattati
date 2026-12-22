import { BlueprintOption, FacadeOption, LandDocumentData } from '../types';
import { AgentFacadeProposal, AgentPlanVariant, DesignBrief } from '../types/agents';

/**
 * Converts an AgentFacadeProposal to the legacy FacadeOption shape so existing
 * Blueprint3DRenders, BOQDetailView, SBCReportView, and DXF/PDF exporters stay synced.
 */
export function convertProposalToFacadeOption(proposal: AgentFacadeProposal): FacadeOption {
  return {
    id: proposal.styleId,
    name: proposal.name,
    styleTag: proposal.styleTag,
    description: proposal.description,
    materials: proposal.materials,
    colorPalette: proposal.colorPalette,
    relativeCostLabel: proposal.relativeCostLabel,
    finishingTierLabel: proposal.finishingTierLabel,
    costMultiplier: proposal.costMultiplier,
    estimatedFacadeCostSAR: proposal.estimatedFacadeCostSAR,
    massingStyle: {
      hasCantileverBlocks: proposal.styleId !== 'neoclassic_luxury',
      hasLinearLEDLighting: proposal.styleId !== 'neoclassic_luxury',
      hasNeoclassicColumnsAndFrames: proposal.styleId === 'neoclassic_luxury',
      hasMashrabiyaAndCrest: proposal.styleId === 'saudi_heritage_luxury',
      glazingRatioLabel: proposal.glazingRatioLabel,
    },
    technicalNotes: proposal.technicalNotes,
    elevationSvgUrl: proposal.elevationSvgUrl,
    source: proposal.source === 'gemini' ? 'gemini' : 'fallback',
  };
}

/**
 * Merges a chosen AgentPlanVariant (and optional selected AgentFacadeProposal) into a
 * BlueprintOption compatible with existing 2D CAD visualizer, 3D viewer, and DXF/PDF exporters.
 */
export function convertVariantToBlueprintOption(
  variant: AgentPlanVariant,
  brief: DesignBrief,
  baseOption?: BlueprintOption,
  facadeProposal?: AgentFacadeProposal | null
): BlueprintOption {
  const rate =
    brief.budgetTier === 'economical' ? 2150 : brief.budgetTier === 'luxury' ? 3600 : 2750;
  const estTotal = Math.round(variant.builtUpAreaTotal * rate * 1.15);
  const estSkeleton = Math.round(estTotal * 0.42);
  const estFinishing = Math.max(0, estTotal - estSkeleton);

  const mappedOptionId: 'optimal' | 'economical' | 'premium' =
    brief.budgetTier === 'economical'
      ? 'economical'
      : brief.budgetTier === 'luxury'
      ? 'premium'
      : 'optimal';

  const selectedFacade = facadeProposal
    ? convertProposalToFacadeOption(facadeProposal)
    : baseOption?.selectedFacade;

  return {
    ...(baseOption || {
      id: mappedOptionId,
      features: variant.pros,
      estimatedDurationMonths: brief.targetFloors >= 3 ? 14 : 11,
      structuralEfficiency: 'تصميم أولي متوازن',
      energyEfficiencyScore: 90,
      considerations: variant.tradeoffs,
      sbcComplianceRate: 100,
      architecturalStyle: 'تصميم مفاهيمي أولي',
      recommendedFor: 'مسودة مفاهيم أولية',
    }),
    id: mappedOptionId,
    title: variant.title,
    subtitle: variant.strategy,
    designPhilosophy: variant.rationale,
    builtUpAreaTotal: variant.builtUpAreaTotal,
    groundFloorFootprint: variant.groundFootprintM2,
    actualCoveragePercentage: variant.coveragePct,
    estimatedCostPerM2: rate,
    estimatedTotalCostSAR: estTotal,
    estimatedCostSkeletonSAR: estSkeleton,
    estimatedCostFinishingSAR: estFinishing,
    floors: variant.floors,
    pros: variant.pros,
    considerations: variant.tradeoffs,
    selectedFacade,
    architecturalStyle: selectedFacade ? `${selectedFacade.name} — ${selectedFacade.styleTag}` : variant.strategy,
  };
}

export function buildLandDataFromBrief(
  brief: DesignBrief,
  existing?: LandDocumentData
): LandDocumentData {
  return {
    ...(existing || {
      documentType: 'both',
      zoning: brief.zoning,
      zoningArabic: brief.zoningArabic,
      zoningReason: brief.summary,
      boundaries: {
        north: { direction: 'north', directionArabic: 'شمالاً', length: brief.dimensions.northM, boundaryType: 'street', requiredSetback: brief.setbacksM.north, actualSetback: brief.setbacksM.north },
        south: { direction: 'south', directionArabic: 'جنوباً', length: brief.dimensions.southM, boundaryType: 'neighbor', requiredSetback: brief.setbacksM.south, actualSetback: brief.setbacksM.south },
        east: { direction: 'east', directionArabic: 'شرقاً', length: brief.dimensions.eastM, boundaryType: 'neighbor', requiredSetback: brief.setbacksM.east, actualSetback: brief.setbacksM.east },
        west: { direction: 'west', directionArabic: 'غرباً', length: brief.dimensions.westM, boundaryType: 'neighbor', requiredSetback: brief.setbacksM.west, actualSetback: brief.setbacksM.west },
      },
      notes: [],
    }),
    city: brief.city,
    neighborhood: brief.neighborhood,
    plotNumber: brief.plotNumber,
    planNumber: brief.planNumber,
    licenseNumber: brief.licenseNumber,
    deedNumber: brief.deedNumber,
    totalArea: brief.plotAreaM2,
    zoning: brief.zoning,
    zoningArabic: brief.zoningArabic,
    allowedCoveragePercentage: brief.maxCoveragePct,
    floorAreaRatioFAR: brief.maxFAR,
    maxFloors: brief.maxFloors,
    maxHeightMeters: brief.maxHeightM,
    parkingSpotsRequired: brief.parkingRequired,
    boundaries: {
      north: {
        ...(existing?.boundaries?.north || { direction: 'north', directionArabic: 'شمالاً', boundaryType: 'street' }),
        length: brief.dimensions.northM,
        streetWidth: brief.streetWidths.north || existing?.boundaries?.north?.streetWidth,
        requiredSetback: brief.setbacksM.north,
        actualSetback: brief.setbacksM.north,
      },
      south: {
        ...(existing?.boundaries?.south || { direction: 'south', directionArabic: 'جنوباً', boundaryType: 'neighbor' }),
        length: brief.dimensions.southM,
        streetWidth: brief.streetWidths.south || existing?.boundaries?.south?.streetWidth,
        requiredSetback: brief.setbacksM.south,
        actualSetback: brief.setbacksM.south,
      },
      east: {
        ...(existing?.boundaries?.east || { direction: 'east', directionArabic: 'شرقاً', boundaryType: 'neighbor' }),
        length: brief.dimensions.eastM,
        streetWidth: brief.streetWidths.east || existing?.boundaries?.east?.streetWidth,
        requiredSetback: brief.setbacksM.east,
        actualSetback: brief.setbacksM.east,
      },
      west: {
        ...(existing?.boundaries?.west || { direction: 'west', directionArabic: 'غرباً', boundaryType: 'neighbor' }),
        length: brief.dimensions.westM,
        streetWidth: brief.streetWidths.west || existing?.boundaries?.west?.streetWidth,
        requiredSetback: brief.setbacksM.west,
        actualSetback: brief.setbacksM.west,
      },
    },
  };
}
