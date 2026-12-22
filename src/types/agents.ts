import { FloorPlan, FacadeStyleType, LandDocumentData, RoomOpeningType, ZoningType } from '../types';

export const CONCEPT_DISCLAIMER_AR =
  'مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص';

export type TextAgentProvider = 'gemini' | 'openai';

export type AgentSource = 'gemini' | 'openai' | 'local_engine';

export type BudgetTierId = 'economical' | 'medium' | 'luxury';

export type WorkflowStepId =
  | 'brief'
  | 'confirm'
  | 'plans'
  | 'select'
  | 'facades'
  | 'support'
  | 'export';

export interface ClientRequirements {
  targetFloors: number;
  bedroomsCount: number;
  majlisType: 'men_only' | 'men_and_women' | 'open_family';
  hasDriverRoom: boolean;
  hasMaidRoom: boolean;
  hasElevator: boolean;
  hasPool: boolean;
  parkingSpacesDesired: number;
  budgetTier: BudgetTierId;
  stylePreference: FacadeStyleType;
  includeNeoClassicFacade: boolean;
  notes: string;
}

export interface TargetRoomRequirement {
  name: string;
  floor: 'ground' | 'first' | 'roof' | 'basement';
  approxAreaM2: number;
  priority: 'essential' | 'recommended' | 'optional';
}

export interface DesignBrief {
  projectTitle: string;
  city: string;
  neighborhood: string;
  plotNumber: string;
  planNumber: string;
  licenseNumber: string;
  deedNumber: string;
  zoning: ZoningType;
  zoningArabic: string;
  plotAreaM2: number;
  dimensions: {
    northM: number;
    southM: number;
    eastM: number;
    westM: number;
  };
  setbacksM: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
  maxCoveragePct: number;
  upperFloorCoveragePct?: number | null;
  maxFAR: number;
  maxFloors: number;
  maxHeightM: number;
  parkingRequired: number;
  targetFloors: number;
  maxGroundFootprintM2: number;
  estimatedMaxBUAM2: number;
  budgetTier: BudgetTierId;
  budgetTierArabic: string;
  targetRooms: TargetRoomRequirement[];
  streetWidths: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
  specialConditions?: string[];
  constraintsNotes: string[];
  summary: string;
  disclaimer: string;
  source: AgentSource;
  generatedAt: string;
}

export type PlanAgentId = 'plan_a_functional' | 'plan_b_maximize';

export interface AgentPlanVariant {
  id: PlanAgentId;
  agentName: string;
  badge: string;
  title: string;
  strategy: string;
  rationale: string;
  builtUpAreaTotal: number;
  groundFootprintM2: number;
  coveragePct: number;
  efficiencyScore: number; // 0-100
  circulationRatioPct: number;
  maxHeightEstimateM: number;
  providedParkingSpaces: number;
  envelopeWidthM?: number;
  envelopeDepthM?: number;
  floorHeightsM?: {
    ground: number;
    first?: number;
    roof?: number;
  };
  floors: FloorPlan[];
  pros: string[];
  tradeoffs: string[];
  disclaimer: string;
  source: AgentSource;
  generatedAt: string;
}

export interface MaterialPaletteItem {
  name: string;
  role: string;
  hex: string;
  sbcNote?: string;
}

export interface FacadeOpeningSpec {
  id: string;
  type: RoomOpeningType;
  label: string;
  roomName: string;
  offsetM: number; // meters from west/left edge of building facade
  widthM: number;
  heightM: number;
  sillHeightM: number;
}

export interface FacadeTechnicalSpec {
  frontageM: number;
  buildingWidthM: number;
  depthM: number;
  floorCount: number;
  floorHeights: {
    floorId: 'ground' | 'first' | 'roof' | 'basement';
    label: string;
    heightM: number;
    isAnnex?: boolean;
  }[];
  parapetHeightM: number;
  totalHeightM: number;
  styleName: string;
  materialsSummary: string[];
  groundOpenings: FacadeOpeningSpec[];
  upperWindowCount: number;
  imagePrompt: string;
}

export interface AgentFacadeProposal {
  styleId: FacadeStyleType;
  agentName: string;
  name: string;
  styleTag: string;
  description: string;
  designRationale: string;
  lightingStrategy: string;
  materials: string[];
  materialPalette: MaterialPaletteItem[];
  colorPalette: {
    primaryHex: string;
    secondaryHex: string;
    accentHex: string;
    glassHex: string;
    paletteNames: string[];
  };
  finishingTier: BudgetTierId;
  finishingTierLabel: string;
  relativeCostLabel: string;
  costMultiplier: number;
  estimatedFacadeCostSAR: number;
  glazingRatioLabel: string;
  technicalNotes: string;
  elevationSvgUrl: string;
  perspective3DSvgUrl: string;
  facadeSpec?: FacadeTechnicalSpec;
  disclaimer: string;
  source: AgentSource;
  generatedAt: string;
}

