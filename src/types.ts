export type ZoningType = 'residential' | 'commercial' | 'markets_centers' | 'malls_public';

export type ExtractedFloorType =
  | 'basement'
  | 'ground'
  | 'first'
  | 'typical'
  | 'annex'
  | 'commercial_shops'
  | 'other';

export interface ExtractedComponentItem {
  id: string;
  name: string;
  floorType: ExtractedFloorType;
  areaM2: number | null;
  unitsCount: number | null;
  usage: string;
  notes?: string;
}

export interface BoundaryInfo {
  direction: 'north' | 'south' | 'east' | 'west';
  directionArabic: string;
  length: number; // in meters (0 if not mentioned / unclear)
  boundaryType: 'street' | 'neighbor' | 'passage' | 'public_park';
  boundaryTypeArabic?: string;
  streetWidth?: number; // in meters if boundaryType === 'street'
  streetName?: string;
  neighborName?: string;
  isCommercialStreet?: boolean;
  requiredSetback: number; // in meters according to SBC
  actualSetback: number;
  printedSetback?: number | null; // literal setback printed in uploaded document if any
  literalDescription?: string; // raw description verbatim if provided
}

export interface NetFloorAreas {
  groundM2: number;
  firstM2: number;
  roofAnnexM2: number;
  totalM2: number;
}

export interface LandDocumentData {
  documentType: 'qarar_masahi' | 'building_license' | 'both' | 'manual';
  documentNumber?: string;
  licenseNumber?: string;
  plotNumber: string;
  planNumber: string;
  neighborhood: string;
  city: string;
  totalArea: number; // in square meters (0 if missing/unconfirmed)
  deedNumber?: string;
  ownerName?: string;
  zoning: ZoningType;
  zoningArabic: string;
  zoningReason: string;
  buildingTypeLiteral?: string;
  totalBuiltUpAreaM2?: number | null;
  totalUnitsCount?: number | null;
  extractedComponents?: ExtractedComponentItem[];
  literalSetbacksMentioned?: boolean;
  isUserConfirmed?: boolean;
  missingOrUnclearFields?: string[];
  rawDocumentSummary?: string;
  boundaries: {
    north: BoundaryInfo;
    south: BoundaryInfo;
    east: BoundaryInfo;
    west: BoundaryInfo;
  };
  allowedCoveragePercentage: number; // e.g. 60% for residential, 65% for commercial (ground floor)
  upperFloorCoveragePercentage?: number | null; // e.g. 65% for first/typical floors, null if unreadable/not stated
  maxFloors: number; // e.g. 2.5 (Ground + 1 + Roof annex 50%)
  maxHeightMeters: number;
  floorAreaRatioFAR: number;
  parkingSpotsRequired: number;
  specialConditions?: string[]; // verbatim special conditions written in permit/survey docs
  netFloorAreas?: NetFloorAreas;
  sbcCodesApplied?: string[];
  extractedByAI?: boolean;
  commercialShopsConfig?: CommercialShopsConfig;
  notes: string[];
}

export interface StaircaseEngineeringDetails {
  flightWidthM: number; // e.g. 1.20m (>= 1.10m SBC)
  risersCount: number; // e.g. 20 risers (10 per flight)
  riserHeightCm: number; // e.g. 16.5 cm (15 - 17.5 cm SBC)
  treadDepthCm: number; // e.g. 28.0 cm (>= 28 cm SBC)
  waistSlabThicknessCm: number; // e.g. 16 cm (15 - 18 cm RC)
  landingWidthM: number; // e.g. 2.50m
  landingDepthM: number; // e.g. 1.20m (>= flight width)
  handrailHeightM: number; // e.g. 1.00m
  stringerBeamDim: string; // e.g. "20x60 cm"
  reinforcementMain: string; // e.g. "7 T14 / m"
  reinforcementSecondary: string; // e.g. "5 T10 / m"
}

export interface KitchenErgonomicsDetails {
  clearAisleWidthM: number; // e.g. 1.20m (>= 1.20m SBC circulation clearance)
  counterDepthM: number; // e.g. 0.60m standard counter
  workTrianglePerimeterM: number; // e.g. 5.8m (optimal 4.0 - 7.9m)
  doorClearanceWidthM: number; // e.g. 0.90m - 1.00m
  dirtyKitchenIncluded: boolean;
  ventilationDuctDim: string; // e.g. "30x30 cm dedicated exhaust"
}

