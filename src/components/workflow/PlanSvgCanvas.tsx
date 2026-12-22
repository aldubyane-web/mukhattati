import React from 'react';
import { FloorPlan, RoomOpening } from '../../types';
import { DesignBrief } from '../../types/agents';
import { deriveEnvelopeAndHeights, normalizeFloorToExactScale } from '../../agents/geometryPrecision';

interface PlanSvgCanvasProps {
  floor: FloorPlan;
  brief: DesignBrief;
  accentHex?: string;
}

export const PlanSvgCanvas: React.FC<PlanSvgCanvasProps> = ({
  floor,
  brief,
  accentHex = '#F59E0B',
}) => {
  // Ensure even older persisted sessions without geometryM render strictly TO SCALE
  const env = deriveEnvelopeAndHeights(brief);
  const hasRealGeo =
    floor.rooms.length > 0 && floor.rooms.every((r) => Boolean(r.geometryM && r.geometryM.widthM > 0));
  const scaledFloor: FloorPlan = hasRealGeo
    ? floor
    : normalizeFloorToExactScale(
        floor,
        brief,
        floor.builtUpArea || brief.maxGroundFootprintM2 * 0.9,
        floor.floorHeightM || env.floorHeightsM.ground
      );

  const vw = 580;
  const vh = 430;
  const padX = 58;
  const padTop = 44;
  const padBot = 58;

  const availW = vw - padX * 2;
  const availH = vh - padTop - padBot;

  // TRUE TO SCALE: single uniform pixels-per-meter ratio for BOTH X and Y axes
  const plotW_M = env.plotWidthM;
  const plotD_M = env.plotDepthM;
  const ppm = Math.min(availW / Math.max(1, plotW_M), availH / Math.max(1, plotD_M));

  const drawPlotW = plotW_M * ppm;
  const drawPlotH = plotD_M * ppm;
  const originX = (vw - drawPlotW) / 2;
  const originY = padTop + (availH - drawPlotH) / 2;

  const sbN = brief.setbacksM.north * ppm;
  const sbS = brief.setbacksM.south * ppm;
  const sbW = brief.setbacksM.west * ppm;
  const sbE = brief.setbacksM.east * ppm;

  const envX = originX + sbW;
  const envY = originY + sbN;
  const envW = Math.max(1, drawPlotW - sbW - sbE);
  const envH = Math.max(1, drawPlotH - sbN - sbS);

  // Measure actual building outer box in real meters from room polygons
  let bMaxX = 0;
  let bMaxY = 0;
  for (const rm of scaledFloor.rooms) {
    const g = rm.geometryM;
    if (g) {
      bMaxX = Math.max(bMaxX, g.xM + g.widthM);
      bMaxY = Math.max(bMaxY, g.yM + g.heightM);
    }
  }

  const roomsSumM2 = Math.round(
    scaledFloor.rooms.reduce((s, r) => s + (Number(r.areaM2) || 0), 0) * 10
  ) / 10;

  const floorHeightM =
    scaledFloor.floorHeightM ||
    (scaledFloor.floorId === 'first'
      ? env.floorHeightsM.first || 3.4
      : scaledFloor.floorId === 'roof'
      ? env.floorHeightsM.roof || 3.1
      : env.floorHeightsM.ground);

  // Scale bar length (2m or 5m depending on zoom)
  const barMeters = ppm >= 18 ? 2 : 5;
  const barPx = barMeters * ppm;

  const renderOpening = (op: RoomOpening, rx: number, ry: number, rw: number, rh: number) => {
    const opLenPx = op.widthM * ppm;
    const isHoriz = op.wall === 'north' || op.wall === 'south';
    let x1 = 0;
    let y1 = 0;
    let x2 = 0;
    let y2 = 0;

    if (op.wall === 'north') {
      x1 = envX + op.offsetM * ppm;
      y1 = ry;
      x2 = x1 + opLenPx;
      y2 = ry;
    } else if (op.wall === 'south') {
      x1 = envX + op.offsetM * ppm;
      y1 = ry + rh;
      x2 = x1 + opLenPx;
      y2 = ry + rh;
    } else if (op.wall === 'west') {
      x1 = rx;
      y1 = envY + op.offsetM * ppm;
      x2 = rx;
      y2 = y1 + opLenPx;
    } else {
      x1 = rx + rw;
      y1 = envY + op.offsetM * ppm;
      x2 = rx + rw;
      y2 = y1 + opLenPx;
    }

    if (op.type === 'window') {
      return (
        <g key={op.id}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#070B14" strokeWidth={5} />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#38BDF8" strokeWidth={2.4} />
          <line
            x1={isHoriz ? x1 : x1 - 1.8}
            y1={isHoriz ? y1 - 1.8 : y1}
            x2={isHoriz ? x2 : x2 - 1.8}
            y2={isHoriz ? y2 - 1.8 : y2}
            stroke="#BAE6FD"
            strokeWidth={0.8}
          />
        </g>
      );
    }

    if (op.type === 'shopfront') {
      return (
        <g key={op.id}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#070B14" strokeWidth={6} />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#22D3EE" strokeWidth={3.2} strokeDasharray="6,2" />
        </g>
      );
    }

    if (op.type === 'garage') {
      return (
        <g key={op.id}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#070B14" strokeWidth={6} />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F59E0B" strokeWidth={3} strokeDasharray="4,3" />
          <text
            x={(x1 + x2) / 2}
            y={y1 - 5}
            textAnchor="middle"
            fill="#FCD34D"
            fontSize="7"
            fontWeight="700"
            fontFamily="Cairo, sans-serif"
          >
            كراج {op.widthM.toFixed(1)}م
          </text>
        </g>
      );
    }

    if (op.type === 'main_door') {
      const r = Math.min(18, Math.max(8, opLenPx * 0.72));
      return (
        <g key={op.id}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#070B14" strokeWidth={6} />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#10B981" strokeWidth={3.2} />
          {/* Door swing arc inward */}
          <path
            d={`M ${x1} ${y1} L ${x1} ${y1 + r} A ${r} ${r} 0 0 0 ${x1 + r} ${y1}`}
            fill="none"
            stroke="#34D399"
            strokeWidth={1.1}
            strokeDasharray="2,2"
          />
          <text
            x={(x1 + x2) / 2}
            y={y1 - 5}
            textAnchor="middle"
            fill="#6EE7B7"
            fontSize="7"
            fontWeight="700"
            fontFamily="Cairo, sans-serif"
          >
            مدخل {op.widthM.toFixed(1)}م
          </text>
        </g>
      );
    }

    // Interior door
    const swingR = Math.min(11, Math.max(5, opLenPx * 0.75));
    return (
      <g key={op.id}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#070B14" strokeWidth={3.6} />
        <path
          d={
            op.wall === 'south'
              ? `M ${x1} ${y1} L ${x1} ${y1 - swingR} A ${swingR} ${swingR} 0 0 1 ${x1 + swingR} ${y1}`
              : op.wall === 'north'
              ? `M ${x1} ${y1} L ${x1} ${y1 + swingR} A ${swingR} ${swingR} 0 0 0 ${x1 + swingR} ${y1}`
              : `M ${x1} ${y1} L ${x1 + (op.wall === 'west' ? swingR : -swingR)} ${y1}`
          }
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={0.9}
          opacity={0.75}
        />
      </g>
    );
  };

  return (
    <div className="rounded-xl overflow-hidden border border-[#1E293B] bg-[#070B14]">
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        className="w-full h-auto block"
        role="img"
        aria-label={scaledFloor.floorNameArabic}
      >
        <defs>
          <pattern
            id={`cad_grid_${scaledFloor.floorId}`}
            width={Math.max(8, ppm)}
            height={Math.max(8, ppm)}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${Math.max(8, ppm)} 0 L 0 0 0 ${Math.max(8, ppm)}`}
              fill="none"
              stroke="#1E293B"
              strokeWidth="0.55"
              opacity="0.65"
            />
          </pattern>
        </defs>

        <rect width={vw} height={vh} fill="#070B14" />
        <rect width={vw} height={vh} fill={`url(#cad_grid_${scaledFloor.floorId})`} />

        {/* Plot Boundary (Exact Scale) */}
        <rect
          x={originX}
          y={originY}
          width={drawPlotW}
          height={drawPlotH}
          fill="none"
          stroke="#EF4444"
          strokeWidth="1.6"
        />

        {/* Setback Envelope (Exact Scale) */}
        <rect
          x={envX}
          y={envY}
          width={envW}
          height={envH}
          fill="#0B1220"
          fillOpacity="0.68"
          stroke={accentHex}
          strokeWidth="1.1"
          strokeDasharray="4,3"
        />

        {/* Plot wall dimensions on ALL 4 SIDES */}
        <text
          x={originX + drawPlotW / 2}
          y={originY - 12}
          textAnchor="middle"
          fill="#FCA5A5"
          fontSize="9.5"
          fontWeight="700"
          fontFamily="monospace"
        >
          N (الواجهة) {brief.dimensions.northM}m · ارتداد {brief.setbacksM.north}m
        </text>
        <text
          x={originX + drawPlotW / 2}
          y={originY + drawPlotH + 15}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="9"
          fontFamily="monospace"
        >
          S {brief.dimensions.southM}m · ارتداد {brief.setbacksM.south}m
        </text>
        <text
          x={originX - 10}
          y={originY + drawPlotH / 2}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="9"
          fontFamily="monospace"
          transform={`rotate(-90 ${originX - 10} ${originY + drawPlotH / 2})`}
        >
          W {brief.dimensions.westM}m (sb {brief.setbacksM.west}m)
        </text>
        <text
          x={originX + drawPlotW + 12}
          y={originY + drawPlotH / 2}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="9"
          fontFamily="monospace"
          transform={`rotate(90 ${originX + drawPlotW + 12} ${originY + drawPlotH / 2})`}
        >
          E {brief.dimensions.eastM}m (sb {brief.setbacksM.east}m)
        </text>

        {/* Building net footprint outline (thick architectural wall) */}
        {bMaxX > 0 && bMaxY > 0 && (
          <rect
            x={envX}
            y={envY}
            width={bMaxX * ppm}
            height={bMaxY * ppm}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="2.8"
          />
        )}

        {/* Room polygons rendered strictly TO SCALE from geometryM */}
        {scaledFloor.rooms.map((room) => {
          const g = room.geometryM!;
          const rx = envX + g.xM * ppm;
          const ry = envY + g.yM * ppm;
          const rw = g.widthM * ppm;
          const rh = g.heightM * ppm;
          const polyPoints = (
            g.polygonM || [
              { x: g.xM, y: g.yM },
              { x: g.xM + g.widthM, y: g.yM },
              { x: g.xM + g.widthM, y: g.yM + g.heightM },
              { x: g.xM, y: g.yM + g.heightM },
            ]
          )
            .map((p) => `${envX + p.x * ppm},${envY + p.y * ppm}`)
            .join(' ');

          const showLabels = rw >= 26 && rh >= 22;
          const showWallDims = rw >= 44 && rh >= 32;

          return (
            <g key={room.id}>
              <polygon
                points={polyPoints}
                fill={room.color}
                fillOpacity="0.28"
                stroke="#CBD5E1"
                strokeWidth="1.2"
              />
              {showLabels && (
                <>
                  <text
                    x={rx + rw / 2}
                    y={ry + rh / 2 - 5}
                    textAnchor="middle"
                    fill="#F8FAFC"
                    fontSize={rw >= 72 ? '9' : '7.6'}
                    fontWeight="700"
                    fontFamily="Cairo, sans-serif"
                  >
                    {room.name.length > 17 ? room.name.slice(0, 16) + '…' : room.name}
                  </text>
                  <text
                    x={rx + rw / 2}
                    y={ry + rh / 2 + 6}
                    textAnchor="middle"
                    fill="#FCD34D"
                    fontSize="7.8"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {room.areaM2}m²
                  </text>
                  <text
                    x={rx + rw / 2}
                    y={ry + rh / 2 + 16}
                    textAnchor="middle"
                    fill="#CBD5E1"
                    fontSize="6.8"
                    fontFamily="monospace"
                  >
                    {g.widthM.toFixed(1)}×{g.heightM.toFixed(1)}m
                  </text>
                </>
              )}

              {/* Wall length labels inside room edges */}
              {showWallDims && (
                <>
                  <text
                    x={rx + rw / 2}
                    y={ry + 8}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="6.2"
                    fontFamily="monospace"
                  >
                    {g.widthM.toFixed(1)}m
                  </text>
                  <text
                    x={rx + 6}
                    y={ry + rh / 2}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="6.2"
                    fontFamily="monospace"
                    transform={`rotate(-90 ${rx + 6} ${ry + rh / 2})`}
                  >
                    {g.heightM.toFixed(1)}m
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* Render ALL explicit door/window/garage/shopfront openings on top of walls */}
        {scaledFloor.rooms.map((room) => {
          const g = room.geometryM!;
          const rx = envX + g.xM * ppm;
          const ry = envY + g.yM * ppm;
          const rw = g.widthM * ppm;
          const rh = g.heightM * ppm;
          return g.openings.map((op) => renderOpening(op, rx, ry, rw, rh));
        })}

        {/* North arrow badge */}
        <g transform={`translate(${vw - 26}, 24)`}>
          <circle r="12" fill="#0F172A" stroke="#475569" strokeWidth="1" />
          <polygon points="0,-7 -3,2 3,2" fill={accentHex} />
          <text y="8.5" textAnchor="middle" fill="#E2E8F0" fontSize="6.5" fontWeight="bold">
            N
          </text>
        </g>

        {/* Legend & TO SCALE Bar */}
        <g transform={`translate(18, ${vh - 34})`} fontFamily="Cairo, sans-serif" fontSize="8">
          <rect x="0" y="0" width={barPx} height="4" fill="#F8FAFC" />
          <rect x="0" y="0" width={barPx / 2} height="4" fill={accentHex} />
          <text x="0" y="13" fill="#CBD5E1" fontFamily="monospace" fontSize="7.5">0</text>
          <text x={barPx} y="13" textAnchor="middle" fill="#CBD5E1" fontFamily="monospace" fontSize="7.5">
            {barMeters}m (TO SCALE)
          </text>
        </g>

        <g transform={`translate(175, ${vh - 32})`} fontFamily="Cairo, sans-serif" fontSize="8" fill="#CBD5E1">
          <line x1="0" y1="4" x2="14" y2="4" stroke="#10B981" strokeWidth="3" />
          <text x="19" y="7">باب رئيسي</text>
          <line x1="66" y1="4" x2="80" y2="4" stroke="#38BDF8" strokeWidth="2.5" />
          <text x="85" y="7">نافذة</text>
          <line x1="118" y1="4" x2="132" y2="4" stroke="#F59E0B" strokeWidth="3" strokeDasharray="3,2" />
          <text x="137" y="7">كراج</text>
          <line x1="168" y1="4" x2="182" y2="4" stroke="#22D3EE" strokeWidth="3" strokeDasharray="4,2" />
          <text x="187" y="7">واجهة محل</text>
          <text x="242" y="7" fill="#94A3B8" fontFamily="monospace">
            | ارتفاع الدور: {floorHeightM.toFixed(1)}m
          </text>
        </g>

        {/* Conceptual Watermark Footer showing EXACT sum of room areas */}
        <text
          x={vw / 2}
          y={vh - 6}
          textAnchor="middle"
          fill="#F59E0B"
          fontSize="9"
          fontWeight="700"
          fontFamily="Cairo, sans-serif"
          opacity="0.9"
        >
          مسودة مفاهيم أولية — {scaledFloor.floorNameArabic} · مجموع الغرف: {roomsSumM2} م² (مطابق للبيانات)
        </text>
      </svg>
    </div>
  );
};