export type ComplianceCheckStatus =
  | 'pass_preliminary'
  | 'review_needed'
  | 'potential_issue';

export interface PreliminarySBCFinding {
  number: number;
  codeRef: string;
  category: string;
  requirement: string;
  actualValue: string;
  status: ComplianceCheckStatus;
  note: string;
}

export interface PreliminarySBCReport {
  agentName: string;
  overallStatus: 'preliminary_pass' | 'needs_engineer_review' | 'issues_detected';
  overallSummary: string;
  checkedConstraints: {
    setbacksStatus: ComplianceCheckStatus;
    heightsStatus: ComplianceCheckStatus;
    coverageStatus: ComplianceCheckStatus;
    parkingStatus: ComplianceCheckStatus;
  };
  findings: PreliminarySBCFinding[];
  mandatoryEngineerChecks: string[];
  disclaimer: string;
  source: AgentSource;
  generatedAt: string;
}

export interface MultiTierBOQItem {
  id: string;
  itemNumber: string;
  category: string;
  name: string;
  unit: string;
  quantity: number;
  economicalUnitPriceSAR: number;
  mediumUnitPriceSAR: number;
  luxuryUnitPriceSAR: number;
  economicalTotalSAR: number;
  mediumTotalSAR: number;
  luxuryTotalSAR: number;
  sbcRef?: string;
}

export interface TierSummaryTotals {
  tier: BudgetTierId;
  labelArabic: string;
  subtotalBeforeVAT: number;
  vatAmount15: number;
  totalWithVAT: number;
  costPerM2WithVAT: number;
  specHighlight: string;
}

export interface MultiTierBOQReport {
  agentName: string;
  planTitle: string;
  builtUpAreaM2: number;
  facadeStyleName?: string;
  facadeMultiplierApplied: number;
  items: MultiTierBOQItem[];
  tiers: {
    economical: TierSummaryTotals;
    medium: TierSummaryTotals;
    luxury: TierSummaryTotals;
  };
  assumptions: string[];
  disclaimer: string;
  source: AgentSource;
  generatedAt: string;
}

export type WarningSeverity = 'high' | 'medium' | 'low';

export interface ReviewWarning {
  id: string;
  severity: WarningSeverity;
  scope:
    | 'plan_facade'
    | 'plan_boq'
    | 'facade_boq'
    | 'brief_alignment'
    | 'sbc_note'
    | 'plan_openings'
    | 'plan_coverage';
  title: string;
  detail: string;
  recommendation: string;
}

export interface FinalReviewReport {
  agentName: string;
  consistencyScore: number; // 0-100 conceptual coherence score
  readyForConceptExport: boolean;
  executiveSummary: string;
  checksPerformed: string[];
  warnings: ReviewWarning[];
  disclaimer: string;
  source: AgentSource;
  generatedAt: string;
}

export interface AgentSession {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  sourceLandData?: LandDocumentData;
  requirements: ClientRequirements;
  textProvider: TextAgentProvider;
  brief: DesignBrief | null;
  briefConfirmed: boolean;
  planA: AgentPlanVariant | null;
  planB: AgentPlanVariant | null;
  selectedPlanId: PlanAgentId | null;
  includeNeoClassicFacade: boolean;
  facades: Partial<Record<FacadeStyleType, AgentFacadeProposal>>;
  selectedFacadeId: FacadeStyleType | null;
  sbcReport: PreliminarySBCReport | null;
  boqReport: MultiTierBOQReport | null;
  finalReview: FinalReviewReport | null;
  activeStep: WorkflowStepId;
}

export const DEFAULT_CLIENT_REQUIREMENTS: ClientRequirements = {
  targetFloors: 2,
  bedroomsCount: 4,
  majlisType: 'men_and_women',
  hasDriverRoom: true,
  hasMaidRoom: true,
  hasElevator: false,
  hasPool: false,
  parkingSpacesDesired: 2,
  budgetTier: 'medium',
  stylePreference: 'modern_luxury',
  includeNeoClassicFacade: true,
  notes: '',
};

export function getBudgetTierArabic(tier: BudgetTierId): string {
  switch (tier) {
    case 'economical':
      return 'اقتصادي';
    case 'medium':
      return 'متوسط';
    case 'luxury':
      return 'فاخر';
  }
}