export type RoomWallSide = 'north' | 'south' | 'east' | 'west';
export type RoomOpeningType = 'main_door' | 'door' | 'window' | 'garage' | 'shopfront';

export interface RoomOpening {
  id: string;
  roomId?: string;
  roomName?: string;
  type: RoomOpeningType;
  wall: RoomWallSide; // 'north' = front street facade
  offsetM: number; // distance in meters from start of that wall (left->right for N/S, top->bottom for E/W)
  widthM: number;
  heightM: number;
  sillHeightM?: number;
}

export interface RoomGeometryM {
  xM: number; // meters from NW (top-left) corner of buildable envelope
  yM: number;
  widthM: number;
  heightM: number;
  polygonM?: { x: number; y: number }[];
  openings: RoomOpening[];
}

export interface RoomZone {
  id: string;
  name: string;
  category: 'reception' | 'living' | 'bedroom' | 'service' | 'circulation' | 'outdoor' | 'commercial_shop' | 'office' | 'parking' | 'courtyard';
  areaM2: number;
  dimensions: string; // e.g. "5.0m x 4.2m"
  x: number; // normalized relative coordinate (0 to 100)
  y: number; // normalized relative coordinate (0 to 100)
  width: number; // normalized relative width (0 to 100)
  height: number; // normalized relative height (0 to 100)
  color: string;
  floor: 'ground' | 'first' | 'roof' | 'basement';
  geometryM?: RoomGeometryM;
  features?: string[];
  staircaseDetails?: StaircaseEngineeringDetails;
  kitchenDetails?: KitchenErgonomicsDetails;
}

export interface FloorPlan {
  floorId: 'ground' | 'first' | 'roof' | 'basement';
  floorNameArabic: string;
  builtUpArea: number; // in m²
  envelopeWidthM?: number; // real buildable width in meters (E-W)
  envelopeDepthM?: number; // real buildable depth in meters (N-S)
  floorHeightM?: number; // floor-to-floor height in meters
  rooms: RoomZone[];
  description: string;
}

export interface BOQItem {
  id: string;
  itemNumber: string;
  category: string;
  name: string;
  specifications: string;
  unit: string; // م³, م², م.ط, كجم, نقطة, مقطوعية, عدد
  quantity: number;
  unitPriceSAR: number;
  totalPriceSAR: number;
  sbcCodeReference?: string;
}

export interface BOQSummary {
  items: BOQItem[];
  subtotalBeforeVATSAR: number; // المبلغ الإجمالي قبل الضريبة
  vatRate: number; // 0.15 (15%)
  vatAmountSAR: number; // قيمة ضريبة القيمة المضافة
  totalWithVATSAR: number; // المجموع النهائي شامل الضريبة (15%)
  currency: string; // 'SAR' / 'ر.س'
  breakdownByCategory: {
    category: string;
    subtotalSAR: number;
    percentage: number;
  }[];
  costNotes: string[];
}

export type FacadeStyleType = 'modern_luxury' | 'neoclassic_luxury' | 'saudi_heritage_luxury';

export interface FacadeOption {
  id: FacadeStyleType;
  name: string;
  styleTag: string;
  description: string;
  materials: string[];
  colorPalette: {
    primaryHex: string;
    secondaryHex: string;
    accentHex: string;
    glassHex: string;
    paletteNames: string[];
  };
  relativeCostLabel: string;
  finishingTierLabel?: string;
  costMultiplier: number;
  estimatedFacadeCostSAR: number;
  massingStyle: {
    hasCantileverBlocks: boolean;
    hasLinearLEDLighting: boolean;
    hasNeoclassicColumnsAndFrames: boolean;
    hasMashrabiyaAndCrest: boolean;
    glazingRatioLabel: string;
  };
  technicalNotes: string;
  elevationSvgUrl?: string;
  source?: 'gemini' | 'fallback';
}

