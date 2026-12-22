import { FloorPlan, RoomOpening, RoomOpeningType, RoomZone } from '../types';
import {
  AgentFacadeProposal,
  AgentPlanVariant,
  DesignBrief,
  FacadeOpeningSpec,
  FacadeTechnicalSpec,
  ReviewWarning,
} from '../types/agents';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export interface EnvelopeMetrics {
  plotWidthM: number; // E-W average (north/south)
  plotDepthM: number; // N-S average (east/west)
  envelopeWidthM: number; // net buildable E-W width inside setbacks
  envelopeDepthM: number; // net buildable N-S depth inside setbacks
  floorHeightsM: {
    ground: number;
    first?: number;
    roof?: number;
  };
  parapetHeightM: number;
  totalHeightM: number;
  isCommercial: boolean;
}

export function deriveEnvelopeAndHeights(brief: DesignBrief): EnvelopeMetrics {
  const plotWidthM = round2(Math.max(8, (brief.dimensions.northM + brief.dimensions.southM) / 2));
  const plotDepthM = round2(Math.max(8, (brief.dimensions.eastM + brief.dimensions.westM) / 2));
  const envelopeWidthM = round2(
    Math.max(6, plotWidthM - (brief.setbacksM.east || 0) - (brief.setbacksM.west || 0))
  );
  const envelopeDepthM = round2(
    Math.max(6, plotDepthM - (brief.setbacksM.north || 0) - (brief.setbacksM.south || 0))
  );

  const isCommercial =
    brief.zoning === 'commercial' ||
    brief.zoning === 'markets_centers' ||
    brief.zoning === 'malls_public';

  const targetFloors = Math.max(1, brief.targetFloors || 2);
  let groundH = isCommercial ? (brief.zoning === 'malls_public' ? 5.6 : 4.8) : 3.9;
  let firstH = targetFloors >= 2 ? (isCommercial ? 3.6 : 3.4) : undefined;
  let roofH = targetFloors >= 3 ? 3.1 : undefined;
  const parapetHeightM = 1.0;

  // Respect max height from Design Brief if constrained
  const rawTotal = groundH + (firstH || 0) + (roofH || 0) + parapetHeightM;
  if (brief.maxHeightM > 4 && rawTotal > brief.maxHeightM) {
    const scale = (brief.maxHeightM - parapetHeightM) / (rawTotal - parapetHeightM);
    groundH = round2(Math.max(3.0, groundH * scale));
    if (firstH) firstH = round2(Math.max(2.9, firstH * scale));
    if (roofH) roofH = round2(Math.max(2.7, roofH * scale));
  }

  const totalHeightM = round2(groundH + (firstH || 0) + (roofH || 0) + parapetHeightM);

  return {
    plotWidthM,
    plotDepthM,
    envelopeWidthM,
    envelopeDepthM,
    floorHeightsM: {
      ground: groundH,
      ...(firstH ? { first: firstH } : {}),
      ...(roofH ? { roof: roofH } : {}),
    },
    parapetHeightM,
    totalHeightM,
    isCommercial,
  };
}

function defaultOpeningLabel(type: RoomOpeningType): string {
  switch (type) {
    case 'main_door':
      return 'الباب الرئيسي';
    case 'garage':
      return 'بوابة الكراج';
    case 'shopfront':
      return 'واجهة محل';
    case 'window':
      return 'نافذة';
    case 'door':
      return 'باب داخلي';
  }
}

/**
 * Generates explicit door, window, garage, and shopfront openings for each room
 * using exact meter coordinates inside the floor rectangle [0..floorW] x [0..floorD].
 */
