import { FacadeStyleType } from '../types';
import { svgToDataUrl } from '../utils/facadeElevationSvg';

function esc(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export interface PerspectiveOptions {
  styleId: FacadeStyleType;
  floorsCount: number;
  frontageM: number;
  depthM: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  glassHex: string;
  titleArabic: string;
}

/**
 * Generates an approximate 3D isometric/axonometric massing perspective SVG
 * customized to the selected plan's floor count, dimensions, and facade agent palette.
 */
export function buildFacade3DPerspectiveDataUrl(opts: PerspectiveOptions): string {
  const primary = opts.primaryHex || '#E5DDD0';
  const primarySide = shadeHex(primary, 0.78);
  const primaryTop = shadeHex(primary, 1.08);
  const secondary = opts.secondaryHex || '#27303F';
  const accent = opts.accentHex || '#B67B46';
  const glass = opts.glassHex || '#334155';
  const hasFirst = opts.floorsCount >= 2;
  const hasRoof = opts.floorsCount >= 3;

  const isModern = opts.styleId === 'modern_luxury';
  const isSalman = opts.styleId === 'saudi_heritage_luxury';
  const isNeo = opts.styleId === 'neoclassic_luxury';

  // Helper to build an isometric box around front-center origin
  const isoBox = (
    cx: number,
    cy: number,
    w: number,
    d: number,
    h: number,
    frontFill: string,
    sideFill: string,
    topFill: string,
    stroke = '#0F172A'
  ) => {
    const dx = w * 0.86;
    const dy = w * 0.42;
    const sx = d * 0.86;
    const sy = d * 0.42;

    const p0x = cx, p0y = cy; // bottom front corner
    const p1x = cx - dx, p1y = cy - dy; // bottom left
    const p2x = cx + sx, p2y = cy - sy; // bottom right
    const p3x = p1x + sx, p3y = p1y - sy; // bottom back

    const frontFace = `${p0x},${p0y} ${p1x},${p1y} ${p1x},${p1y - h} ${p0x},${p0y - h}`;
    const sideFace = `${p0x},${p0y} ${p2x},${p2y} ${p2x},${p2y - h} ${p0x},${p0y - h}`;
    const topFace = `${p0x},${p0y - h} ${p1x},${p1y - h} ${p3x},${p3y - h} ${p2x},${p2y - h}`;

    return `
      <polygon points="${frontFace}" fill="${frontFill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
      <polygon points="${sideFace}" fill="${sideFill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
      <polygon points="${topFace}" fill="${topFill}" stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"/>
    `;
  };

  // Architectural window strips on front/side faces
  const frontGlass = (cx: number, cy: number, xStart: number, xEnd: number, yBot: number, yTop: number) => {
    const p0x = cx - xStart * 0.86, p0y = cy - xStart * 0.42 - yBot;
    const p1x = cx - xEnd * 0.86, p1y = cy - xEnd * 0.42 - yBot;
    const p2x = p1x, p2y = p1y - (yTop - yBot);
    const p3x = p0x, p3y = p0y - (yTop - yBot);
    return `<polygon points="${p0x},${p0y} ${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}" fill="${glass}" stroke="${isNeo ? '#F8FAFC' : secondary}" stroke-width="${isNeo ? '3' : '1.8'}" opacity="0.92"/>`;
  };

  const sideGlass = (cx: number, cy: number, yStart: number, yEnd: number, zBot: number, zTop: number) => {
    const p0x = cx + yStart * 0.86, p0y = cy - yStart * 0.42 - zBot;
    const p1x = cx + yEnd * 0.86, p1y = cy - yEnd * 0.42 - zBot;
    const p2x = p1x, p2y = p1y - (zTop - zBot);
    const p3x = p0x, p3y = p0y - (zTop - zBot);
    return `<polygon points="${p0x},${p0y} ${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}" fill="${shadeHex(glass, 0.82)}" stroke="${isNeo ? '#F8FAFC' : secondary}" stroke-width="${isNeo ? '2.5' : '1.6'}" opacity="0.9"/>`;
  };

  const cx = 370;
  const baseY = 390;

  let styleDetails = '';
  if (isModern) {
    styleDetails = `
      <!-- Cantilevered timber soffit & LED glow -->
      ${hasFirst ? `<line x1="${cx}" y1="${baseY - 78}" x2="${cx - 178 * 0.86}" y2="${baseY - 78 - 178 * 0.42}" stroke="#FDE68A" stroke-width="3.5" opacity="0.85"/>` : ''}
      <!-- Vertical dark louvers -->
      <line x1="${cx - 28}" y1="${baseY - 12}" x2="${cx - 28}" y2="${baseY - 76}" stroke="${accent}" stroke-width="3"/>
      <line x1="${cx - 38}" y1="${baseY - 17}" x2="${cx - 38}" y2="${baseY - 81}" stroke="${accent}" stroke-width="3"/>
      <line x1="${cx - 48}" y1="${baseY - 22}" x2="${cx - 48}" y2="${baseY - 86}" stroke="${accent}" stroke-width="3"/>
    `;
  } else if (isSalman) {
    styleDetails = `
      <!-- Salmani triangular merlons / crenellations & mashrabiya screen -->
      <polygon points="${cx - 18},${baseY - 166} ${cx - 30},${baseY - 180} ${cx - 42},${baseY - 166}" fill="${primary}"/>
      <polygon points="${cx - 52},${baseY - 183} ${cx - 64},${baseY - 197} ${cx - 76},${baseY - 183}" fill="${primary}"/>
      <polygon points="${cx - 86},${baseY - 200} ${cx - 98},${baseY - 214} ${cx - 110},${baseY - 200}" fill="${primary}"/>
      <!-- Warm wooden mashrabiya lattice over side window -->
      ${hasFirst ? `
        <line x1="${cx + 35}" y1="${baseY - 110}" x2="${cx + 35}" y2="${baseY - 155}" stroke="${accent}" stroke-width="2.5"/>
        <line x1="${cx + 48}" y1="${baseY - 116}" x2="${cx + 48}" y2="${baseY - 161}" stroke="${accent}" stroke-width="2.5"/>
        <line x1="${cx + 61}" y1="${baseY - 122}" x2="${cx + 61}" y2="${baseY - 167}" stroke="${accent}" stroke-width="2.5"/>
      ` : ''}
    `;
  } else {
    // Neo-Classic columns & cornice bands
    styleDetails = `
      <!-- Cornice & columns -->
      <line x1="${cx}" y1="${baseY - 78}" x2="${cx - 172 * 0.86}" y2="${baseY - 78 - 172 * 0.42}" stroke="${secondary}" stroke-width="5"/>
      ${hasFirst ? `<line x1="${cx}" y1="${baseY - 156}" x2="${cx - 172 * 0.86}" y2="${baseY - 156 - 172 * 0.42}" stroke="${secondary}" stroke-width="5"/>` : ''}
      <line x1="${cx - 24}" y1="${baseY - 10}" x2="${cx - 24}" y2="${baseY - 78}" stroke="#FAF6EE" stroke-width="7"/>
      <line x1="${cx - 56}" y1="${baseY - 26}" x2="${cx - 56}" y2="${baseY - 94}" stroke="#FAF6EE" stroke-width="7"/>
      <line x1="${cx - 96}" y1="${baseY - 46}" x2="${cx - 96}" y2="${baseY - 114}" stroke="#FAF6EE" stroke-width="7"/>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 740 460" width="740" height="460" direction="rtl">
  <defs>
    <linearGradient id="bgSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0B132B"/>
      <stop offset="55%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="groundGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#111827"/>
      <stop offset="100%" stop-color="#1F2937"/>
    </linearGradient>
  </defs>

  <rect width="740" height="460" fill="url(#bgSky)"/>

  <!-- Ground Isometric Platform (Site Boundary) -->
  <polygon points="${cx},${baseY + 42} ${cx - 280},${baseY - 92} ${cx},${baseY - 226} ${cx + 280},${baseY - 92}" fill="url(#groundGrad)" stroke="#475569" stroke-width="1.5" stroke-dasharray="6,4"/>
  <!-- Soft architectural shadow -->
  <polygon points="${cx + 15},${baseY + 6} ${cx + 195},${baseY - 82} ${cx + 170},${baseY - 125} ${cx - 10},${baseY - 35}" fill="#020617" opacity="0.42"/>

  <!-- Ground Floor Mass -->
  ${isoBox(cx, baseY, 170, 145, 78, primary, primarySide, primaryTop)}
  ${frontGlass(cx, baseY, 72, 148, 12, 60)}
  ${sideGlass(cx, baseY, 24, 72, 12, 58)}
  ${sideGlass(cx, baseY, 88, 128, 12, 58)}
  <!-- Entrance canopy -->
  ${isoBox(cx - 24, baseY - 10, 44, 18, 8, secondary, shadeHex(secondary, 0.8), accent)}

  <!-- First Floor Mass -->
  ${hasFirst ? `
    ${isoBox(isModern ? cx - 6 : cx, baseY - 78, isModern ? 182 : 170, 145, 78, isModern ? shadeHex(primary, 0.96) : primary, primarySide, primaryTop)}
    ${frontGlass(isModern ? cx - 6 : cx, baseY - 78, 22, 118, 18, 62)}
    ${sideGlass(isModern ? cx - 6 : cx, baseY - 78, 28, 118, 18, 62)}
    <!-- Accent cladding panel -->
    <polygon points="${cx - 130 * 0.86},${baseY - 78 - 130 * 0.42} ${cx - 165 * 0.86},${baseY - 78 - 165 * 0.42} ${cx - 165 * 0.86},${baseY - 156 - 165 * 0.42} ${cx - 130 * 0.86},${baseY - 156 - 130 * 0.42}" fill="${accent}" opacity="0.9"/>
  ` : ''}

  <!-- Roof Annex Mass (<=50%) -->
  ${hasRoof ? `
    ${isoBox(cx + 10, baseY - 156, 108, 92, 56, secondary, shadeHex(secondary, 0.76), shadeHex(primary, 0.92))}
    ${frontGlass(cx + 10, baseY - 156, 20, 82, 10, 44)}
    <!-- Roof parapet light -->
    <line x1="${cx + 10}" y1="${baseY - 210}" x2="${cx + 10 - 108 * 0.86}" y2="${baseY - 210 - 108 * 0.42}" stroke="${accent}" stroke-width="2.5"/>
  ` : ''}

  ${styleDetails}

  <!-- Minimal stylized palms -->
  <circle cx="${cx - 210}" cy="${baseY - 30}" r="18" fill="#065F46" opacity="0.9"/>
  <circle cx="${cx - 222}" cy="${baseY - 40}" r="12" fill="#059669" opacity="0.85"/>
  <line x1="${cx - 210}" y1="${baseY - 30}" x2="${cx - 210}" y2="${baseY + 2}" stroke="#78350F" stroke-width="4"/>

  <circle cx="${cx + 215}" cy="${baseY - 58}" r="16" fill="#065F46" opacity="0.9"/>
  <line x1="${cx + 215}" y1="${baseY - 58}" x2="${cx + 215}" y2="${baseY - 28}" stroke="#78350F" stroke-width="4"/>

  <!-- Overlay Title Badge & Conceptual Disclaimer -->
  <rect x="20" y="18" width="265" height="58" rx="10" fill="#020617" fill-opacity="0.78" stroke="#334155" stroke-width="1"/>
  <text x="270" y="42" text-anchor="end" fill="#F59E0B" font-family="Cairo, sans-serif" font-size="14" font-weight="800">منظور ثلاثي الأبعاد تقريبي (3D)</text>
  <text x="270" y="62" text-anchor="end" fill="#E2E8F0" font-family="Cairo, sans-serif" font-size="11">${esc(opts.titleArabic)} · واجهة ${opts.frontageM}م × عمق ${opts.depthM}م</text>

  <rect x="440" y="416" width="280" height="28" rx="6" fill="#020617" fill-opacity="0.82" stroke="#F59E0B" stroke-opacity="0.5"/>
  <text x="580" y="434" text-anchor="middle" fill="#FCD34D" font-family="Cairo, sans-serif" font-size="10.5" font-weight="700">مسودة مفاهيم أولية — منظور كتل تقريبي</text>
</svg>`;

  return svgToDataUrl(svg);
}
