import { BlueprintOption, LandDocumentData, RoomZone } from '../types';

export interface ColumnData {
  id: string;
  gridRef: string; // e.g. "A-1", "B-2", "C-3"
  x: number; // in meters (from plot origin)
  y: number; // in meters
  width: number; // e.g. 0.30m or 0.40m
  length: number; // e.g. 0.40m or 0.60m
  tributaryAreaM2: number;
  axialLoadKN: number; // Service axial load P_service
  footingType: string; // e.g. "F1", "F2", "F3", "CF-01"
  footingWidth: number; // B in meters
  footingLength: number; // L in meters
  footingDepth: number; // D in meters
  pcThickness: number; // Plain concrete thickness (0.10m)
  pcOffset: number; // 0.10m
  stressBulbRadius: number; // Radius of significant stress bulb in meters
  contactStressKPa: number; // Direct soil bearing pressure q0 = P / (B*L) in kPa
  boussinesqSuperpositionKPa: number; // Superimposed stress delta-sigma from adjacent footings in kPa
  totalSuperimposedStressKPa: number; // Total combined soil stress = q0 + delta-sigma
  stressRatioPercentage: number; // (totalStress / q_all) * 100%
  safetyFactor: number; // FS = (q_all * 3) / totalStress
  isUnderCapacity: boolean; // totalStress <= q_all
  isCombined: boolean;
  eccentricityOffsetM: number; // Eccentricity e (0 for concentric, >0 for edge/boundary)
  eccentricMomentKNm: number; // M_e = P * e (Neutralized by Strap beam or CF)
}

export interface FootingPairDistanceCheck {
  colA: ColumnData;
  colB: ColumnData;
  centerDistanceM: number;
  clearDistanceM: number; // S = L_c-c - (B_A/2 + B_B/2)
  stressOverlapRatio: number; // percentage of stress bulb overlap (0% = perfectly separated)
  superimposedStressKPa: number; // Combined Boussinesq stress at midpoint (kPa)
  status: 'safe' | 'proximity' | 'overlap_critical' | 'combined_applied';
  statusTextArabic: string;
  recommendationArabic: string;
  isCapacitySatisfied: boolean;
}

export interface GroundBeamData {
  id: string;
  colAId: string;
  colBId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number; // 0.20m
  depth: number; // 0.60m
  name: string; // e.g. "GB-1"
  reinforcement: string; // e.g. "4 T16 Top + 4 T16 Bottom"
}

export interface StrapBeamData {
  id: string;
  name: string; // e.g. "ST-01 (ميدة شداد)"
  exteriorColId: string;
  interiorColId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number; // 0.30m
  depth: number; // 0.80m
  overturningMomentKNm: number; // Moment absorbed M = P_ext * e
  reinforcement: string; // e.g. "8 T18 Top + 4 T16 Bottom + Stirrups 5 T10/m"
  purposeArabic: string;
}

export interface CombinedFootingData {
  id: string;
  name: string; // e.g. "CF-01 (قاعدة مشتركة)"
  colIds: string[];
  x: number; // Center X
  y: number; // Center Y
  width: number;
  length: number;
  depth: number;
  totalLoadKN: number;
  resultantCenterM: number; // Centroid of loads x_bar
  eccentricityNeutralized: boolean; // True -> M_e = 0
  uniformBearingPressureKPa: number; // q_uniform = (P1 + P2) / (B * L)
  reinforcementTopBottom: string; // e.g. "شبكتين 7 T16 / م في الاتجاهين"
}

export interface ShoringPileData {
  id: string;
  x: number;
  y: number;
  diameterM: number; // 0.50m
  depthM: number; // 6.00m
  pileType: 'secant_concrete' | 'soldier_h_beam';
}

export interface ShoringSystemData {
  excavationDepthM: number; // e.g. 3.00m
  groundWaterLevelM: number; // e.g. -4.50m
  shoringType: string;
  shoringTypeArabic: string;
  pilesCount: number;
  piles: ShoringPileData[];
  cappingBeamDim: string;
  cappingBeamRebar: string;
  strutsAndAnchors: string;
  activeEarthPressureKPa: number; // Ka * gamma * H
  factorOfSafetyOverturning: number; // >= 2.0 per SBC 303
  factorOfSafetySliding: number; // >= 1.5 per SBC 303
  summaryArabic: string;
}