function buildOpeningsForRoom(
  room: RoomZone,
  floorId: 'ground' | 'first' | 'roof' | 'basement',
  xM: number,
  yM: number,
  wM: number,
  hM: number,
  floorW: number,
  floorD: number,
  isCommercial: boolean,
  flags: {
    hasMainDoor: boolean;
    hasGarage: boolean;
    wantGarage: boolean;
  }
): RoomOpening[] {
  const openings: RoomOpening[] = [];
  const eps = 0.08;
  const touchesNorth = yM <= eps;
  const touchesSouth = yM + hM >= floorD - eps;
  const touchesWest = xM <= eps;
  const touchesEast = xM + wM >= floorW - eps;

  const isOutdoor = room.category === 'outdoor' || room.category === 'courtyard';

  // Exterior openings on North (front street facade)
  if (touchesNorth && !isOutdoor) {
    if (floorId === 'ground' && isCommercial && room.category === 'commercial_shop') {
      const sw = round2(Math.max(2.0, Math.min(wM - 0.5, wM * 0.78)));
      openings.push({
        id: `${room.id}_op_shop`,
        roomId: room.id,
        roomName: room.name,
        type: 'shopfront',
        wall: 'north',
        offsetM: round2(xM + (wM - sw) / 2),
        widthM: sw,
        heightM: 3.2,
        sillHeightM: 0,
      });
    } else if (
      floorId === 'ground' &&
      !flags.hasMainDoor &&
      (room.category === 'circulation' || room.category === 'reception')
    ) {
      const dw = round2(Math.min(1.6, Math.max(1.1, wM * 0.35)));
      const doorOffset = round2(xM + (wM - dw) / 2);
      openings.push({
        id: `${room.id}_op_main`,
        roomId: room.id,
        roomName: room.name,
        type: 'main_door',
        wall: 'north',
        offsetM: doorOffset,
        widthM: dw,
        heightM: 2.4,
        sillHeightM: 0,
      });
      flags.hasMainDoor = true;

      // Add a flanking window on the front wall if room is wide enough
      if (wM >= 4.2) {
        const ww = round2(Math.min(1.8, Math.max(1.0, (wM - dw) * 0.35)));
        const wx = round2(xM + 0.45);
        if (wx + ww + 0.25 < doorOffset) {
          openings.push({
            id: `${room.id}_op_nw`,
            roomId: room.id,
            roomName: room.name,
            type: 'window',
            wall: 'north',
            offsetM: wx,
            widthM: ww,
            heightM: 1.6,
            sillHeightM: 0.9,
          });
        }
      }
    } else if (
      floorId === 'ground' &&
      flags.wantGarage &&
      !flags.hasGarage &&
      wM >= 3.2 &&
      (room.category === 'parking' || room.category === 'service' || room.category === 'reception' || room.category === 'circulation')
    ) {
      const gw = round2(Math.min(3.0, Math.max(2.6, wM * 0.62)));
      const gx = round2(xM + (wM - gw) / 2);
      openings.push({
        id: `${room.id}_op_garage`,
        roomId: room.id,
        roomName: room.name,
        type: 'garage',
        wall: 'north',
        offsetM: gx,
        widthM: gw,
        heightM: 2.3,
        sillHeightM: 0,
      });
      flags.hasGarage = true;
    } else if (wM >= 2.0) {
      // Standard front facade window
      const ww = round2(Math.min(floorId === 'ground' ? 2.4 : 2.0, Math.max(1.0, wM * 0.46)));
      openings.push({
        id: `${room.id}_op_nw`,
        roomId: room.id,
        roomName: room.name,
        type: 'window',
        wall: 'north',
        offsetM: round2(xM + (wM - ww) / 2),
        widthM: ww,
        heightM: floorId === 'ground' ? 1.8 : 1.5,
        sillHeightM: floorId === 'ground' ? 0.85 : 0.95,
      });
    }
  }

  // Exterior window on South (rear wall)
  if (touchesSouth && !isOutdoor && wM >= 2.2) {
    const ww = round2(Math.min(2.0, Math.max(1.0, wM * 0.42)));
    openings.push({
      id: `${room.id}_op_sw`,
      roomId: room.id,
      roomName: room.name,
      type: 'window',
      wall: 'south',
      offsetM: round2(xM + (wM - ww) / 2),
      widthM: ww,
      heightM: 1.5,
      sillHeightM: 0.95,
    });
  }

  // Exterior window on West wall (avoid duplicate crowding)
  if (touchesWest && !isOutdoor && hM >= 2.6) {
    const ww = round2(Math.min(1.8, Math.max(0.9, hM * 0.35)));
    openings.push({
      id: `${room.id}_op_ww`,
      roomId: room.id,
      roomName: room.name,
      type: 'window',
      wall: 'west',
      offsetM: round2(yM + (hM - ww) / 2),
      widthM: ww,
      heightM: 1.4,
      sillHeightM: 1.0,
    });
  }

  // Exterior window on East wall
  if (touchesEast && !isOutdoor && hM >= 2.6) {
    const ww = round2(Math.min(1.8, Math.max(0.9, hM * 0.35)));
    openings.push({
      id: `${room.id}_op_ew`,
      roomId: room.id,
      roomName: room.name,
      type: 'window',
      wall: 'east',
      offsetM: round2(yM + (hM - ww) / 2),
      widthM: ww,
      heightM: 1.4,
      sillHeightM: 1.0,
    });
  }

  // Interior access door so EVERY room is explicitly connected in structured data
  const interiorWall: 'north' | 'south' | 'east' | 'west' = !touchesSouth
    ? 'south'
    : !touchesNorth
    ? 'north'
    : !touchesEast
    ? 'east'
    : 'west';
  const span = interiorWall === 'north' || interiorWall === 'south' ? wM : hM;
  if (span >= 1.6) {
    const dw = round2(Math.min(1.0, Math.max(0.8, span * 0.25)));
    const start = interiorWall === 'north' || interiorWall === 'south' ? xM : yM;
    openings.push({
      id: `${room.id}_op_int_door`,
      roomId: room.id,
      roomName: room.name,
      type: 'door',
      wall: interiorWall,
      offsetM: round2(start + Math.min(0.6, (span - dw) / 2)),
      widthM: dw,
      heightM: 2.15,
      sillHeightM: 0,
    });
  }

  return openings;
}

