import React from 'react';
import { FloorPlan } from '../../types';
import { DesignBrief } from '../../types/agents';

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
  const vw = 520;
  const vh = 360;
  const pad = 28;
  const plotW = vw - pad * 2;
  const plotH = vh - pad * 2 - 20;

  // Inner buildable box representing SBC setbacks
  const avgW = Math.max(8, (brief.dimensions.northM + brief.dimensions.southM) / 2);
  const avgD = Math.max(8, (brief.dimensions.eastM + brief.dimensions.westM) / 2);
  const sbN = (brief.setbacksM.north / avgD) * plotH;
  const sbS = (brief.setbacksM.south / avgD) * plotH;
  const sbE = (brief.setbacksM.east / avgW) * plotW;
  const sbW = (brief.setbacksM.west / avgW) * plotW;

  const bx = pad + Math.min(plotW * 0.16, sbW);
  const by = pad + Math.min(plotH * 0.16, sbN);
  const bw = Math.max(120, plotW - Math.min(plotW * 0.32, sbW + sbE));
  const bh = Math.max(100, plotH - Math.min(plotH * 0.32, sbN + sbS));

  return (
    <div className="rounded-xl overflow-hidden border border-[#1E293B] bg-[#070B14]">
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        className="w-full h-auto block"
        role="img"
        aria-label={floor.floorNameArabic}
      >
        <defs>
          <pattern id={`grid_${floor.floorId}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <path
              d="M 16 0 L 0 0 0 16"
              fill="none"
              stroke="#1E293B"
              strokeWidth="0.6"
              opacity="0.6"
            />
          </pattern>
        </defs>

        <rect width={vw} height={vh} fill="#070B14" />
        <rect width={vw} height={vh} fill={`url(#grid_${floor.floorId})`} />

        {/* Plot Boundary */}
        <rect
          x={pad}
          y={pad}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="#EF4444"
          strokeWidth="1.5"
        />

        {/* Setback Dashed Zone */}
        <rect
          x={bx}
          y={by}
          width={bw}
          height={bh}
          fill="#0F172A"
          fillOpacity="0.65"
          stroke={accentHex}
          strokeWidth="1.2"
          strokeDasharray="5,4"
        />

        {/* Dimension labels */}
        <text x={vw / 2} y={pad - 8} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="monospace">
          N {brief.dimensions.northM}m (sb {brief.setbacksM.north}m)
        </text>
        <text x={vw / 2} y={pad + plotH + 14} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="monospace">
          S {brief.dimensions.southM}m (sb {brief.setbacksM.south}m)
        </text>

        {/* Rooms mapped inside buildable envelope */}
        {floor.rooms.map((room) => {
          const rx = bx + (room.x / 100) * bw;
          const ry = by + (room.y / 100) * bh;
          const rw = Math.max(26, (room.width / 100) * bw);
          const rh = Math.max(22, (room.height / 100) * bh);
          const clampedW = Math.min(rw, bx + bw - rx - 2);
          const clampedH = Math.min(rh, by + bh - ry - 2);
          return (
            <g key={room.id}>
              <rect
                x={rx}
                y={ry}
                width={Math.max(18, clampedW)}
                height={Math.max(16, clampedH)}
                rx="4"
                fill={room.color}
                fillOpacity="0.32"
                stroke={room.color}
                strokeWidth="1.4"
              />
              <text
                x={rx + Math.max(18, clampedW) / 2}
                y={ry + Math.max(16, clampedH) / 2 - 2}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="9.5"
                fontWeight="700"
                fontFamily="Cairo, sans-serif"
              >
                {room.name.length > 18 ? room.name.slice(0, 17) + '…' : room.name}
              </text>
              <text
                x={rx + Math.max(18, clampedW) / 2}
                y={ry + Math.max(16, clampedH) / 2 + 10}
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="8.5"
                fontFamily="monospace"
              >
                {room.areaM2}m²
              </text>
            </g>
          );
        })}

        {/* North arrow badge */}
        <g transform={`translate(${vw - 26}, 22)`}>
          <circle r="11" fill="#0F172A" stroke="#475569" strokeWidth="1" />
          <polygon points="0,-7 -3,2 3,2" fill={accentHex} />
          <text y="8" textAnchor="middle" fill="#E2E8F0" fontSize="6.5" fontWeight="bold">
            N
          </text>
        </g>

        {/* Conceptual Watermark Footer */}
        <text
          x={vw / 2}
          y={vh - 5}
          textAnchor="middle"
          fill="#F59E0B"
          fontSize="9"
          fontWeight="700"
          fontFamily="Cairo, sans-serif"
          opacity="0.85"
        >
          مسودة مفاهيم أولية — {floor.floorNameArabic} ({floor.builtUpArea} م²)
        </text>
      </svg>
    </div>
  );
};