export interface BlueprintOption {
  id: 'optimal' | 'economical' | 'premium';
  title: string;
  subtitle: string;
  designPhilosophy: string;
  features: string[];
  builtUpAreaTotal: number; // BUA in m²
  groundFloorFootprint: number; // Footprint in m²
  actualCoveragePercentage: number;
  estimatedCostPerM2: number; // in SAR
  estimatedTotalCostSAR: number;
  estimatedCostSkeletonSAR: number; // عظم
  estimatedCostFinishingSAR: number; // تشطيب
  estimatedDurationMonths: number;
  structuralEfficiency: string;
  energyEfficiencyScore: number; // out of 100
  floors: FloorPlan[];
  pros: string[];
  considerations: string[];
  sbcComplianceRate: number; // 100%
  architecturalStyle: string;
  recommendedFor: string;
  tierLabelArabic?: string;
  tierTechnicalSummary?: string;
  netFloorAreasBreakdown?: NetFloorAreas;
  selectedFacade?: FacadeOption;
  boq?: BOQSummary;
  renders3D?: {
    exteriorFacadeUrl: string;
    exteriorNightFacadeUrl?: string;
    interiorLivingOrShopsUrl: string;
    birdsEyeViewUrl: string;
    architecturalStyleDetails: string;
    buildingTypeTag: string; // e.g. "فيلا سكنية عائلية" | "مجمع تجاري ومحلات" | "مبنى تجاري وسكني مختلط"
    facadeCallouts?: {
      id: string;
      title: string;
      roomRef: string;
      description: string;
      xPercent: number;
      yPercent: number;
    }[];
    viewDescriptions: {
      exterior: string;
      interior: string;
      aerial: string;
    };
  };
}

export interface CommercialShopsConfig {
  hasCommercialStreet: boolean;
  enabled: boolean; // whether the owner chose to include commercial shops on the commercial street
  shopCount: number; // e.g. 2, 3, 4 shops
  shopDepthMeters: number; // e.g. 6m - 10m
  shopWidthMeters: number; // e.g. 4m - 6m
  totalShopsAreaM2: number;
  mezzanineAllowed: boolean;
  frontSetbackApplied: number; // 4m - 6m for commercial corridor
  parkingSpacesFront: number;
  facadeStyle: 'modern_glass' | 'traditional_najdi_retail' | 'sleek_stone_commercial';
}

export interface SBCComplianceItem {
  codeNumber: string; // e.g. "SBC 201 - بند 504"
  category: string;
  description: string;
  requiredStandard: string;
  actualImplemented: string;
  status: 'compliant' | 'warning' | 'non_compliant';
  legalReference: string;
}

export interface SBCFullReport {
  overallStatus: '100%_compliant';
  complianceScore: number;
  zoningClassification: string;
  siteAnalysisSummary: string;
  setbackSummary: {
    direction: string;
    streetWidth: number;
    requiredSetback: number;
    actualSetback: number;
    ruleApplied: string;
  }[];
  heightAndDensitySummary: {
    parameter: string;
    allowed: string;
    actual: string;
    status: string;
  }[];
  complianceChecklist: SBCComplianceItem[];
  fireSafetyRequirements: string[];
  parkingRequirements: {
    requiredSpaces: number;
    providedSpaces: number;
    calculationBasis: string;
  };
  environmentalStandards: string[];
  officialRecommendations: string[];
  verificationStamp: {
    engineerName: string;
    licenseNumber: string;
    verificationDate: string;
    qrCodeMock: string;
  };
  selectedFacade?: FacadeOption;
  boqSummary?: BOQSummary;
}

export interface DocumentAnalysisResult {
  landData: LandDocumentData;
  blueprints: {
    optimal: BlueprintOption;
    economical: BlueprintOption;
    premium: BlueprintOption;
  };
  sbcReport: SBCFullReport;
  rawTextExtracted?: string;
  aiAnalysisSummary: string;
  extractionSource?: 'ai_vision' | 'preset' | 'manual';
  needsClarification?: boolean;
  needsReview?: boolean;
  extractedData?: Partial<LandDocumentData>;
  missingFields?: string[];
  clarificationMessage?: string;
  warningMessage?: string;
  partialLandData?: Partial<LandDocumentData>;
}