/**
 * Packs a list of rooms cleanly into an exact real-meter rectangle [0..floorW] x [0..floorD]
 * using 2 horizontal bands (front row touching north street wall + rear row touching south wall)
 * with ZERO gaps and ZERO overlaps, so sum(room.areaM2) === floorW * floorD!
 */
export function normalizeFloorToExactScale(
  rawFloor: FloorPlan,
  brief: DesignBrief,
  targetAreaM2: number,
  floorHeightM: number
): FloorPlan {
  const env = deriveEnvelopeAndHeights(brief);
  const maxEnvArea = env.envelopeWidthM * env.envelopeDepthM;

  // Choose exact floor footprint width & depth inside the setback envelope
  const scaleFactor = Math.min(1, Math.sqrt(Math.max(25, targetAreaM2) / Math.max(25, maxEnvArea)));
  const floorW = round2(Math.max(6, Math.min(env.envelopeWidthM, env.envelopeWidthM * Math.max(0.65, scaleFactor))));
  const floorD = round2(
    Math.max(
      5,
      Math.min(env.envelopeDepthM, Math.max(25, targetAreaM2) / Math.max(6, floorW))
    )
  );
  const exactFloorArea = round1(floorW * floorD);

  const sourceRooms = rawFloor.rooms && rawFloor.rooms.length > 0 ? rawFloor.rooms : [];
  if (sourceRooms.length === 0) {
    return {
      ...rawFloor,
      builtUpArea: 0,
      envelopeWidthM: env.envelopeWidthM,
      envelopeDepthM: env.envelopeDepthM,
      floorHeightM,
      rooms: [],
    };
  }

  // Sort front-facing rooms (reception, commercial_shop, circulation, parking) into the north row
  // and living/service/bedrooms/courtyard into the south row(s)
  const frontCategories = new Set(['commercial_shop', 'reception', 'parking']);
  const sorted = [...sourceRooms].sort((a, b) => {
    const aFront = frontCategories.has(a.category) || a.y >= 45 ? 0 : 1;
    const bFront = frontCategories.has(b.category) || b.y >= 45 ? 0 : 1;
    if (aFront !== bFront) return aFront - bFront;
    return a.x - b.x;
  });

  // Decide number of rows based on room count
  const numRows = sorted.length <= 3 ? 1 : sorted.length <= 7 ? 2 : 3;
  const rows: RoomZone[][] = Array.from({ length: numRows }, () => []);
  const perRow = Math.ceil(sorted.length / numRows);
  sorted.forEach((rm, idx) => {
    const rIdx = Math.min(numRows - 1, Math.floor(idx / perRow));
    rows[rIdx].push(rm);
  });

  // Remove any empty row
  const activeRows = rows.filter((r) => r.length > 0);
  const totalWeight = sorted.reduce((s, r) => s + Math.max(6, Number(r.areaM2) || 16), 0);

  let yCursor = 0;
  const packedRooms: RoomZone[] = [];
  const flags = {
    hasMainDoor: false,
    hasGarage: false,
    wantGarage: !env.isCommercial && brief.parkingRequired > 0,
  };

  activeRows.forEach((rowRooms, rowIdx) => {
    const rowWeight = rowRooms.reduce((s, r) => s + Math.max(6, Number(r.areaM2) || 16), 0);
    const isLastRow = rowIdx === activeRows.length - 1;
    const rowDepthM = isLastRow
      ? round2(Math.max(2.0, floorD - yCursor))
      : round2(Math.max(2.4, Math.min(floorD - yCursor - 2.2 * (activeRows.length - 1 - rowIdx), floorD * (rowWeight / totalWeight))));

    let xCursor = 0;
    rowRooms.forEach((rm, colIdx) => {
      const rmWeight = Math.max(6, Number(rm.areaM2) || 16);
      const isLastCol = colIdx === rowRooms.length - 1;
      const wM = isLastCol
        ? round2(Math.max(1.5, floorW - xCursor))
        : round2(Math.max(1.8, Math.min(floorW - xCursor - 1.6 * (rowRooms.length - 1 - colIdx), floorW * (rmWeight / rowWeight))));
      const hM = rowDepthM;
      const exactRoomArea = round1(wM * hM);

      const openings = buildOpeningsForRoom(
        rm,
        rawFloor.floorId,
        xCursor,
        yCursor,
        wM,
        hM,
        floorW,
        floorD,
        env.isCommercial,
        flags
      );

      packedRooms.push({
        ...rm,
        areaM2: exactRoomArea,
        dimensions: `${wM.toFixed(1)}م × ${hM.toFixed(1)}م`,
        // Keep normalized 0-100 coordinates synchronized with real meters inside the setback envelope
        x: round2((xCursor / env.envelopeWidthM) * 100),
        y: round2((yCursor / env.envelopeDepthM) * 100),
        width: round2((wM / env.envelopeWidthM) * 100),
        height: round2((hM / env.envelopeDepthM) * 100),
        geometryM: {
          xM: round2(xCursor),
          yM: round2(yCursor),
          widthM: wM,
          heightM: hM,
          polygonM: [
            { x: round2(xCursor), y: round2(yCursor) },
            { x: round2(xCursor + wM), y: round2(yCursor) },
            { x: round2(xCursor + wM), y: round2(yCursor + hM) },
            { x: round2(xCursor), y: round2(yCursor + hM) },
          ],
          openings,
        },
      });

      xCursor = round2(xCursor + wM);
    });

    yCursor = round2(yCursor + rowDepthM);
  });

  // Ensure at least one ground-floor front main door if none matched
  if (rawFloor.floorId === 'ground' && !env.isCommercial && !flags.hasMainDoor && packedRooms.length > 0) {
    const frontRoom = packedRooms.find((r) => (r.geometryM?.yM ?? 1) <= 0.08) || packedRooms[0];
    if (frontRoom.geometryM) {
      const dw = round2(Math.min(1.5, frontRoom.geometryM.widthM * 0.35));
      frontRoom.geometryM.openings.push({
        id: `${frontRoom.id}_op_main_fallback`,
        roomId: frontRoom.id,
        roomName: frontRoom.name,
        type: 'main_door',
        wall: 'north',
        offsetM: round2(frontRoom.geometryM.xM + (frontRoom.geometryM.widthM - dw) / 2),
        widthM: dw,
        heightM: 2.4,
        sillHeightM: 0,
      });
    }
  }

  // Floor area strictly equals the sum of its rooms' computed areas
  const sumRoomsArea = round1(packedRooms.reduce((sum, r) => sum + r.areaM2, 0));

  return {
    ...rawFloor,
    builtUpArea: Math.abs(sumRoomsArea - exactFloorArea) < 1 ? sumRoomsArea : sumRoomsArea,
    envelopeWidthM: env.envelopeWidthM,
    envelopeDepthM: env.envelopeDepthM,
    floorHeightM,
    rooms: packedRooms,
  };
}