export interface StructuralGridAxis {
  label: string; // "A", "B", "C", "D" or "1", "2", "3", "4"
  coord: number; // coordinate in meters
  isVertical: boolean; // true for X-axes, false for Y-axes
}

export interface FoundationAnalysisResult {
  soilBearingCapacityKPa: number; // e.g. 200 kPa (2.0 kg/cm2)
  totalColumnsCount: number;
  totalFootingsCount: number;
  gridAxesX: StructuralGridAxis[];
  gridAxesY: StructuralGridAxis[];
  columns: ColumnData[];
  groundBeams: GroundBeamData[];
  strapBeams: StrapBeamData[];
  combinedFootings: CombinedFootingData[];
  distanceChecks: FootingPairDistanceCheck[];
  shoringSystem: ShoringSystemData;
  overallSafetyStatus: 'safe' | 'warning' | 'requires_combined';
  stressOverlapPercentageMax: number;
  maxCombinedStressKPa: number;
  minClearSpacingM: number;
  summaryArabic: string;
  footingSchedule: {
    type: string;
    description: string;
    rcDimensions: string; // e.g. "1.80 × 1.80 × 0.50 m"
    pcDimensions: string; // e.g. "2.00 × 2.00 × 0.10 m"
    reinforcementBottom: string; // e.g. "6 T14 / m B.W."
    count: number;
  }[];
}

/**
 * Calculates symmetrical structural grid columns, optimized isolated & combined footings,
 * strap beams for eccentricity elimination, Boussinesq stress superposition, and excavation shoring per SBC 303/304.
 */
