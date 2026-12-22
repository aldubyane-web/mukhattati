import { BlueprintOption, FacadeOption, FacadeStyleType, LandDocumentData } from '../types';

export interface ExactFacadeOpeningInput {
  id: string;
  type: 'main_door' | 'door' | 'window' | 'garage' | 'shopfront';
  label: string;
  roomName: string;
  offsetM: number;
  widthM: number;
  heightM: number;
  sillHeightM: number;
}

export interface ExactFacadeSpecInput {
  buildingWidthM: number;
  parapetHeightM: number;
  floorHeights: { floorId: string; label: string; heightM: number; isAnnex?: boolean }[];
  groundOpenings: ExactFacadeOpeningInput[];
}

export interface FacadeElevationOptions {
  styleId: FacadeStyleType;
  landData: LandDocumentData;
  blueprint: BlueprintOption;
  palette?: FacadeOption['colorPalette'];
  exactFacadeSpec?: ExactFacadeSpecInput;
  width?: number;
  height?: number;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Converts an SVG string into a safe UTF-8 Data URL for <img> tags.
 */
export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Derives exact architectural elevation geometry metrics (activity, floor breakdown,
 * individual floor heights, total height, frontage width, street width) from license/survey data.
 */
export function deriveElevationMetrics(landData: LandDocumentData, blueprint: BlueprintOption) {
  const frontageM = Math.max(
    6,
    Number(landData?.boundaries?.north?.length || landData?.boundaries?.south?.length || 20)
  );
  const streetWidthM = Math.max(
    Number(landData?.boundaries?.north?.streetWidth || 0),
    Number(landData?.boundaries?.south?.streetWidth || 0),
    12
  );
  const setbackSide =
    Number(landData?.boundaries?.east?.actualSetback || 2) +
    Number(landData?.boundaries?.west?.actualSetback || 2);
  const buildingWidthM = Math.max(5, Number((frontageM - setbackSide).toFixed(2)));

  const zoning = landData?.zoning || 'residential';
  const comps = Array.isArray(landData?.extractedComponents) ? landData.extractedComponents : [];
  const hasComps = comps.length > 0;
  const shopComp = comps.find((c) => c.floorType === 'commercial_shops');

  const hasShops = Boolean(
    shopComp ||
      (landData?.commercialShopsConfig?.enabled &&
        (zoning === 'commercial' || landData?.commercialShopsConfig?.hasCommercialStreet))
  );
  const isCommercial =
    zoning === 'commercial' || zoning === 'markets_centers' || zoning === 'malls_public' || hasShops;

  const rawMaxFloors = Number(landData?.maxFloors || 0);
  const bpFloors = Array.isArray(blueprint?.floors) ? blueprint.floors : [];
  const bpFloorsCount = bpFloors.length;

  let floors: { label: string; heightM: number; isAnnex?: boolean; isShowroom?: boolean }[] = [];

  if (hasComps) {
    const hasGroundOrShop = comps.some((c) => c.floorType === 'ground' || c.floorType === 'commercial_shops');
    if (hasGroundOrShop || comps.every((c) => c.floorType === 'basement' || c.floorType === 'other')) {
      const gComp = comps.find((c) => c.floorType === 'ground');
      floors.push({
        label: isCommercial ? 'الأرضي (معارض)' : gComp?.name || 'الدور الأرضي',
        heightM: isCommercial ? (zoning === 'malls_public' ? 6.0 : 5.2) : 3.9,
        isShowroom: isCommercial,
      });
    }

    const firstComps = comps.filter((c) => c.floorType === 'first');
    firstComps.forEach((fc, idx) => {
      floors.push({
        label: fc.name || (idx === 0 ? 'الدور الأول' : `الدور ${idx + 2}`),
        heightM: isCommercial ? 3.6 : 3.5,
      });
    });

    const typicalComps = comps.filter((c) => c.floorType === 'typical');
    if (typicalComps.length > 0) {
      const targetUpperFromMax = Math.max(1, Math.floor(rawMaxFloors || 1) - 1 - firstComps.length);
      if (typicalComps.length === 1 && targetUpperFromMax > 1) {
        for (let t = 0; t < Math.min(6, targetUpperFromMax); t++) {
          floors.push({
            label: `${typicalComps[0].name || 'دور متكرر'} (${t + 1})`,
            heightM: isCommercial ? 3.6 : 3.4,
          });
        }
      } else {
        typicalComps.forEach((tc, idx) => {
          floors.push({
            label: tc.name || `دور متكرر (${idx + 1})`,
            heightM: isCommercial ? 3.6 : 3.4,
          });
        });
      }
    }

    const annexComps = comps.filter((c) => c.floorType === 'annex');
    annexComps.forEach((ac) => {
      floors.push({
        label: ac.name || 'ملحق علوي',
        heightM: 3.2,
        isAnnex: true,
      });
    });
  } else if (isCommercial) {
    const nonBasementBp = bpFloors.filter((f) => f.floorId !== 'basement').length;
    const totalStories = Math.max(1, Math.min(8, Math.round(rawMaxFloors || nonBasementBp || 2)));
    const groundH = zoning === 'malls_public' ? 6.0 : 5.2;
    floors.push({
      label: 'الأرضي (معارض)',
      heightM: groundH,
      isShowroom: true,
    });
    for (let i = 1; i < totalStories; i++) {
      floors.push({
        label: i === 1 ? 'الأول (ميزانين/مكاتب)' : `المتكرر (${i})`,
        heightM: 3.6,
      });
    }
  } else {
    const hasFirstInBp = bpFloors.some((f) => f.floorId === 'first');
    const hasAnnexInBp = bpFloors.some((f) => f.floorId === 'roof');
    const hasAnnex =
      hasAnnexInBp ||
      rawMaxFloors === 2.5 ||
      (rawMaxFloors >= 1.5 && rawMaxFloors % 1 !== 0);
    const fullStories =
      bpFloorsCount > 0 && !hasFirstInBp && rawMaxFloors < 2
        ? 1
        : Math.max(1, Math.min(6, Math.floor(rawMaxFloors || (hasFirstInBp ? 2 : 1))));

    floors.push({ label: 'الدور الأرضي', heightM: 3.9 });
    for (let i = 1; i < fullStories; i++) {
      floors.push({
        label: i === 1 ? 'الدور الأول' : `الدور ${i + 1}`,
        heightM: 3.5,
      });
    }
    if (hasAnnex) {
      floors.push({ label: 'ملحق علوي', heightM: 3.2, isAnnex: true });
    }
  }

  if (floors.length === 0) {
    floors.push({ label: 'الدور الأرضي', heightM: 3.9, isShowroom: isCommercial });
  }

  const parapetH = 1.2;
  const occupiedHeightM = floors.reduce((s, f) => s + f.heightM, 0);
  const totalHeightM = Number((occupiedHeightM + parapetH).toFixed(2));

  const literalActivity =
    landData?.buildingTypeLiteral &&
    landData.buildingTypeLiteral !== 'غير مذكور في المستند' &&
    landData.buildingTypeLiteral !== 'غير واضح'
      ? landData.buildingTypeLiteral
      : '';

  const activityLabel =
    literalActivity ||
    (zoning === 'malls_public'
      ? 'مول / مجمع تجاري عام'
      : zoning === 'markets_centers'
      ? 'مركز تجاري / ستريب مول'
      : isCommercial
      ? `مبنى تجاري (${Math.max(1, Number(shopComp?.unitsCount || landData?.commercialShopsConfig?.shopCount || 3))} معارض)`
      : fullStoriesLabel(floors));

  return {
    frontageM,
    buildingWidthM,
    streetWidthM,
    isCommercial,
    hasShops,
    zoning,
    floors,
    parapetH,
    occupiedHeightM,
    totalHeightM,
    activityLabel,
    shopCount: Math.max(
      1,
      Math.min(6, Number(shopComp?.unitsCount || landData?.commercialShopsConfig?.shopCount || Math.round(buildingWidthM / 4.5) || 3))
    ),
  };
}

function fullStoriesLabel(floors: { isAnnex?: boolean }[]): string {
  const fullCount = floors.filter((f) => !f.isAnnex).length;
  const hasAnnex = floors.some((f) => f.isAnnex);
  if (fullCount === 1 && !hasAnnex) return 'فيلا / مبنى سكني (دور أرضي فقط)';
  if (fullCount === 2 && hasAnnex) return 'فيلا سكنية (أرضي + أول + ملحق)';
  if (fullCount === 2 && !hasAnnex) return 'فيلا سكنية (دور أرضي + دور أول)';
  return `مبنى سكني (${fullCount} أدوار${hasAnnex ? ' + ملحق' : ''})`;
}

/**
 * Dynamic Architectural Elevation Engine (16:9 High-Resolution Vector CAD Elevation)
 * Programmatically builds every floor, glazing ratio, overhang, shading, boundary wall,
 * commercial double-height gallery, and CAD engineering dimension line from actual permit/survey data.
 */
export function generateArchitecturalElevationSVG({
  styleId,
  landData,
  blueprint,
  palette,
  exactFacadeSpec,
  width = 1280,
  height = 720,
}: FacadeElevationOptions): string {
  const baseMetrics = deriveElevationMetrics(landData, blueprint);
  const m = exactFacadeSpec
    ? {
        ...baseMetrics,
        buildingWidthM: exactFacadeSpec.buildingWidthM || baseMetrics.buildingWidthM,
        floors:
          exactFacadeSpec.floorHeights && exactFacadeSpec.floorHeights.length > 0
            ? exactFacadeSpec.floorHeights.map((fh) => ({
                label: fh.label,
                heightM: fh.heightM,
                isAnnex: fh.isAnnex,
                isShowroom: baseMetrics.isCommercial && fh.floorId === 'ground',
              }))
            : baseMetrics.floors,
        parapetH: exactFacadeSpec.parapetHeightM || baseMetrics.parapetH,
        occupiedHeightM:
          exactFacadeSpec.floorHeights && exactFacadeSpec.floorHeights.length > 0
            ? exactFacadeSpec.floorHeights.reduce((s, fh) => s + fh.heightM, 0)
            : baseMetrics.occupiedHeightM,
        totalHeightM:
          exactFacadeSpec.floorHeights && exactFacadeSpec.floorHeights.length > 0
            ? Number(
                (
                  exactFacadeSpec.floorHeights.reduce((s, fh) => s + fh.heightM, 0) +
                  (exactFacadeSpec.parapetHeightM || baseMetrics.parapetH)
                ).toFixed(2)
              )
            : baseMetrics.totalHeightM,
      }
    : baseMetrics;
  const rawCity = (landData?.city || '').trim();
  const city = rawCity === 'غير مذكور في المستند' || rawCity === 'غير واضح' ? '' : rawCity;
  const rawNeighborhood = (landData?.neighborhood || '').trim();
  const neighborhood =
    rawNeighborhood === 'غير مذكور في المستند' || rawNeighborhood === 'غير واضح' ? '' : rawNeighborhood;
  const isHejazi =
    city.includes('جدة') || city.includes('مكة') || city.includes('المدينة') || city.includes('ينبع');

  // Authentic material palettes per style
  const pPrimary =
    palette?.primaryHex ||
    (styleId === 'modern_luxury' ? '#CBD5E1' : styleId === 'neoclassic_luxury' ? '#F3ECE0' : '#E3C38D');
  const pSecondary =
    palette?.secondaryHex ||
    (styleId === 'modern_luxury' ? '#334155' : styleId === 'neoclassic_luxury' ? '#C7AE88' : '#8C6239');
  const pAccent =
    palette?.accentHex ||
    (styleId === 'modern_luxury' ? '#B4723D' : styleId === 'neoclassic_luxury' ? '#A67C46' : '#6B4226');
  const pGlass =
    palette?.glassHex ||
    (styleId === 'modern_luxury' ? '#1E3A5F' : styleId === 'neoclassic_luxury' ? '#475569' : '#334155');

  const styleTitleAr =
    styleId === 'modern_luxury'
      ? 'الطراز الأول: واجهة مودرن فاخرة (Modern Luxury)'
      : styleId === 'neoclassic_luxury'
      ? 'الطراز الثاني: واجهة نيو كلاسيك فاخرة (Neo-Classic)'
      : isHejazi
      ? 'الطراز الثالث: واجهة تراثية حجازية معاصرة'
      : 'الطراز الثالث: واجهة سلمانية / تراثية سعودية فاخرة';

  // Proportional geometric canvas mapping (safe padding from header & right dims)
  const groundY = 580;
  const topSafeY = 122;
  const maxDrawableH = groundY - topSafeY;
  const pxPerMeterV = Math.min(34, maxDrawableH / Math.max(8, m.totalHeightM + 1.5));

  const plotSpanPx = Math.min(720, Math.max(460, 390 + Math.min(40, m.frontageM) * 8));
  const centerX = 500;
  const plotLeft = Math.round(centerX - plotSpanPx / 2);
  const plotRight = Math.round(centerX + plotSpanPx / 2);

  // Setback indentation on facade canvas
  const sideRatio = Math.max(0.7, Math.min(0.92, m.buildingWidthM / m.frontageM));
  const bWidth = Math.round(plotSpanPx * sideRatio);
  const bLeft = Math.round(centerX - bWidth / 2);
  const bRight = bLeft + bWidth;

  // Compute Y coordinates for each floor bottom-up
  interface FloorBand {
    label: string;
    heightM: number;
    yBottom: number;
    yTop: number;
    levelM: number;
    isAnnex?: boolean;
    isShowroom?: boolean;
    x: number;
    w: number;
  }

  const floorBands: FloorBand[] = [];
  let cursorY = groundY;
  let accumM = 0;

  m.floors.forEach((fl) => {
    const hPx = Math.max(28, Math.round(fl.heightM * pxPerMeterV));
    const yBottom = cursorY;
    const yTop = cursorY - hPx;
    accumM = Number((accumM + fl.heightM).toFixed(2));
    const w = fl.isAnnex ? Math.round(bWidth * 0.62) : bWidth;
    const x = fl.isAnnex ? Math.round(centerX - w / 2) : bLeft;
    floorBands.push({
      label: fl.label,
      heightM: fl.heightM,
      yBottom,
      yTop,
      levelM: accumM,
      isAnnex: fl.isAnnex,
      isShowroom: fl.isShowroom,
      x,
      w,
    });
    cursorY = yTop;
  });

  const parapetPx = Math.max(12, Math.round(m.parapetH * pxPerMeterV));
  const topBand = floorBands[floorBands.length - 1];
  const roofParapetY = Math.max(92, topBand.yTop - parapetPx);

  // Helpers
  const drawPalm = (cx: number, baseY: number, scale: number) => `
    <g transform="translate(${cx},${baseY}) scale(${scale})">
      <path d="M-3,0 Q-1,-50 0,-105 L5,-105 Q4,-50 5,0 Z" fill="#5C4033"/>
      <path d="M2,-104 Q-42,-125 -64,-92 Q-32,-104 2,-100 Z" fill="#15803D"/>
      <path d="M2,-104 Q44,-128 66,-94 Q34,-105 2,-100 Z" fill="#16A34A"/>
      <path d="M2,-106 Q-30,-142 -48,-130 Q-18,-118 2,-104 Z" fill="#22C55E"/>
      <path d="M2,-106 Q32,-142 52,-130 Q20,-118 2,-104 Z" fill="#15803D"/>
      <path d="M2,-108 Q0,-154 4,-148 Q9,-124 3,-104 Z" fill="#16A34A"/>
    </g>
  `;

  // Commercial showroom bay renderer
  const renderCommercialGroundBays = (fb: FloorBand, frameColor: string, accentColor: string) => {
    const gap = 14;
    const pad = 20;
    const usable = fb.w - pad * 2 - gap * (m.shopCount - 1);
    const sw = Math.max(36, usable / m.shopCount);
    const h = fb.yBottom - fb.yTop;
    let out = '';
    for (let i = 0; i < m.shopCount; i++) {
      const sx = fb.x + pad + i * (sw + gap);
      out += `
        <rect x="${sx}" y="${fb.yTop + 22}" width="${sw}" height="${Math.max(18, h - 22)}" fill="url(#glassGrad)" stroke="${frameColor}" stroke-width="2.5"/>
        <rect x="${sx + 4}" y="${fb.yTop + 5}" width="${Math.max(12, sw - 8)}" height="13" rx="2" fill="#0F172A" stroke="${accentColor}" stroke-width="1"/>
        <line x1="${sx + sw * 0.5}" y1="${fb.yTop + 22}" x2="${sx + sw * 0.5}" y2="${fb.yBottom}" stroke="${frameColor}" stroke-width="1.8"/>
        <line x1="${sx}" y1="${fb.yTop + h * 0.52}" x2="${sx + sw}" y2="${fb.yTop + h * 0.52}" stroke="${frameColor}" stroke-width="1.4" opacity="0.7"/>
        <rect x="${sx + sw * 0.34}" y="${fb.yBottom - Math.min(48, h * 0.45)}" width="${sw * 0.32}" height="${Math.min(48, h * 0.45)}" fill="#0F172A" opacity="0.55" stroke="${accentColor}" stroke-width="1.2"/>
      `;
    }
    return out;
  };

  // Exact meter-based ground-floor opening renderer derived from the selected plan
  const renderExactGroundOpenings = (fb: FloorBand, frameColor: string, accentColor: string) => {
    const ops = exactFacadeSpec?.groundOpenings || [];
    if (ops.length === 0) return '';
    const pxPerMeterH = fb.w / Math.max(1, m.buildingWidthM);
    const pxPerMeterVLocal = (fb.yBottom - fb.yTop) / Math.max(1, fb.heightM);
    let out = '';
    for (const op of ops) {
      const ox = fb.x + op.offsetM * pxPerMeterH;
      const ow = Math.max(12, op.widthM * pxPerMeterH);
      const oh = Math.max(16, op.heightM * pxPerMeterVLocal);
      const oy = fb.yBottom - op.sillHeightM * pxPerMeterVLocal - oh;

      if (op.type === 'main_door') {
        out += `
          <rect x="${ox - 3}" y="${oy - 3}" width="${ow + 6}" height="${oh + 3}" fill="${pPrimary}" stroke="${accentColor}" stroke-width="1.6"/>
          <rect x="${ox}" y="${oy}" width="${ow}" height="${oh}" fill="#5C3618" stroke="${frameColor}" stroke-width="2"/>
          <line x1="${ox + ow / 2}" y1="${oy}" x2="${ox + ow / 2}" y2="${fb.yBottom}" stroke="${accentColor}" stroke-width="1.4"/>
          <line x1="${ox + ow * 0.72}" y1="${oy + oh * 0.45}" x2="${ox + ow * 0.72}" y2="${oy + oh * 0.65}" stroke="#FBBF24" stroke-width="2.4"/>
          <text x="${ox + ow / 2}" y="${oy - 7}" text-anchor="middle" fill="#6EE7B7" font-family="Cairo, sans-serif" font-size="9" font-weight="700">مدخل ${op.widthM.toFixed(1)}م</text>
        `;
      } else if (op.type === 'garage') {
        out += `
          <rect x="${ox}" y="${oy}" width="${ow}" height="${oh}" fill="#1E293B" stroke="${frameColor}" stroke-width="2.4"/>
          ${Array.from({ length: 4 }, (_, k) => `<line x1="${ox + 2}" y1="${oy + 8 + k * Math.max(7, Math.floor((oh - 12) / 4))}" x2="${ox + ow - 2}" y2="${oy + 8 + k * Math.max(7, Math.floor((oh - 12) / 4))}" stroke="#475569" stroke-width="1.4"/>`).join('')}
          <text x="${ox + ow / 2}" y="${oy - 7}" text-anchor="middle" fill="#FCD34D" font-family="Cairo, sans-serif" font-size="9" font-weight="700">كراج ${op.widthM.toFixed(1)}م</text>
        `;
      } else if (op.type === 'shopfront') {
        out += `
          <rect x="${ox}" y="${oy}" width="${ow}" height="${oh}" fill="url(#glassGrad)" stroke="${frameColor}" stroke-width="2.2"/>
          <rect x="${ox + 3}" y="${oy - 14}" width="${Math.max(12, ow - 6)}" height="12" rx="2" fill="#0F172A" stroke="${accentColor}" stroke-width="1"/>
          <line x1="${ox + ow / 2}" y1="${oy}" x2="${ox + ow / 2}" y2="${fb.yBottom}" stroke="${frameColor}" stroke-width="1.6"/>
          <text x="${ox + ow / 2}" y="${oy - 5}" text-anchor="middle" fill="#FDE68A" font-family="Cairo, sans-serif" font-size="8" font-weight="700">محل ${op.widthM.toFixed(1)}م</text>
        `;
      } else {
        out += `
          <rect x="${ox - 2}" y="${oy - 2}" width="${ow + 4}" height="${oh + 4}" fill="${styleId === 'neoclassic_luxury' ? pSecondary : frameColor}"/>
          <rect x="${ox}" y="${oy}" width="${ow}" height="${oh}" fill="url(#glassGrad)" stroke="${styleId === 'neoclassic_luxury' ? '#FAF5EC' : frameColor}" stroke-width="1.8"/>
          <line x1="${ox + ow / 2}" y1="${oy}" x2="${ox + ow / 2}" y2="${oy + oh}" stroke="${frameColor}" stroke-width="1.2"/>
          <text x="${ox + ow / 2}" y="${oy - 6}" text-anchor="middle" fill="#BAE6FD" font-family="Cairo, sans-serif" font-size="8.5" font-weight="700">نافذة ${op.widthM.toFixed(1)}م</text>
        `;
      }
    }
    return out;
  };

  const hasExactGroundOps = Boolean(exactFacadeSpec && exactFacadeSpec.groundOpenings.length > 0);
  let elevationMarkup = '';

  if (styleId === 'modern_luxury') {
    floorBands.forEach((fb, idx) => {
      const h = fb.yBottom - fb.yTop;
      const cantL = idx > 0 && !fb.isAnnex ? -18 : 0;
      const cantR = idx > 0 && !fb.isAnnex ? 16 : 0;
      const baseFill = idx % 2 === 0 ? pSecondary : pPrimary;
      const innerFill = idx % 2 === 0 ? '#475569' : '#E2E8F0';

      elevationMarkup += `
        <rect x="${fb.x + cantL}" y="${fb.yTop}" width="${fb.w + Math.abs(cantL) + cantR}" height="${h}" fill="${baseFill}" stroke="#1E293B" stroke-width="1.8"/>
      `;

      if (idx === 0 && hasExactGroundOps) {
        elevationMarkup += renderExactGroundOpenings(fb, '#0F172A', '#F59E0B');
      } else if (fb.isShowroom) {
        elevationMarkup += renderCommercialGroundBays(fb, '#0F172A', '#F59E0B');
      } else if (idx === 0) {
        const glassW = Math.round(fb.w * 0.36);
        const doorW = Math.round(fb.w * 0.16);
        const carW = Math.round(fb.w * 0.25);
        elevationMarkup += `
          <rect x="${fb.x + 22}" y="${fb.yTop + 16}" width="${glassW}" height="${Math.max(16, h - 16)}" fill="url(#glassGrad)" stroke="#0F172A" stroke-width="3"/>
          <line x1="${fb.x + 22 + glassW * 0.5}" y1="${fb.yTop + 16}" x2="${fb.x + 22 + glassW * 0.5}" y2="${fb.yBottom}" stroke="#0F172A" stroke-width="2.5"/>
          <rect x="${fb.x + 34 + glassW}" y="${fb.yTop + 10}" width="${doorW}" height="${Math.max(16, h - 10)}" fill="${pPrimary}"/>
          <rect x="${fb.x + 34 + glassW + doorW * 0.2}" y="${fb.yTop + 18}" width="${doorW * 0.6}" height="${Math.max(14, h - 18)}" fill="${pAccent}" stroke="#451A03" stroke-width="2"/>
          <line x1="${fb.x + 34 + glassW + doorW * 0.72}" y1="${fb.yTop + 30}" x2="${fb.x + 34 + glassW + doorW * 0.72}" y2="${fb.yBottom - 14}" stroke="#FBBF24" stroke-width="3"/>
          <rect x="${fb.x + fb.w - carW - 20}" y="${fb.yTop + 18}" width="${carW}" height="${Math.max(14, h - 18)}" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
          ${Array.from({ length: 4 }, (_, k) => `<line x1="${fb.x + fb.w - carW - 16}" y1="${fb.yTop + 28 + k * Math.max(8, Math.floor((h - 32) / 4))}" x2="${fb.x + fb.w - 24}" y2="${fb.yTop + 28 + k * Math.max(8, Math.floor((h - 32) / 4))}" stroke="#334155" stroke-width="1.5"/>`).join('')}
        `;
      } else {
        const leftBoxW = Math.round(fb.w * 0.42);
        const woodW = Math.round(fb.w * 0.22);
        const rightWinW = Math.max(46, fb.w - leftBoxW - woodW - 50);
        const wpcX = fb.x + leftBoxW + 16;

        elevationMarkup += `
          <rect x="${fb.x + cantL}" y="${fb.yTop + 4}" width="${leftBoxW}" height="${Math.max(16, h - 4)}" fill="${innerFill}" stroke="#334155" stroke-width="1.5"/>
          <rect x="${fb.x + cantL + 14}" y="${fb.yTop + 14}" width="${Math.max(18, leftBoxW - 28)}" height="${Math.max(12, h - 26)}" fill="url(#glassGrad)" stroke="#0F172A" stroke-width="2.5"/>
          <rect x="${wpcX}" y="${fb.yTop + 6}" width="${woodW}" height="${Math.max(14, h - 6)}" fill="${pAccent}"/>
          ${Array.from({ length: Math.max(3, Math.floor(woodW / 14)) }, (_, k) => `<line x1="${wpcX + 8 + k * 14}" y1="${fb.yTop + 6}" x2="${wpcX + 8 + k * 14}" y2="${fb.yBottom}" stroke="#5C3216" stroke-width="2"/>`).join('')}
          <rect x="${wpcX + woodW + 14}" y="${fb.yTop + 12}" width="${rightWinW}" height="${Math.max(12, h - 22)}" fill="url(#glassGrad)" stroke="#0F172A" stroke-width="2.5"/>
          <line x1="${fb.x + cantL + 4}" y1="${fb.yBottom - 1}" x2="${fb.x + fb.w + cantR - 4}" y2="${fb.yBottom - 1}" stroke="#FBBF24" stroke-width="2.4" filter="url(#glow)"/>
          <rect x="${fb.x + cantL}" y="${fb.yBottom}" width="${fb.w + Math.abs(cantL) + cantR}" height="5" fill="#020617" opacity="0.38"/>
        `;
      }
    });

    elevationMarkup += `<rect x="${topBand.x - 10}" y="${roofParapetY}" width="${topBand.w + 20}" height="${parapetPx}" fill="${pPrimary}" stroke="#334155" stroke-width="1.5"/>`;

    if (!m.isCommercial) {
      const wallH = Math.round(2.0 * pxPerMeterV);
      elevationMarkup += `
        <rect x="${plotLeft}" y="${groundY - wallH}" width="${Math.max(48, bLeft - plotLeft + 30)}" height="${wallH}" fill="${pPrimary}" stroke="#475569" stroke-width="1.5"/>
        <rect x="${bRight - 30}" y="${groundY - wallH}" width="${Math.max(48, plotRight - bRight + 30)}" height="${wallH}" fill="${pPrimary}" stroke="#475569" stroke-width="1.5"/>
        <rect x="${plotLeft + 20}" y="${groundY - wallH + 4}" width="40" height="${Math.max(10, wallH - 4)}" fill="#1E293B" stroke="#0F172A" stroke-width="1.2"/>
      `;
    }
  } else if (styleId === 'neoclassic_luxury') {
    floorBands.forEach((fb, idx) => {
      const h = fb.yBottom - fb.yTop;
      elevationMarkup += `
        <rect x="${fb.x}" y="${fb.yTop}" width="${fb.w}" height="${h}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="2"/>
        <rect x="${fb.x - 8}" y="${fb.yTop}" width="${fb.w + 16}" height="7" fill="${pSecondary}"/>
      `;

      if (idx === 0 && hasExactGroundOps) {
        elevationMarkup += renderExactGroundOpenings(fb, pSecondary, pAccent);
      } else if (fb.isShowroom) {
        elevationMarkup += renderCommercialGroundBays(fb, pSecondary, pAccent);
      } else {
        const wingWinOffsets = [0.09, 0.22, 0.72, 0.85];
        wingWinOffsets.forEach((ratio) => {
          const wx = fb.x + fb.w * ratio;
          const ww = Math.max(20, Math.round(fb.w * 0.068));
          const wh = Math.max(18, h - 22);
          elevationMarkup += `
            <rect x="${wx - 4}" y="${fb.yTop + 12}" width="${ww + 8}" height="${wh + 5}" fill="${pSecondary}"/>
            <rect x="${wx}" y="${fb.yTop + 15}" width="${ww}" height="${wh}" fill="url(#glassGrad)" stroke="#FAF5EC" stroke-width="1.5"/>
            <rect x="${wx - 6}" y="${fb.yTop + 9}" width="${ww + 12}" height="4" fill="${pAccent}"/>
          `;
        });

        const portW = Math.round(fb.w * 0.16);
        const portX = Math.round(centerX - portW / 2);
        if (idx === 0) {
          elevationMarkup += `
            <rect x="${portX}" y="${fb.yTop + 12}" width="${portW}" height="${Math.max(18, h - 12)}" rx="${Math.round(portW / 2)}" fill="#4E342E" stroke="${pAccent}" stroke-width="3"/>
            <line x1="${centerX}" y1="${fb.yTop + 14}" x2="${centerX}" y2="${fb.yBottom}" stroke="${pAccent}" stroke-width="1.8"/>
          `;
        } else {
          elevationMarkup += `
            <rect x="${portX}" y="${fb.yTop + 12}" width="${portW}" height="${Math.max(16, h - 18)}" rx="${Math.round(portW * 0.45)}" fill="url(#glassGrad)" stroke="${pSecondary}" stroke-width="3"/>
          `;
        }
      }
    });

    const mainTopBand = floorBands.filter((f) => !f.isAnnex).slice(-1)[0] || floorBands[0];
    const colRatios = [0.04, 0.34, 0.41, 0.59, 0.66, 0.96];
    colRatios.forEach((r) => {
      const cx = bLeft + bWidth * r;
      const colH = groundY - mainTopBand.yTop;
      elevationMarkup += `
        <rect x="${cx - 6}" y="${mainTopBand.yTop + 7}" width="12" height="${Math.max(12, colH - 7)}" fill="#FAF5EC" stroke="${pSecondary}" stroke-width="1.3"/>
        <rect x="${cx - 10}" y="${mainTopBand.yTop + 5}" width="20" height="8" fill="${pSecondary}" stroke="${pAccent}" stroke-width="0.8"/>
        <rect x="${cx - 9}" y="${groundY - 8}" width="18" height="8" fill="${pSecondary}"/>
      `;
    });

    const pedTopY = Math.max(88, roofParapetY - 24);
    elevationMarkup += `
      <rect x="${topBand.x - 10}" y="${roofParapetY}" width="${topBand.w + 20}" height="${parapetPx}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="2"/>
      <polygon points="${centerX - topBand.w * 0.34},${roofParapetY} ${centerX},${pedTopY} ${centerX + topBand.w * 0.34},${roofParapetY}" fill="${pSecondary}" stroke="${pAccent}" stroke-width="1.8"/>
    `;

    if (!m.isCommercial) {
      const wallH = Math.round(2.0 * pxPerMeterV);
      elevationMarkup += `
        <rect x="${plotLeft}" y="${groundY - wallH}" width="${Math.max(48, bLeft - plotLeft + 28)}" height="${wallH}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="1.8"/>
        <rect x="${bRight - 28}" y="${groundY - wallH}" width="${Math.max(48, plotRight - bRight + 28)}" height="${wallH}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="1.8"/>
      `;
    }
  } else {
    floorBands.forEach((fb, idx) => {
      const h = fb.yBottom - fb.yTop;
      elevationMarkup += `
        <rect x="${fb.x}" y="${fb.yTop}" width="${fb.w}" height="${h}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="2"/>
      `;

      if (idx === 0 && hasExactGroundOps) {
        elevationMarkup += renderExactGroundOpenings(fb, pSecondary, pAccent);
      } else if (fb.isShowroom) {
        elevationMarkup += renderCommercialGroundBays(fb, pSecondary, pAccent);
      } else {
        [fb.x + fb.w * 0.12, fb.x + fb.w * 0.18, fb.x + fb.w * 0.82, fb.x + fb.w * 0.88].forEach((tx) => {
          elevationMarkup += `
            <polygon points="${tx},${fb.yTop + 14} ${tx - 6},${fb.yTop + 26} ${tx + 6},${fb.yTop + 26}" fill="#2D1B10"/>
            ${h > 70 ? `<polygon points="${tx},${fb.yTop + 36} ${tx - 6},${fb.yTop + 48} ${tx + 6},${fb.yTop + 48}" fill="#2D1B10"/>` : ''}
          `;
        });

        if (idx === 0) {
          const doorW = Math.round(fb.w * 0.16);
          const doorX = Math.round(centerX - doorW / 2);
          elevationMarkup += `
            <rect x="${fb.x + fb.w * 0.25}" y="${fb.yTop + 14}" width="${fb.w * 0.14}" height="${Math.max(16, h - 20)}" fill="#2D1B10" stroke="${pSecondary}" stroke-width="2"/>
            <rect x="${fb.x + fb.w * 0.25 + 5}" y="${fb.yTop + 19}" width="${fb.w * 0.14 - 10}" height="${Math.max(12, h - 28)}" fill="url(#glassGrad)"/>
            <rect x="${fb.x + fb.w * 0.61}" y="${fb.yTop + 14}" width="${fb.w * 0.14}" height="${Math.max(16, h - 20)}" fill="#2D1B10" stroke="${pSecondary}" stroke-width="2"/>
            <rect x="${fb.x + fb.w * 0.61 + 5}" y="${fb.yTop + 19}" width="${fb.w * 0.14 - 10}" height="${Math.max(12, h - 28)}" fill="url(#glassGrad)"/>
            <rect x="${doorX}" y="${fb.yTop + 10}" width="${doorW}" height="${Math.max(16, h - 10)}" fill="${pSecondary}" stroke="${pAccent}" stroke-width="2.5"/>
            <rect x="${doorX + 8}" y="${fb.yTop + 17}" width="${Math.max(10, doorW - 16)}" height="${Math.max(12, h - 17)}" fill="#5C3618" stroke="#D97706" stroke-width="1.5"/>
            <line x1="${centerX}" y1="${fb.yTop + 17}" x2="${centerX}" y2="${fb.yBottom}" stroke="#D97706" stroke-width="1.5"/>
          `;
        } else {
          const mashW = Math.round(fb.w * 0.44);
          const mashX = Math.round(centerX - mashW / 2);
          elevationMarkup += `
            <rect x="${mashX}" y="${fb.yTop + 10}" width="${mashW}" height="${Math.max(14, h - 18)}" fill="url(#glassGrad)" stroke="${pSecondary}" stroke-width="2.5"/>
            <rect x="${mashX}" y="${fb.yTop + 10}" width="${mashW}" height="${Math.max(14, h - 18)}" fill="${pSecondary}" opacity="0.56"/>
            ${Array.from({ length: Math.max(5, Math.floor(mashW / 22)) }, (_, k) => `<line x1="${mashX + 12 + k * 22}" y1="${fb.yTop + 12}" x2="${mashX + 12 + k * 22}" y2="${fb.yBottom - 8}" stroke="#F59E0B" stroke-width="1.5" opacity="0.7"/>`).join('')}
            <rect x="${mashX - 10}" y="${fb.yBottom - 7}" width="${mashW + 20}" height="7" fill="${pSecondary}"/>
            <rect x="${fb.x}" y="${fb.yBottom}" width="${fb.w}" height="4" fill="#1C0F06" opacity="0.32"/>
          `;
        }
      }
    });

    const merlonCount = Math.max(5, Math.floor(topBand.w / 44));
    const merlonStep = topBand.w / merlonCount;
    elevationMarkup += `
      <rect x="${topBand.x - 6}" y="${roofParapetY}" width="${topBand.w + 12}" height="${parapetPx}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="1.8"/>
      ${Array.from({ length: merlonCount }, (_, i) => {
        const mx = topBand.x + i * merlonStep + 6;
        return `<polygon points="${mx},${roofParapetY} ${mx + 9},${roofParapetY - 12} ${mx + 18},${roofParapetY}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="1.3"/>`;
      }).join('')}
    `;

    if (!m.isCommercial) {
      const wallH = Math.round(2.0 * pxPerMeterV);
      elevationMarkup += `
        <rect x="${plotLeft}" y="${groundY - wallH}" width="${Math.max(48, bLeft - plotLeft + 28)}" height="${wallH}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="1.8"/>
        <rect x="${bRight - 28}" y="${groundY - wallH}" width="${Math.max(48, plotRight - bRight + 28)}" height="${wallH}" fill="${pPrimary}" stroke="${pSecondary}" stroke-width="1.8"/>
      `;
    }
  }

  // Right-side CAD Floor-by-Floor & Total Height Dimension Chains (non-overlapping & inside viewBox)
  const dimLineX = plotRight + 24;
  const totalDimX = Math.min(1120, plotRight + 210);
  let rightDimsMarkup = `
    <g font-family="Cairo, Arial, sans-serif" font-size="11" font-weight="700">
      <line x1="${bRight + 6}" y1="${groundY}" x2="${totalDimX + 8}" y2="${groundY}" stroke="#475569" stroke-dasharray="4 3"/>
      <text x="${dimLineX}" y="${groundY + 14}" text-anchor="middle" fill="#94A3B8" font-size="10">+0.00م</text>
  `;

  let lastRightLabelY = groundY + 10;
  floorBands.forEach((fb) => {
    let labelY = (fb.yBottom + fb.yTop) / 2;
    if (lastRightLabelY - labelY < 18) {
      labelY = lastRightLabelY - 18;
    }
    lastRightLabelY = labelY;
    const shortLbl = fb.label.length > 22 ? `${fb.label.slice(0, 20)}..` : fb.label;

    rightDimsMarkup += `
      <line x1="${fb.x + fb.w + 6}" y1="${fb.yTop}" x2="${dimLineX + 10}" y2="${fb.yTop}" stroke="#475569" stroke-dasharray="4 3"/>
      <line x1="${dimLineX}" y1="${fb.yBottom}" x2="${dimLineX}" y2="${fb.yTop}" stroke="#38BDF8" stroke-width="1.4"/>
      <line x1="${dimLineX - 4}" y1="${fb.yBottom}" x2="${dimLineX + 4}" y2="${fb.yBottom}" stroke="#38BDF8" stroke-width="1.4"/>
      <line x1="${dimLineX - 4}" y1="${fb.yTop}" x2="${dimLineX + 4}" y2="${fb.yTop}" stroke="#38BDF8" stroke-width="1.4"/>
      <text x="${dimLineX + 8}" y="${labelY + 4}" text-anchor="start" fill="#E0F2FE" font-size="10">${fb.heightM.toFixed(1)}م · ${escapeXml(shortLbl)}</text>
    `;
  });

  // Total Building Height Dimension Line (groundY -> roofParapetY)
  const totalMidY = (groundY + roofParapetY) / 2;
  rightDimsMarkup += `
      <line x1="${topBand.x + topBand.w + 6}" y1="${roofParapetY}" x2="${totalDimX + 8}" y2="${roofParapetY}" stroke="#F59E0B" stroke-dasharray="4 3"/>
      <line x1="${totalDimX}" y1="${groundY}" x2="${totalDimX}" y2="${roofParapetY}" stroke="#F59E0B" stroke-width="1.8"/>
      <line x1="${totalDimX - 5}" y1="${groundY}" x2="${totalDimX + 5}" y2="${groundY}" stroke="#F59E0B" stroke-width="1.8"/>
      <line x1="${totalDimX - 5}" y1="${roofParapetY}" x2="${totalDimX + 5}" y2="${roofParapetY}" stroke="#F59E0B" stroke-width="1.8"/>
      <rect x="${totalDimX + 10}" y="${totalMidY - 14}" width="114" height="28" rx="5" fill="#0A0F1C" stroke="#F59E0B" stroke-width="1"/>
      <text x="${totalDimX + 67}" y="${totalMidY + 4}" text-anchor="middle" fill="#FBBF24" font-size="11">الارتفاع: ${m.totalHeightM}م</text>
    </g>
  `;

  // Bottom Horizontal Dimension Lines: Building Width & Full Plot Frontage Width
  const bDimY = groundY + 34;
  const fDimY = groundY + 70;
  const bottomDimsMarkup = `
    <g font-family="Cairo, Arial, sans-serif" font-size="11.5" font-weight="700">
      <line x1="${bLeft}" y1="${groundY + 4}" x2="${bLeft}" y2="${bDimY + 6}" stroke="#38BDF8" stroke-dasharray="3 2"/>
      <line x1="${bRight}" y1="${groundY + 4}" x2="${bRight}" y2="${bDimY + 6}" stroke="#38BDF8" stroke-dasharray="3 2"/>
      <line x1="${bLeft}" y1="${bDimY}" x2="${bRight}" y2="${bDimY}" stroke="#38BDF8" stroke-width="1.5"/>
      <rect x="${centerX - 98}" y="${bDimY - 11}" width="196" height="22" rx="4" fill="#0A0F1C"/>
      <text x="${centerX}" y="${bDimY + 4}" text-anchor="middle" fill="#7DD3FC">عرض المبنى الصافي: ${m.buildingWidthM} م</text>

      <line x1="${plotLeft}" y1="${groundY + 4}" x2="${plotLeft}" y2="${fDimY + 6}" stroke="#F59E0B" stroke-dasharray="3 2"/>
      <line x1="${plotRight}" y1="${groundY + 4}" x2="${plotRight}" y2="${fDimY + 6}" stroke="#F59E0B" stroke-dasharray="3 2"/>
      <line x1="${plotLeft}" y1="${fDimY}" x2="${plotRight}" y2="${fDimY}" stroke="#F59E0B" stroke-width="1.8"/>
      <rect x="${centerX - 155}" y="${fDimY - 11}" width="310" height="22" rx="4" fill="#0A0F1C" stroke="#334155"/>
      <text x="${centerX}" y="${fDimY + 4}" text-anchor="middle" fill="#FBBF24">عرض الواجهة على الشارع: ${m.frontageM} م · شارع ${m.streetWidthM} م</text>
    </g>
  `;

  const skyTop = styleId === 'modern_luxury' ? '#0B172A' : styleId === 'neoclassic_luxury' ? '#14243E' : '#1E1A2B';
  const skyMid = styleId === 'modern_luxury' ? '#1E3A5F' : styleId === 'neoclassic_luxury' ? '#2B466B' : '#4A342D';
  const skyBot = styleId === 'modern_luxury' ? '#395E82' : styleId === 'neoclassic_luxury' ? '#6F89AA' : '#A66D42';

  const locMeta = [city, neighborhood].filter(Boolean).join(' - ');
  const metaSummary = [m.activityLabel, locMeta, `${m.floors.length} مستويات`].filter(Boolean).join(' · ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" direction="rtl">
  <defs>
    <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${skyTop}"/>
      <stop offset="60%" stop-color="${skyMid}"/>
      <stop offset="100%" stop-color="${skyBot}"/>
    </linearGradient>
    <linearGradient id="glassGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${pGlass}" stop-opacity="0.92"/>
      <stop offset="50%" stop-color="#0F172A" stop-opacity="0.82"/>
      <stop offset="100%" stop-color="#38BDF8" stop-opacity="0.45"/>
    </linearGradient>
    <linearGradient id="groundGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="#080C17"/>
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="2.5" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <rect width="${width}" height="${height}" fill="url(#skyGrad)"/>
  <circle cx="115" cy="95" r="46" fill="#FDE68A" opacity="0.14"/>
  <circle cx="115" cy="95" r="20" fill="#FEF3C7" opacity="0.26"/>

  <g stroke="#FFFFFF" stroke-opacity="0.045" stroke-width="1">
    ${Array.from({ length: 16 }, (_, i) => `<line x1="${i * 80}" y1="0" x2="${i * 80}" y2="${groundY}"/>`).join('')}
    ${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="${i * 80}" x2="${width}" y2="${i * 80}"/>`).join('')}
  </g>

  ${drawPalm(Math.max(48, plotLeft - 38), groundY, 0.92)}
  ${drawPalm(Math.min(plotRight + 8, bRight + 32), groundY, 0.82)}

  ${elevationMarkup}

  <rect x="0" y="${groundY}" width="${width}" height="${height - groundY}" fill="url(#groundGrad)"/>
  <line x1="0" y1="${groundY}" x2="${width}" y2="${groundY}" stroke="#64748B" stroke-width="2"/>
  <rect x="${plotLeft}" y="${groundY + 2}" width="${plotSpanPx}" height="10" fill="#334155"/>

  ${rightDimsMarkup}
  ${bottomDimsMarkup}

  <rect x="22" y="16" width="560" height="60" rx="10" fill="#0A0F1C" fill-opacity="0.88" stroke="#334155" stroke-width="1"/>
  <text x="562" y="40" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="15" font-weight="800" fill="#F8FAFC">${escapeXml(styleTitleAr)}</text>
  <text x="562" y="62" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="11" font-weight="600" fill="#FBBF24">${escapeXml(metaSummary)}</text>
</svg>`;
}

/**
 * Generates an SVG Data URL directly for a given facade style & license data.
 */
export function getFacadeElevationDataUrl(options: FacadeElevationOptions): string {
  return svgToDataUrl(generateArchitecturalElevationSVG(options));
}

/**
 * Renders any image URL (dynamic SVG data URL or PNG data URL) onto a 1920x1080 canvas
 * and triggers a safe .png download via a DOM-attached anchor.
 */
export async function downloadFacadeAsPNG(imageUrl: string, filename: string): Promise<void> {
  if (imageUrl.startsWith('data:image/png')) {
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  return new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1920, img.naturalWidth || 1920);
        canvas.height = Math.max(1080, img.naturalHeight || 1080);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#0A0F1C';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to export PNG blob'));
              return;
            }
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
            resolve();
          },
          'image/png',
          1.0
        );
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('تعذر تحميل صورة الواجهة لتحويلها إلى PNG'));
    img.src = imageUrl;
  });
}