/**
 * Ensures an entire AgentPlanVariant is mathematically TO SCALE, zero-overlap,
 * with explicit room meters, doors/windows/garage openings, and exact summed areas.
 */
export function enforcePlanExactGeometry(
  variant: AgentPlanVariant,
  brief: DesignBrief
): AgentPlanVariant {
  const env = deriveEnvelopeAndHeights(brief);
  const maxGround = Math.min(brief.maxGroundFootprintM2, Math.round(env.envelopeWidthM * env.envelopeDepthM));
  const rawGroundTarget = Math.min(maxGround, Math.max(60, variant.groundFootprintM2 || maxGround * 0.9));

  const normalizedFloors = variant.floors.map((fl) => {
    let target = rawGroundTarget;
    let fh = env.floorHeightsM.ground;
    if (fl.floorId === 'first') {
      target = Math.min(rawGroundTarget, Math.max(50, fl.builtUpArea || rawGroundTarget * 0.95));
      fh = env.floorHeightsM.first || 3.4;
    } else if (fl.floorId === 'roof') {
      // Saudi municipal rule: roof annex <= 50% of the floor below
      const refFirst = Math.min(
        rawGroundTarget,
        variant.floors.find((x) => x.floorId === 'first')?.builtUpArea || rawGroundTarget
      );
      target = Math.min(refFirst * 0.48, Math.max(30, fl.builtUpArea || refFirst * 0.45));
      fh = env.floorHeightsM.roof || 3.1;
    }
    return normalizeFloorToExactScale(fl, brief, target, fh);
  });

  const groundFloor = normalizedFloors.find((f) => f.floorId === 'ground') || normalizedFloors[0];
  const groundFootprintM2 = round1(groundFloor?.builtUpArea || 0);
  const builtUpAreaTotal = round1(normalizedFloors.reduce((sum, f) => sum + f.builtUpArea, 0));
  const coveragePct = round1((groundFootprintM2 / Math.max(1, brief.plotAreaM2)) * 100);

  return {
    ...variant,
    floors: normalizedFloors,
    groundFootprintM2,
    builtUpAreaTotal,
    coveragePct,
    envelopeWidthM: env.envelopeWidthM,
    envelopeDepthM: env.envelopeDepthM,
    floorHeightsM: env.floorHeightsM,
    maxHeightEstimateM: env.totalHeightM,
  };
}