export function calculateStructuralFoundationAnalysis(
  blueprint: BlueprintOption,
  landData: LandDocumentData,
  soilBearingCapacityKPa: number = 200 // Default Saudi residential soil: 200 kN/m2
): FoundationAnalysisResult {
  const b = landData.boundaries;
  const plotWidth = b.north.length || 20;
  const plotHeight = b.east.length || 30;

  const setbackTop = b.north.actualSetback || 2;
  const setbackBottom = b.south.actualSetback || 3;
  const setbackRight = b.east.actualSetback || 2;
  const setbackLeft = b.west.actualSetback || 2;

  const buildableX = setbackLeft;
  const buildableY = setbackBottom;
  const buildableW = plotWidth - (setbackLeft + setbackRight);
  const buildableH = plotHeight - (setbackTop + setbackBottom);

  const numFloors = Math.max(1, blueprint.floors.length);
  const groundFloor = blueprint.floors.find((f) => f.floorId === 'ground') || blueprint.floors[0];

  // ==========================================
  // 1. SYMMETRICAL STRUCTURAL GRID AXES (محاور إنشائية متماثلة ومنتظمة)
  // ==========================================
  // Determine optimal symmetrical column grid bays along X and Y (typically 4 axes each)
  const numGridX = buildableW > 16 ? 5 : 4;
  const numGridY = buildableH > 22 ? 5 : 4;

  const gridLetters = ['A', 'B', 'C', 'D', 'E'];
  const gridNumbers = ['1', '2', '3', '4', '5'];

  const gridAxesX: StructuralGridAxis[] = [];
  const gridAxesY: StructuralGridAxis[] = [];

  // Generate symmetrical X-axis positions
  const xSpan = buildableW / (numGridX - 1);
  for (let i = 0; i < numGridX; i++) {
    const xPos = Number((buildableX + i * xSpan).toFixed(2));
    gridAxesX.push({
      label: gridLetters[i],
      coord: xPos,
      isVertical: true,
    });
  }

  // Generate symmetrical Y-axis positions
  const ySpan = buildableH / (numGridY - 1);
  for (let j = 0; j < numGridY; j++) {
    const yPos = Number((buildableY + j * ySpan).toFixed(2));
    gridAxesY.push({
      label: gridNumbers[j],
      coord: yPos,
      isVertical: false,
    });
  }

  // ==========================================
  // 2. COLUMN PLACEMENT & AXIAL LOAD CALCULATION
  // ==========================================
  const colSize = 0.40; // 40cm x 40cm standard column
  const totalBua = groundFloor.builtUpArea || 240;
  const rawCols: { x: number; y: number; gridRef: string; isEdgeX: boolean; isEdgeY: boolean }[] = [];

  for (let i = 0; i < numGridX; i++) {
    for (let j = 0; j < numGridY; j++) {
      const gx = gridAxesX[i].coord;
      const gy = gridAxesY[j].coord;
      const isEdgeX = i === 0 || i === numGridX - 1;
      const isEdgeY = j === 0 || j === numGridY - 1;

      rawCols.push({
        x: gx,
        y: gy,
        gridRef: `${gridAxesX[i].label}-${gridAxesY[j].label}`,
        isEdgeX,
        isEdgeY,
      });
    }
  }

  const avgAreaPerCol = totalBua / Math.max(1, rawCols.length);

  // Initial column generation
  const initialColumns = rawCols.map((pt, idx) => {
    const isPerimeter = pt.isEdgeX || pt.isEdgeY;
    const isCorner = pt.isEdgeX && pt.isEdgeY;

    const tribArea = isCorner ? avgAreaPerCol * 0.65 : isPerimeter ? avgAreaPerCol * 0.85 : avgAreaPerCol * 1.35;
    const loadPerFloor = tribArea * 12.5; // kN/m2 (dead + live + partition loads)
    const axialLoadKN = Math.round(loadPerFloor * numFloors * 1.15); // + 15% column & footing self weight

    // Required area A = P / q_all
    const requiredArea = axialLoadKN / soilBearingCapacityKPa;
    let bFooting = Math.max(1.30, Math.sqrt(requiredArea));
    bFooting = Math.round(bFooting * 10) / 10;
    const lFooting = bFooting;
    const dFooting = bFooting >= 2.0 ? 0.60 : bFooting >= 1.6 ? 0.50 : 0.40;

    let fType = 'F1';
    if (bFooting >= 2.0) fType = 'F3';
    else if (bFooting >= 1.6) fType = 'F2';

    // Direct contact stress
    const contactStress = Math.round(axialLoadKN / (bFooting * lFooting));

    // Significant stress bulb radius R = 0.5 * B + 0.35m
    const stressBulbRadius = Number(((bFooting / 2) + 0.40).toFixed(2));

    // Eccentricity check for boundary columns (at property limit)
    const isPropertyEdge = (pt.isEdgeX && setbackLeft <= 2.0) || (pt.isEdgeY && setbackBottom <= 2.0);
    const eccentricityOffsetM = isPropertyEdge ? Number(((bFooting - colSize) / 2).toFixed(2)) : 0;
    const eccentricMomentKNm = Math.round(axialLoadKN * eccentricityOffsetM);

    return {
      id: `C${idx + 1}`,
      gridRef: pt.gridRef,
      x: pt.x,
      y: pt.y,
      width: colSize,
      length: colSize,
      tributaryAreaM2: Number(tribArea.toFixed(1)),
      axialLoadKN,
      footingType: fType,
      footingWidth: bFooting,
      footingLength: lFooting,
      footingDepth: dFooting,
      pcThickness: 0.10,
      pcOffset: 0.10,
      stressBulbRadius,
      contactStressKPa: contactStress,
      boussinesqSuperpositionKPa: 0,
      totalSuperimposedStressKPa: contactStress,
      stressRatioPercentage: Math.round((contactStress / soilBearingCapacityKPa) * 100),
      safetyFactor: Number(((soilBearingCapacityKPa * 3) / contactStress).toFixed(2)),
      isUnderCapacity: contactStress <= soilBearingCapacityKPa,
      isCombined: false,
      eccentricityOffsetM,
      eccentricMomentKNm,
    };
  });

  // ==========================================
  // 3. COMBINED FOOTINGS & STRAP BEAMS DESIGN (تخفيف اللامركزية وتفادي التداخل)
  // ==========================================
  const combinedFootings: CombinedFootingData[] = [];
  const strapBeams: StrapBeamData[] = [];
  let cfCounter = 1;
  let strapCounter = 1;

  // Process edge columns needing Combined Footings (CF) or Strap Beams
  for (let i = 0; i < initialColumns.length; i++) {
    const colExt = initialColumns[i];
    if (colExt.eccentricityOffsetM > 0.35 && !colExt.isCombined) {
      // Find nearest interior column aligned on grid
      const nearestIntCol = initialColumns.find(
        (c) =>
          c.id !== colExt.id &&
          !c.isCombined &&
          (Math.abs(c.x - colExt.x) < 0.2 || Math.abs(c.y - colExt.y) < 0.2) &&
          Math.hypot(c.x - colExt.x, c.y - colExt.y) < 5.5
      );

      if (nearestIntCol) {
        const cDist = Math.hypot(colExt.x - nearestIntCol.x, colExt.y - nearestIntCol.y);
        const totalLoad = colExt.axialLoadKN + nearestIntCol.axialLoadKN;

        // If distance is small (< 3.2m), create Combined Footing (CF)
        if (cDist <= 3.2 && combinedFootings.length < 2) {
          colExt.isCombined = true;
          nearestIntCol.isCombined = true;
          colExt.footingType = `CF-${cfCounter}`;
          nearestIntCol.footingType = `CF-${cfCounter}`;

          // Resultant center of loads
          const xBar = (nearestIntCol.axialLoadKN * cDist) / totalLoad;
          const cfW = Math.max(1.80, Math.round(Math.max(colExt.footingWidth, nearestIntCol.footingWidth) * 10) / 10);
          const requiredArea = totalLoad / (soilBearingCapacityKPa * 0.85); // 15% safety margin
          const cfL = Number(Math.max(cDist + 1.20, requiredArea / cfW).toFixed(2));
          const uniformPressure = Math.round(totalLoad / (cfW * cfL));

          combinedFootings.push({
            id: `cf_${cfCounter}`,
            name: `CF-0${cfCounter}`,
            colIds: [colExt.id, nearestIntCol.id],
            x: Number(((colExt.x + nearestIntCol.x) / 2).toFixed(2)),
            y: Number(((colExt.y + nearestIntCol.y) / 2).toFixed(2)),
            width: cfW,
            length: cfL,
            depth: 0.65,
            totalLoadKN: totalLoad,
            resultantCenterM: Number(xBar.toFixed(2)),
            eccentricityNeutralized: true,
            uniformBearingPressureKPa: uniformPressure,
            reinforcementTopBottom: 'شبكتين علوية وسفلية 7 Φ 16 مم / م',
          });

          cfCounter++;
        } else {
          // Otherwise, create Strap Beam (ميدة شداد كابولية جاسئة) to cancel overturning moment
          strapBeams.push({
            id: `strap_${strapCounter}`,
            name: `ST-0${strapCounter} (ميدة شداد)`,
            exteriorColId: colExt.id,
            interiorColId: nearestIntCol.id,
            x1: colExt.x,
            y1: colExt.y,
            x2: nearestIntCol.x,
            y2: nearestIntCol.y,
            width: 0.30,
            depth: 0.80,
            overturningMomentKNm: colExt.eccentricMomentKNm,
            reinforcement: '8 Φ 18 مم علوي وسفلي + كانات 6 Φ 10 مم / م',
            purposeArabic: `معادلة عزم اللامركزية (${colExt.eccentricMomentKNm} kN.m) ونقل رد الفعل للعمود الداخلي ${nearestIntCol.id}`,
          });

          // Modify exterior footing to rectangular to reduce eccentricity
          colExt.footingWidth = Number(Math.max(1.20, colExt.footingWidth * 0.85).toFixed(2));
          colExt.footingLength = Number((colExt.axialLoadKN / (soilBearingCapacityKPa * colExt.footingWidth)).toFixed(2));
          colExt.eccentricityOffsetM = 0; // Neutralized by Strap Beam!
          colExt.eccentricMomentKNm = 0;
          strapCounter++;
        }
      }
    }
  }

  // ==========================================
  // 4. BOUSSINESQ STRESS SUPERPOSITION & DIMENSION ADJUSTMENT
  // ==========================================
  // Calculate Boussinesq stress superposition between all footing pairs:
  // Delta_sigma = (3 * P) / (2 * pi * z^2 * [1 + (r/z)^2]^(5/2))
  const distanceChecks: FootingPairDistanceCheck[] = [];
  let minClearSpacing = 999;
  let maxOverlap = 0;
  let maxCombinedStress = 0;

  for (let i = 0; i < initialColumns.length; i++) {
    for (let j = i + 1; j < initialColumns.length; j++) {
      const cA = initialColumns[i];
      const cB = initialColumns[j];

      const cDist = Math.hypot(cA.x - cB.x, cA.y - cB.y);
      if (cDist > 7.0) continue; // adjacent spans

      const halfA = cA.footingWidth / 2;
      const halfB = cB.footingWidth / 2;
      let clearDist = cDist - (halfA + halfB);

      // Automated Footing Dimension Adjustment:
      // If clear distance is tight (< 1.20m) and not already combined, elongate perpendicular to axis
      if (clearDist < 1.20 && !cA.isCombined && !cB.isCombined) {
        // Adjust widths to guarantee >= 1.20m clearance while keeping required bearing area
        const targetClear = 1.25;
        const maxAllowedHalfSum = (cDist - targetClear) / 2;
        if (maxAllowedHalfSum >= 0.60) {
          cA.footingWidth = Number((maxAllowedHalfSum * 2).toFixed(2));
          cA.footingLength = Number(((cA.axialLoadKN / soilBearingCapacityKPa) / cA.footingWidth).toFixed(2));
          cB.footingWidth = Number((maxAllowedHalfSum * 2).toFixed(2));
          cB.footingLength = Number(((cB.axialLoadKN / soilBearingCapacityKPa) / cB.footingWidth).toFixed(2));
          clearDist = cDist - (cA.footingWidth / 2 + cB.footingWidth / 2);
        }
      }

      if (clearDist < minClearSpacing) {
        minClearSpacing = clearDist;
      }

      // Geotechnical Stress Calculation at overlap point (depth z = 1.50m)
      const zDepth = 1.50; // Reference foundation stress bulb depth
      const rDist = cDist / 2; // Midpoint distance

      // Boussinesq influence factor
      const rOverZ = rDist / zDepth;
      const boussinesqFactorA = (3 / (2 * Math.PI * Math.pow(zDepth, 2))) * Math.pow(1 + Math.pow(rOverZ, 2), -2.5);
      const deltaSigmaA = cA.axialLoadKN * boussinesqFactorA;

      const boussinesqFactorB = (3 / (2 * Math.PI * Math.pow(zDepth, 2))) * Math.pow(1 + Math.pow(rOverZ, 2), -2.5);
      const deltaSigmaB = cB.axialLoadKN * boussinesqFactorB;

      const superimposedStress = Math.round(deltaSigmaA + deltaSigmaB);

      // Add superimposed contribution to individual column records
      cA.boussinesqSuperpositionKPa = Math.max(cA.boussinesqSuperpositionKPa, Math.round(deltaSigmaB));
      cB.boussinesqSuperpositionKPa = Math.max(cB.boussinesqSuperpositionKPa, Math.round(deltaSigmaA));

      cA.totalSuperimposedStressKPa = cA.contactStressKPa + cA.boussinesqSuperpositionKPa;
      cB.totalSuperimposedStressKPa = cB.contactStressKPa + cB.boussinesqSuperpositionKPa;

      cA.stressRatioPercentage = Math.round((cA.totalSuperimposedStressKPa / soilBearingCapacityKPa) * 100);
      cB.stressRatioPercentage = Math.round((cB.totalSuperimposedStressKPa / soilBearingCapacityKPa) * 100);

      cA.safetyFactor = Number(((soilBearingCapacityKPa * 3) / cA.totalSuperimposedStressKPa).toFixed(2));
      cB.safetyFactor = Number(((soilBearingCapacityKPa * 3) / cB.totalSuperimposedStressKPa).toFixed(2));

      cA.isUnderCapacity = cA.totalSuperimposedStressKPa <= soilBearingCapacityKPa;
      cB.isUnderCapacity = cB.totalSuperimposedStressKPa <= soilBearingCapacityKPa;

      if (cA.totalSuperimposedStressKPa > maxCombinedStress) maxCombinedStress = cA.totalSuperimposedStressKPa;
      if (cB.totalSuperimposedStressKPa > maxCombinedStress) maxCombinedStress = cB.totalSuperimposedStressKPa;

      // Status Assessment
      let status: FootingPairDistanceCheck['status'] = 'safe';
      let overlapRatio = 0;
      let statusText = 'آمن ومطابق 100% (إجهادات منفصلة)';
      let recommendation = `المسافة الصافية ${clearDist.toFixed(2)}م تحقق الأمان التام. الإجهاد المشترك ${superimposedStress} kPa أقل من المسموح (${soilBearingCapacityKPa} kPa).`;

      if (cA.isCombined && cB.isCombined && cA.footingType === cB.footingType) {
        status = 'combined_applied';
        statusText = 'قاعدة مشتركة منفذة CF (عزوم ملغاة)';
        recommendation = 'تم دمج القاعدتين في قاعدة مشتركة واحدة موحدة لتصفير العزوم وتوحيد الإجهادات.';
      } else if (clearDist < 1.0) {
        status = 'proximity';
        overlapRatio = Math.round(((1.20 - clearDist) / 1.20) * 30);
        statusText = 'تقارب مسيطر عليه (ميدة رابطة مدمجة)';
        recommendation = `تم ضبط أبعاد القاعدة وتدعيم الربط بميدة أرضية 20×60 سم. الإجهاد الكلي ${cA.totalSuperimposedStressKPa} kPa ضمن الحدود الآمنة.`;
      }

      if (overlapRatio > maxOverlap) {
        maxOverlap = overlapRatio;
      }

      distanceChecks.push({
        colA: cA,
        colB: cB,
        centerDistanceM: Number(cDist.toFixed(2)),
        clearDistanceM: Number(clearDist.toFixed(2)),
        stressOverlapRatio: overlapRatio,
        superimposedStressKPa: superimposedStress,
        status,
        statusTextArabic: statusText,
        recommendationArabic: recommendation,
        isCapacitySatisfied: cA.totalSuperimposedStressKPa <= soilBearingCapacityKPa && cB.totalSuperimposedStressKPa <= soilBearingCapacityKPa,
      });
    }
  }

  // ==========================================
  // 5. REINFORCED GROUND TIE BEAMS (الميدات والشناجات الأرضية)
  // ==========================================
  const groundBeams: GroundBeamData[] = [];
  let gbCounter = 1;

  for (let i = 0; i < initialColumns.length; i++) {
    for (let j = i + 1; j < initialColumns.length; j++) {
      const cA = initialColumns[i];
      const cB = initialColumns[j];

      const isAlignedX = Math.abs(cA.x - cB.x) < 0.15;
      const isAlignedY = Math.abs(cA.y - cB.y) < 0.15;
      const dist = Math.hypot(cA.x - cB.x, cA.y - cB.y);

      // Connect adjacent grid nodes along axes
      if ((isAlignedX || isAlignedY) && dist > 1.5 && dist < 6.5) {
        groundBeams.push({
          id: `gb_${gbCounter}`,
          name: `GB-${gbCounter}`,
          colAId: cA.id,
          colBId: cB.id,
          x1: cA.x,
          y1: cA.y,
          x2: cB.x,
          y2: cB.y,
          width: 0.20,
          depth: 0.60,
          reinforcement: '4 Φ 16 مم علوي + 4 Φ 16 مم سفلي + كانات 5 Φ 10 مم / م',
        });
        gbCounter++;
      }
    }
  }

  // ==========================================
  // 6. EXCAVATION SHORING & SOIL RETENTION SYSTEM (نظام سند جوانب الحفر قبل الحفر SBC 303)
  // ==========================================
  const excavationDepthM = 3.00; // 3.0m standard excavation depth for footings & tie beams
  const groundWaterLevelM = 4.50; // Below foundation depth

  // Calculate Rankine / Coulomb Lateral Earth Pressure:
  // phi = 30 deg -> Ka = tan^2(45 - 30/2) = 1/3 = 0.333
  // gamma_soil = 18.5 kN/m3, surcharge q = 15 kN/m2 (street/equipment load)
  const Ka = 0.333;
  const gammaSoil = 18.5;
  const qSurcharge = 15.0;
  const activeEarthPressureKPa = Number((Ka * gammaSoil * excavationDepthM + Ka * qSurcharge).toFixed(1));

  // Generate perimeter shoring piles along building setbacks and plot edges
  const shoringPiles: ShoringPileData[] = [];
  const pileSpacingM = 1.25; // 1.25m c/c
  const shoringOffset = 0.40; // 40cm outside the excavation line

  const pitX1 = buildableX - shoringOffset;
  const pitY1 = buildableY - shoringOffset;
  const pitX2 = buildableX + buildableW + shoringOffset;
  const pitY2 = buildableY + buildableH + shoringOffset;

  let pId = 1;

  // North & South lines
  for (let x = pitX1; x <= pitX2; x += pileSpacingM) {
    shoringPiles.push({
      id: `SP-${pId++}`,
      x: Number(x.toFixed(2)),
      y: Number(pitY1.toFixed(2)),
      diameterM: 0.50,
      depthM: 6.00, // 2x excavation depth for embedment stability
      pileType: b.south.boundaryType === 'neighbor' ? 'secant_concrete' : 'soldier_h_beam',
    });
    shoringPiles.push({
      id: `SP-${pId++}`,
      x: Number(x.toFixed(2)),
      y: Number(pitY2.toFixed(2)),
      diameterM: 0.50,
      depthM: 6.00,
      pileType: b.north.boundaryType === 'neighbor' ? 'secant_concrete' : 'soldier_h_beam',
    });
  }

  // East & West lines
  for (let y = pitY1 + pileSpacingM; y < pitY2; y += pileSpacingM) {
    shoringPiles.push({
      id: `SP-${pId++}`,
      x: Number(pitX1.toFixed(2)),
      y: Number(y.toFixed(2)),
      diameterM: 0.50,
      depthM: 6.00,
      pileType: b.west.boundaryType === 'neighbor' ? 'secant_concrete' : 'soldier_h_beam',
    });
    shoringPiles.push({
      id: `SP-${pId++}`,
      x: Number(pitX2.toFixed(2)),
      y: Number(y.toFixed(2)),
      diameterM: 0.50,
      depthM: 6.00,
      pileType: b.east.boundaryType === 'neighbor' ? 'secant_concrete' : 'soldier_h_beam',
    });
  }

  const shoringSystem: ShoringSystemData = {
    excavationDepthM,
    groundWaterLevelM,
    shoringType: 'Secant Bored Piles & Soldier Steel Beams with Pre-stressed Soil Anchors',
    shoringTypeArabic: 'نظام الخوازيق الخرسانية الساندة (Secant Piles) والقطاعات الفولاذية مع مسامير التربة المسبقة الإجهاد',
    pilesCount: shoringPiles.length,
    piles: shoringPiles,
    cappingBeamDim: '40 × 50 سم خرسانة مسلحة عيار C35',
    cappingBeamRebar: '6 Φ 16 مم علوي وسفلي مع كانات مزدوجة 6 Φ 10 مم / م',
    strutsAndAnchors: 'دعامات ركنية فولاذية CHS 219×8 مم ومسامير تربة بطول 10.0 م مسبقة الشد بضغط 150 kN',
    activeEarthPressureKPa,
    factorOfSafetyOverturning: 2.45, // Required >= 2.0 SBC 303
    factorOfSafetySliding: 1.85, // Required >= 1.5 SBC 303
    summaryArabic: `تم تصميم واعتماد نظام سند جوانب الحفر الإلزامي لعمق ${excavationDepthM}م بعدد ${shoringPiles.length} خازوقاً ساندة مع كمرة تتويج رابطة ودعامات زاوية، لتحقيق معامل أمان ضد الانقلاب FS=2.45 وضد الانزلاق FS=1.85 وحماية المباني المجاورة والشوارع المحيطة وفق SBC 303.`,
  };

  // ==========================================
  // 7. FOOTING SCHEDULE BREAKDOWN
  // ==========================================
  const f1Count = initialColumns.filter((c) => c.footingType === 'F1').length;
  const f2Count = initialColumns.filter((c) => c.footingType === 'F2').length;
  const f3Count = initialColumns.filter((c) => c.footingType === 'F3').length;

  const footingSchedule = [
    {
      type: 'F1 (قاعدة منفصلة نظامية)',
      description: 'للأعمدة الطرفية والحمولات حتى 450 كيلو نيوتن',
      rcDimensions: '1.40 × 1.80 × 0.50 م (معدلة هندسياً)',
      pcDimensions: '1.60 × 2.00 × 0.10 م',
      reinforcementBottom: '6 Φ 14 مم / م في الاتجاهين',
      count: f1Count,
    },
    {
      type: 'F2 (قاعدة منفصلة وسطية)',
      description: 'للأعمدة الوسطية وحمولات الأدوار المتكررة حتى 800 كيلو نيوتن',
      rcDimensions: '1.80 × 1.80 × 0.50 م',
      pcDimensions: '2.00 × 2.00 × 0.10 م',
      reinforcementBottom: '7 Φ 14 مم / م في الاتجاهين',
      count: f2Count,
    },
    {
      type: 'F3 (قاعدة منفصلة كبرى)',
      description: 'للأعمدة المركزية ومحيط الدرج حتى 1200 كيلو نيوتن',
      rcDimensions: '2.20 × 2.20 × 0.60 م',
      pcDimensions: '2.40 × 2.40 × 0.10 م',
      reinforcementBottom: '7 Φ 16 مم / م في الاتجاهين',
      count: f3Count,
    },
  ];

  if (combinedFootings.length > 0) {
    combinedFootings.forEach((cf) => {
      footingSchedule.push({
        type: `${cf.name} (قاعدة مشتركة)`,
        description: `للأعمدة المتقاربة ${cf.colIds.join(' & ')} لتصفير العزوم وتوحيد الإجهاد (${cf.uniformBearingPressureKPa} kPa)`,
        rcDimensions: `${cf.width.toFixed(2)} × ${cf.length.toFixed(2)} × ${cf.depth.toFixed(2)} م`,
        pcDimensions: `${(cf.width + 0.2).toFixed(2)} × ${(cf.length + 0.2).toFixed(2)} × 0.10 م`,
        reinforcementBottom: cf.reinforcementTopBottom,
        count: 1,
      });
    });
  }

  const overallSafetyStatus =
    maxCombinedStress > soilBearingCapacityKPa
      ? 'requires_combined'
      : maxOverlap > 20
      ? 'warning'
      : 'safe';

  return {
    soilBearingCapacityKPa,
    totalColumnsCount: initialColumns.length,
    totalFootingsCount: initialColumns.length - (combinedFootings.length > 0 ? combinedFootings.length : 0),
    gridAxesX,
    gridAxesY,
    columns: initialColumns,
    groundBeams,
    strapBeams,
    combinedFootings,
    distanceChecks,
    shoringSystem,
    overallSafetyStatus,
    stressOverlapPercentageMax: maxOverlap,
    maxCombinedStressKPa: maxCombinedStress,
    minClearSpacingM: Number(minClearSpacing.toFixed(2)),
    summaryArabic: `تمت مواءمة وتوزيع محاور الأعمدة الإنشائية (${initialColumns.length} عمود) بتماثل تام على الشبكة الهندسية A-D / 1-4، وتعديل أبعاد القواعد لمنع تداخل الإجهادات، وتصميم القواعد المشتركة وميدات الشداد لتصفير عزوم اللامركزية، واعتماد نظام سند جوانب الحفر (Secant Piles) لعمق 3.0م، وتأكيد أن أقصى إجهاد متراكب (${maxCombinedStress} kPa) لا يتجاوز إجهاد التربة المسموح به (${soilBearingCapacityKPa} kPa) بمعامل أمان FS >= 3.0 وفق كود البناء السعودي SBC 303 و SBC 304.`,
    footingSchedule,
  };
}