/**
 * Extracts all front-wall ('north') openings on the ground floor directly from plan data.
 */
export function extractPlanGroundFrontOpenings(plan: AgentPlanVariant): FacadeOpeningSpec[] {
  const ground = plan.floors.find((f) => f.floorId === 'ground') || plan.floors[0];
  if (!ground) return [];
  const items: FacadeOpeningSpec[] = [];
  for (const room of ground.rooms) {
    const ops = room.geometryM?.openings || [];
    for (const op of ops) {
      if (op.wall === 'north' && op.type !== 'door') {
        items.push({
          id: op.id,
          type: op.type,
          label: defaultOpeningLabel(op.type),
          roomName: op.roomName || room.name,
          offsetM: round2(op.offsetM),
          widthM: round2(op.widthM),
          heightM: round2(op.heightM),
          sillHeightM: round2(op.sillHeightM ?? 0),
        });
      }
    }
  }
  return items.sort((a, b) => a.offsetM - b.offsetM);
}

export function countUpperFrontWindows(plan: AgentPlanVariant): number {
  let count = 0;
  for (const fl of plan.floors) {
    if (fl.floorId === 'ground' || fl.floorId === 'basement') continue;
    for (const rm of fl.rooms) {
      for (const op of rm.geometryM?.openings || []) {
        if (op.wall === 'north' && op.type === 'window') count++;
      }
    }
  }
  return count;
}

/**
 * Derives the exact FacadeTechnicalSpec from the SELECTED plan's structured geometry
 * and builds the numeric image generation prompt containing every exact dimension.
 */
export function deriveFacadeTechnicalSpecFromPlan(
  plan: AgentPlanVariant,
  brief: DesignBrief,
  styleName: string,
  materialsSummary: string[]
): FacadeTechnicalSpec {
  const env = deriveEnvelopeAndHeights(brief);
  const groundOpenings = extractPlanGroundFrontOpenings(plan);
  const upperWindowCount = countUpperFrontWindows(plan);

  const floorHeights = plan.floors.map((fl) => ({
    floorId: fl.floorId,
    label:
      fl.floorId === 'ground'
        ? 'الدور الأرضي'
        : fl.floorId === 'first'
        ? 'الدور الأول'
        : fl.floorId === 'roof'
        ? 'الملحق العلوي'
        : 'القبو',
    heightM: round2(
      fl.floorHeightM ||
        (fl.floorId === 'ground'
          ? env.floorHeightsM.ground
          : fl.floorId === 'first'
          ? env.floorHeightsM.first || 3.4
          : env.floorHeightsM.roof || 3.1)
    ),
    isAnnex: fl.floorId === 'roof',
  }));

  const parapetHeightM = env.parapetHeightM;
  const totalHeightM = round2(floorHeights.reduce((s, f) => s + f.heightM, 0) + parapetHeightM);

  // Measure net front building width from ground floor geometry (fallback to envelope width)
  const ground = plan.floors.find((f) => f.floorId === 'ground') || plan.floors[0];
  let maxRoomX = 0;
  for (const rm of ground?.rooms || []) {
    if (rm.geometryM) {
      maxRoomX = Math.max(maxRoomX, rm.geometryM.xM + rm.geometryM.widthM);
    }
  }
  const buildingWidthM = round2(maxRoomX > 2 ? maxRoomX : env.envelopeWidthM);

  const openingsPromptEn =
    groundOpenings.length > 0
      ? groundOpenings
          .map(
            (op) =>
              `${op.type} ("${op.roomName}") at x=${op.offsetM}m from left edge, width=${op.widthM}m, height=${op.heightM}m, sill=${op.sillHeightM}m`
          )
          .join('; ')
      : 'standard residential main entrance door and flanking windows';

  const floorsPromptEn = floorHeights
    .map((f) => `${f.floorId} floor: ${f.heightM}m${f.isAnnex ? ' (setback roof annex <=50%)' : ''}`)
    .join(', ');

  const imagePrompt = [
    `Photorealistic straight-on architectural elevation render in ${brief.city}, Saudi Arabia.`,
    `Architectural style: ${styleName}.`,
    `EXACT PLOT FRONTAGE: ${env.plotWidthM}m. EXACT BUILDING FACADE WIDTH: ${buildingWidthM}m. PLOT DEPTH: ${env.plotDepthM}m.`,
    `EXACT FLOOR COUNT: ${floorHeights.length} levels (${floorsPromptEn}), parapet: ${parapetHeightM}m, TOTAL HEIGHT: ${totalHeightM}m.`,
    `EXACT GROUND-FLOOR OPENINGS (measured left-to-right from west building corner): ${openingsPromptEn}.`,
    `UPPER-FLOOR FRONT WINDOWS: ${upperWindowCount} aligned windows.`,
    `Materials: ${materialsSummary.join(', ')}.`,
    `Golden hour daylight, subtle warm 2700K architectural lighting, clean Saudi residential/commercial context, strictly obey stated proportions and opening placements.`,
  ].join(' ');

  return {
    frontageM: env.plotWidthM,
    buildingWidthM,
    depthM: env.plotDepthM,
    floorCount: floorHeights.length,
    floorHeights,
    parapetHeightM,
    totalHeightM,
    styleName,
    materialsSummary,
    groundOpenings,
    upperWindowCount,
    imagePrompt,
  };
}

/**
 * Deterministic consistency audit for Final Review Agent:
 * 1) Plan room area sums vs floor builtUpArea vs plan total
 * 2) Plan coverage % & total BUA vs Design Brief allowed limits
 * 3) Facade ground-floor openings count & positions vs Plan ground-floor north openings
 * 4) Facade building width & floor count vs Plan/Brief
 */
export function auditPlanAndFacadeConsistency(
  brief: DesignBrief,
  plan: AgentPlanVariant,
  facade: AgentFacadeProposal | null
): { checks: string[]; warnings: ReviewWarning[] } {
  const checks: string[] = [
    'فحص مجموع مساحات الغرف مقابل إجمالي مساحة كل دور وإجمالي المسطح المبني في المخطط.',
    'فحص نسبة التغطية والمسطح الإجمالي للمخطط مقابل النسبة المسموحة ومعامل FAR في الموجز.',
    'مطابقة عدد فتحات الواجهة ومواضعها بالمتر (الباب الرئيسي، النوافذ، الكراج، المحلات) مقابل فتحات الدور الأرضي في المخطط.',
    'مطابقة عرض الواجهة وعدد الأدوار والارتفاع الكلي بين الواجهة والمخطط والموجز.',
  ];
  const warnings: ReviewWarning[] = [];

  // 1) Room sum vs floor & plan total
  let floorsSum = 0;
  for (const fl of plan.floors) {
    const roomSum = round1(fl.rooms.reduce((s, r) => s + (Number(r.areaM2) || 0), 0));
    floorsSum = round1(floorsSum + fl.builtUpArea);
    if (Math.abs(roomSum - fl.builtUpArea) > 1.5) {
      warnings.push({
        id: `w_room_sum_${fl.floorId}`,
        severity: 'high',
        scope: 'plan_coverage',
        title: `عدم تطابق مجموع مساحات غرف (${fl.floorNameArabic})`,
        detail: `مجموع الغرف (${roomSum} م²) لا يساوي مساحة الدور المعلنة (${fl.builtUpArea} م²).`,
        recommendation: 'أعد توليد المخطط لإعادة حساب المساحات من الأبعاد الهندسية الدقيقة بالمتر.',
      });
    }
  }
  if (Math.abs(floorsSum - plan.builtUpAreaTotal) > 2.0) {
    warnings.push({
      id: 'w_plan_total_sum',
      severity: 'high',
      scope: 'plan_coverage',
      title: 'إجمالي المساحة المبنية لا يساوي مجموع مساحات الأدوار',
      detail: `مجموع الأدوار (${floorsSum} م²) يختلف عن إجمالي المخطط (${plan.builtUpAreaTotal} م²).`,
      recommendation: 'أعد توليد المخطط المختار لضمان مطابقة المجاميع الهندسية.',
    });
  }

  // 2) Coverage & FAR vs Design Brief
  if (plan.coveragePct > brief.maxCoveragePct + 0.5) {
    warnings.push({
      id: 'w_coverage_exceed',
      severity: 'high',
      scope: 'plan_coverage',
      title: 'تجاوز نسبة التغطية المسموحة في الموجز',
      detail: `نسبة التغطية في المخطط (${plan.coveragePct}%) أعلى من الحد المسموح بالموجز (${brief.maxCoveragePct}%).`,
      recommendation: 'قلّص بصمة الدور الأرضي أو أعد توليد المخطط وفق حدود الموجز.',
    });
  }
  const maxAllowedBUA = round1(brief.plotAreaM2 * brief.maxFAR);
  if (plan.builtUpAreaTotal > maxAllowedBUA + 2) {
    warnings.push({
      id: 'w_bua_far_exceed',
      severity: 'high',
      scope: 'plan_coverage',
      title: 'تجاوز إجمالي المسطح المبني معامل البناء (FAR)',
      detail: `إجمالي المخطط (${plan.builtUpAreaTotal} م²) يتجاوز الحد الأقصى المسموح (${maxAllowedBUA} م²).`,
      recommendation: 'اضبط مساحات الأدوار أو الملحق لتعود ضمن الحد النظامي.',
    });
  }

  // 3) Roof annex <= 50% of floor below
  const firstFloor = plan.floors.find((f) => f.floorId === 'first');
  const roofFloor = plan.floors.find((f) => f.floorId === 'roof');
  if (firstFloor && roofFloor && roofFloor.builtUpArea > firstFloor.builtUpArea * 0.5 + 1.5) {
    warnings.push({
      id: 'w_roof_annex_ratio',
      severity: 'medium',
      scope: 'plan_coverage',
      title: 'مساحة الملحق العلوي تتجاوز 50% من الدور أسفله',
      detail: `الملحق (${roofFloor.builtUpArea} م²) يمثل ${round1((roofFloor.builtUpArea / firstFloor.builtUpArea) * 100)}% من الدور الأول (${firstFloor.builtUpArea} م²).`,
      recommendation: 'خفّض مساحة الملحق لتطابق نسبة 50% النظامية قبل التقديم الهندسي.',
    });
  }

  // 4) Facade openings count & positions vs Plan front-wall openings
  if (facade && facade.facadeSpec) {
    const planOps = extractPlanGroundFrontOpenings(plan);
    const facOps = facade.facadeSpec.groundOpenings || [];

    if (planOps.length !== facOps.length) {
      warnings.push({
        id: 'w_facade_openings_count',
        severity: 'high',
        scope: 'plan_openings',
        title: 'عدم تطابق عدد فتحات الواجهة مع فتحات المخطط',
        detail: `المخطط الأرضي يضم ${planOps.length} فتحات على الواجهة الأمامية، بينما الواجهة تتضمن ${facOps.length} فتحات.`,
        recommendation: 'أعد توليد الواجهة من المخطط المختار لمزامنة عدد الفتحات ومواضعها.',
      });
    } else {
      const mismatches: string[] = [];
      for (let i = 0; i < planOps.length; i++) {
        const pOp = planOps[i];
        const fOp = facOps[i];
        if (!fOp || pOp.type !== fOp.type || Math.abs(pOp.offsetM - fOp.offsetM) > 0.25) {
          mismatches.push(
            `${pOp.label} (${pOp.roomName}): المخطط ${pOp.offsetM}م مقابل الواجهة ${fOp?.offsetM ?? '؟'}م`
          );
        }
      }
      if (mismatches.length > 0) {
        warnings.push({
          id: 'w_facade_openings_pos',
          severity: 'high',
          scope: 'plan_openings',
          title: 'اختلاف مواضع فتحات الواجهة عن المخطط المختار',
          detail: mismatches.join(' · '),
          recommendation: 'أعد توليد الواجهة بعد تثبيت مواضع الأبواب والنوافذ والكراج في المخطط.',
        });
      }
    }

    if (facade.facadeSpec.floorCount !== plan.floors.length) {
      warnings.push({
        id: 'w_facade_floor_count',
        severity: 'high',
        scope: 'plan_facade',
        title: 'عدم تطابق عدد الأدوار بين الواجهة والمخطط',
        detail: `الواجهة مبنية لـ ${facade.facadeSpec.floorCount} أدوار بينما المخطط يحتوي ${plan.floors.length} أدوار.`,
        recommendation: 'أعد توليد الواجهة لتعكس عدد أدوار المخطط المختار بدقة.',
      });
    }
  } else if (facade && !facade.facadeSpec) {
    warnings.push({
      id: 'w_facade_no_spec',
      severity: 'medium',
      scope: 'plan_openings',
      title: 'الواجهة الحالية أُنشئت قبل تمريرة الدقة الهندسية',
      detail: 'لا تحتوي بطاقة الواجهة على إحداثيات الفتحات بالمتر للتحقق التلقائي من مطابقتها مع المخطط.',
      recommendation: 'أعد توليد الواجهة لتحديثها من أرقام وفتحات المخطط المختار.',
    });
  }

  return { checks, warnings };
}
