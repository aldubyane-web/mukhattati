import { BlueprintOption, FacadeOption, FacadeStyleType, LandDocumentData } from '../types';
import { getFacadeElevationDataUrl, svgToDataUrl } from './facadeElevationSvg';

export interface FacadeCalloutPoint {
  id: string;
  title: string;
  roomRef: string;
  description: string;
  xPercent: number;
  yPercent: number;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildNightElevationDataUrl(
  styleId: FacadeStyleType,
  landData: LandDocumentData,
  optionId: 'optimal' | 'economical' | 'premium',
  palette?: FacadeOption['colorPalette']
): string {
  const isCommercial =
    landData.zoning === 'commercial' ||
    landData.zoning === 'markets_centers' ||
    landData.zoning === 'malls_public' ||
    Boolean(landData.commercialShopsConfig?.enabled);

  const city = (landData.city || 'الرياض').trim();
  const frontageM = Math.max(12, Math.round(landData.boundaries?.north?.length || 20));
  const accent = palette?.accentHex || '#F59E0B';
  const primary = palette?.primaryHex || '#1E293B';
  const secondary = palette?.secondaryHex || '#0F172A';
  const glassGlow = '#FDE68A';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" direction="rtl">
  <defs>
    <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#020617"/>
      <stop offset="65%" stop-color="#0B132B"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <linearGradient id="warmInterior" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FDE68A" stop-opacity="0.92"/>
      <stop offset="60%" stop-color="#F59E0B" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#78350F" stop-opacity="0.65"/>
    </linearGradient>
    <filter id="nightGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="5" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="1200" height="675" fill="url(#nightSky)"/>
  <!-- Stars / Crescent Moon -->
  <circle cx="150" cy="95" r="24" fill="#FEF3C7" opacity="0.85"/>
  <circle cx="160" cy="89" r="21" fill="#04091D"/>
  <circle cx="310" cy="65" r="1.5" fill="#E2E8F0" opacity="0.6"/>
  <circle cx="520" cy="48" r="1.8" fill="#E2E8F0" opacity="0.5"/>
  <circle cx="880" cy="72" r="1.6" fill="#E2E8F0" opacity="0.6"/>
  <circle cx="1040" cy="54" r="1.5" fill="#E2E8F0" opacity="0.5"/>

  <!-- Roof Annex -->
  <rect x="340" y="168" width="480" height="92" fill="${secondary}" stroke="#334155" stroke-width="2"/>
  <rect x="370" y="190" width="420" height="58" fill="url(#warmInterior)" stroke="#0F172A" stroke-width="3"/>
  <line x1="322" y1="176" x2="838" y2="176" stroke="${accent}" stroke-width="3.5" filter="url(#nightGlow)"/>

  <!-- First Floor -->
  <rect x="175" y="260" width="810" height="145" fill="${secondary}" stroke="#1E293B" stroke-width="2"/>
  <rect x="148" y="255" width="350" height="155" fill="${primary}" opacity="0.22" stroke="#475569" stroke-width="1.5"/>
  <rect x="180" y="286" width="285" height="84" fill="url(#warmInterior)" stroke="#0F172A" stroke-width="3"/>
  <rect x="735" y="278" width="225" height="110" fill="url(#warmInterior)" stroke="#0F172A" stroke-width="3"/>
  <!-- Linear Architectural LED Strips -->
  <line x1="152" y1="412" x2="495" y2="412" stroke="${glassGlow}" stroke-width="4" filter="url(#nightGlow)"/>
  <line x1="720" y1="410" x2="985" y2="410" stroke="${glassGlow}" stroke-width="4" filter="url(#nightGlow)"/>

  <!-- Ground Floor -->
  <rect x="185" y="405" width="790" height="155" fill="#0F172A" stroke="#334155" stroke-width="2"/>
  ${
    isCommercial
      ? `<rect x="210" y="432" width="220" height="128" fill="url(#warmInterior)" stroke="#1E293B" stroke-width="3"/>
         <rect x="460" y="432" width="220" height="128" fill="url(#warmInterior)" stroke="#1E293B" stroke-width="3"/>
         <rect x="710" y="432" width="240" height="128" fill="url(#warmInterior)" stroke="#1E293B" stroke-width="3"/>`
      : `<rect x="215" y="430" width="310" height="130" fill="url(#warmInterior)" stroke="#0F172A" stroke-width="4"/>
         <rect x="570" y="418" width="130" height="142" fill="#1E293B" stroke="${accent}" stroke-width="2"/>
         <rect x="600" y="432" width="70" height="128" fill="#7C4A26" stroke="${accent}" stroke-width="2"/>
         <circle cx="585" cy="465" r="7" fill="${glassGlow}" filter="url(#nightGlow)"/>
         <circle cx="685" cy="465" r="7" fill="${glassGlow}" filter="url(#nightGlow)"/>`
  }

  <!-- Ground & Landscape Uplights -->
  <rect x="0" y="560" width="1200" height="115" fill="#060A14"/>
  <line x1="0" y1="560" x2="1200" y2="560" stroke="#334155" stroke-width="2"/>
  <ellipse cx="360" cy="562" rx="95" ry="7" fill="#F59E0B" opacity="0.25"/>
  <ellipse cx="635" cy="562" rx="75" ry="7" fill="#F59E0B" opacity="0.35"/>
  <ellipse cx="840" cy="562" rx="95" ry="7" fill="#F59E0B" opacity="0.25"/>

  <rect x="24" y="20" width="430" height="56" rx="10" fill="#020617" fill-opacity="0.88" stroke="#334155"/>
  <text x="434" y="44" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="15.5" font-weight="800" fill="#F8FAFC">الإضاءة المعمارية الليلية (2700K LED)</text>
  <text x="434" y="64" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="11.5" font-weight="600" fill="#FBBF24">${escapeXml(city)} · عرض ${frontageM} م · طراز ${escapeXml(styleId === 'modern_luxury' ? 'مودرن' : styleId === 'neoclassic_luxury' ? 'نيو كلاسيك' : 'تراثي سعودي')} (${escapeXml(optionId)})</text>
</svg>`;
  return svgToDataUrl(svg);
}

function buildInteriorSceneDataUrl(landData: LandDocumentData, optionId: 'optimal' | 'economical' | 'premium'): string {
  const isCommercial =
    landData.zoning === 'commercial' ||
    landData.zoning === 'markets_centers' ||
    landData.zoning === 'malls_public' ||
    Boolean(landData.commercialShopsConfig?.enabled);

  const city = (landData.city || 'الرياض').trim();
  const title = isCommercial ? 'المنظور الداخلي للمعارض والمسارات التجارية' : 'المنظور الداخلي لصالة المعيشة البانورامية';
  const sub = isCommercial
    ? `تشطيبات تجارية مقاومة للاحتكاك · ارتفاع صافي 5.5 م · ${city}`
    : `رخام وبورسلان 120×60 سم · إنارة ليد مخفية · إطلالة على الفناء الارتدادي · ${city}`;

  const accent = optionId === 'premium' ? '#F59E0B' : optionId === 'economical' ? '#38BDF8' : '#10B981';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" direction="rtl">
  <defs>
    <linearGradient id="wallGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="floorGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <linearGradient id="skyView" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#0EA5E9" stop-opacity="0.18"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="#0B1120"/>
  <!-- Perspective Ceiling & Walls -->
  <polygon points="0,0 1200,0 960,130 240,130" fill="#172033" stroke="#334155" stroke-width="1.5"/>
  <polygon points="0,675 1200,675 960,490 240,490" fill="url(#floorGrad)" stroke="#475569" stroke-width="1.5"/>
  <rect x="240" y="130" width="720" height="360" fill="url(#wallGrad)" stroke="#334155" stroke-width="2"/>
  <polygon points="0,0 240,130 240,490 0,675" fill="#131C2E" stroke="#334155" stroke-width="1.5"/>
  <polygon points="1200,0 960,130 960,490 1200,675" fill="#131C2E" stroke="#334155" stroke-width="1.5"/>

  <!-- Cove LED Ceiling Strip -->
  <rect x="280" y="142" width="640" height="8" rx="4" fill="#FDE68A" opacity="0.8"/>

  <!-- Panoramic Window / Retail Storefront -->
  <rect x="290" y="168" width="620" height="292" fill="url(#skyView)" stroke="#0F172A" stroke-width="6"/>
  <line x1="496" y1="168" x2="496" y2="460" stroke="#0F172A" stroke-width="5"/>
  <line x1="704" y1="168" x2="704" y2="460" stroke="#0F172A" stroke-width="5"/>

  ${
    isCommercial
      ? `<!-- Retail Display Counters & Lighting -->
         <rect x="330" y="395" width="210" height="75" rx="6" fill="#0F172A" stroke="${accent}" stroke-width="2"/>
         <rect x="650" y="395" width="220" height="75" rx="6" fill="#0F172A" stroke="${accent}" stroke-width="2"/>
         <rect x="520" y="510" width="160" height="45" rx="6" fill="#1E293B" stroke="${accent}" stroke-width="2"/>`
      : `<!-- Modern L-Sofa & Coffee Table -->
         <rect x="360" y="425" width="440" height="58" rx="10" fill="#475569" stroke="#64748B" stroke-width="2"/>
         <rect x="360" y="455" width="110" height="90" rx="10" fill="#475569" stroke="#64748B" stroke-width="2"/>
         <rect x="515" y="515" width="180" height="44" rx="8" fill="#1E293B" stroke="${accent}" stroke-width="2"/>`
  }

  <!-- Porcelain Tile Perspective Grid -->
  <g stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="1">
    <line x1="240" y1="490" x2="0" y2="675"/>
    <line x1="420" y1="490" x2="270" y2="675"/>
    <line x1="600" y1="490" x2="600" y2="675"/>
    <line x1="780" y1="490" x2="930" y2="675"/>
    <line x1="960" y1="490" x2="1200" y2="675"/>
    <line x1="145" y1="560" x2="1055" y2="560"/>
    <line x1="65" y1="620" x2="1135" y2="620"/>
  </g>

  <rect x="24" y="20" width="520" height="56" rx="10" fill="#0A0F1C" fill-opacity="0.88" stroke="#334155"/>
  <text x="524" y="44" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="15.5" font-weight="800" fill="#F8FAFC">${escapeXml(title)}</text>
  <text x="524" y="64" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="11" font-weight="600" fill="#FBBF24">${escapeXml(sub)}</text>
</svg>`;
  return svgToDataUrl(svg);
}

function buildAerialSiteDataUrl(landData: LandDocumentData, optionId: 'optimal' | 'economical' | 'premium'): string {
  const nLen = Math.round(landData.boundaries?.north?.length || 20);
  const eLen = Math.round(landData.boundaries?.east?.length || 30);
  const sbN = landData.boundaries?.north?.actualSetback || 3;
  const sbS = landData.boundaries?.south?.actualSetback || 2;
  const sbE = landData.boundaries?.east?.actualSetback || 2;
  const sbW = landData.boundaries?.west?.actualSetback || 2;
  const cov = landData.allowedCoveragePercentage || 60;

  const buildingFill = optionId === 'premium' ? '#334155' : optionId === 'economical' ? '#1E293B' : '#263449';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" direction="rtl">
  <rect width="1200" height="675" fill="#080D1A"/>
  <g stroke="#1E293B" stroke-width="1">
    ${Array.from({ length: 24 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="675"/>`).join('')}
    ${Array.from({ length: 14 }, (_, i) => `<line x1="0" y1="${i * 50}" x2="1200" y2="${i * 50}"/>`).join('')}
  </g>

  <!-- Adjacent Street -->
  <rect x="200" y="535" width="800" height="105" rx="6" fill="#1E293B" stroke="#334155"/>
  <line x1="220" y1="588" x2="980" y2="588" stroke="#F59E0B" stroke-width="3" stroke-dasharray="22 16"/>
  <text x="600" y="618" text-anchor="middle" font-family="Cairo, Arial, sans-serif" font-size="13" font-weight="700" fill="#CBD5E1">الشارع الرئيسي (عرض ${landData.boundaries?.north?.streetWidth || 15} م)</text>

  <!-- Outer Land Boundary -->
  <rect x="240" y="105" width="720" height="410" rx="6" fill="#0F172A" stroke="#EF4444" stroke-width="3"/>
  <!-- Setback Envelope (SBC Dashed) -->
  <rect x="300" y="155" width="600" height="295" rx="4" fill="#122138" stroke="#F59E0B" stroke-width="2" stroke-dasharray="8 6"/>
  <!-- Building Footprint & Roof Annex -->
  <rect x="325" y="175" width="550" height="255" rx="4" fill="${buildingFill}" stroke="#38BDF8" stroke-width="2.5"/>
  <!-- Skylight / Roof Annex 50% -->
  <rect x="415" y="210" width="370" height="145" rx="4" fill="#475569" stroke="#FBBF24" stroke-width="2"/>
  <rect x="470" y="235" width="130" height="90" rx="3" fill="#0EA5E9" fill-opacity="0.35" stroke="#7DD3FC" stroke-width="1.5"/>
  <!-- Landscaped Courtyard / Garden & Parking -->
  <rect x="255" y="458" width="210" height="46" rx="4" fill="#065F46" stroke="#10B981" stroke-width="1.5"/>
  <rect x="740" y="458" width="205" height="46" rx="4" fill="#1E293B" stroke="#64748B" stroke-width="1.5"/>

  <!-- Setback Callouts -->
  <g font-family="Cairo, Arial, sans-serif" font-size="12" font-weight="700" fill="#E2E8F0" text-anchor="middle">
    <text x="600" y="92" fill="#F87171">الحد الخلفي: ${nLen} م (ارتداد ${sbS} م)</text>
    <text x="600" y="492" fill="#34D399">الارتداد الأمامي: ${sbN} م</text>
    <text x="205" y="310" fill="#93C5FD" transform="rotate(-90 205 310)">الحد الغربي: ${eLen} م (ارتداد ${sbW} م)</text>
    <text x="995" y="310" fill="#93C5FD" transform="rotate(90 995 310)">الحد الشرقي: ${eLen} م (ارتداد ${sbE} م)</text>
    <text x="600" y="286" fill="#F8FAFC" font-size="14">الملحق العلوي (≤ 50%) · نسبة البناء ${cov}%</text>
  </g>

  <rect x="24" y="20" width="490" height="56" rx="10" fill="#0A0F1C" fill-opacity="0.9" stroke="#334155"/>
  <text x="494" y="44" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="15.5" font-weight="800" fill="#F8FAFC">الموقع العام وتوزيع الارتدادات النظامية (SBC 1101)</text>
  <text x="494" y="64" text-anchor="end" font-family="Cairo, Arial, sans-serif" font-size="11" font-weight="600" fill="#FBBF24">المساحة الإجمالية: ${Number(landData.totalArea || 600)} م² · الأبعاد: ${nLen}م × ${eLen}م</text>
</svg>`;
  return svgToDataUrl(svg);
}

export const ARCHITECTURAL_RENDERS = {
  residential: {
    optimal: {
      tag: 'فيلا سكنية مودرن معاصرة — الخيار الأمثل',
      styleDetails:
        'تصميم معاصر بتكسيات حجر الرياض الطبيعي (Riyadh Stone) مع زجاج Low-E دبل عازل، كتل متداخلة ذات بروزات معمارية (Cantilevers)، وسترة سطح مصمتة 1.8م متوافقة 100% مع SBC 1101.',
      descExterior:
        'واجهة فيلا سكنية حديثة بارتفاع دورين وملحق علوي (50%)، مدخل رئيسي لمجلس الرجال بباب خشب صلد معالج (D1)، واجهة زجاجية بانورامية لصالة المعيشة المطلة على الفناء الارتدادي (3.0م)، وكراج سيارات مظلل.',
      descInterior:
        'صالة معيشة بانورامية رحبة تفتح بالكامل على الحديقة الارتدادية، أرضيات بورسلان 120×60 سم، وإنارة ليد شريطية غير مباشرة.',
      descAerial:
        'منظور علوي يوضح استغلال 60% من مساحة الأرض، وتوزيع الارتدادات النظامية (من الشارع ومن المجاورين) والملحق العلوي والروف.',
      callouts: [
        { id: 'c1', title: 'مدخل مجلس الرجال الرئيسي (D1)', roomRef: 'opt_g1', description: 'مدخل مستقل مكسو بحجر الرياض مع باب خشب صلد معالج وإنارة مسارية.', xPercent: 28, yPercent: 68 },
        { id: 'c2', title: 'واجهة الصالة البانورامية (W1)', roomRef: 'opt_g3', description: 'زجاج دبل ثيرمال بريك ممتد يربط صالة المعيشة بحديقة الارتداد.', xPercent: 62, yPercent: 65 },
        { id: 'c3', title: 'شرفة جناح النوم الرئيسي (Master Suite)', roomRef: 'opt_f1', description: 'كتلة الدور الأول البارزة مع كواسر شمسية وألواح خشب بوليمر WPC.', xPercent: 35, yPercent: 38 },
        { id: 'c4', title: 'الملحق العلوي وسترة السطح (50%)', roomRef: 'opt_r1', description: 'ملحق ترفيهي مع جلسة روف خارجية وسترة خرسانية بارتفاع 1.8م وفق كود SBC.', xPercent: 50, yPercent: 18 },
      ],
    },
    economical: {
      tag: 'فيلا سكنية عملية — الخيار الاقتصادي',
      styleDetails:
        'مودرن عملي نظيف (Clean Minimalist) بكتل هندسية منتظمة، دهانات بروفايل عالية الجودة، ونوافذ قياسية موحدة تخفض تكاليف الإنشاء بنسبة 25%.',
      descExterior:
        'كتلة بنائية مدمجة بخطوط مستقيمة تقلل هدر الخرسانة والحديد، واجهة أمامية متوازنة بمدخل سيارة مظلل ومدخل مباشر لمجلس الضيوف.',
      descInterior:
        'فضاء معيشة مفتوح ذكي يدمج الصالة العائلية مع المطبخ وطاولة الطعام بكفاءة تامة تلغي الممرات الطويلة وتوفر إضاءة طبيعية وافرة.',
      descAerial:
        'منظور علوي يبرز الانتظام الإنشائي للكتلة والالتزام بارتدادات كود البناء SBC 1101 وتوفير مساحات فناء مريحة وسهلة الصيانة.',
      callouts: [
        { id: 'ec1', title: 'مدخل مجلس الضيوف والطعام', roomRef: 'eco_g1', description: 'مدخل أمامي مباشر وباب ألمنيوم معزول مع إنارة جدارية.', xPercent: 32, yPercent: 66 },
        { id: 'ec2', title: 'واجهة الصالة اليومية', roomRef: 'eco_g2', description: 'نافذة واسعة بنظام السحاب المزدوج للإضاءة والتهوية الطبيعية.', xPercent: 68, yPercent: 64 },
        { id: 'ec3', title: 'نوافذ غرف النوم بالدور الأول', roomRef: 'eco_f1', description: 'فتحات مدروسة ببحور إنشائية قياسية تخفض استهلاك الطاقة SBC 601.', xPercent: 48, yPercent: 36 },
      ],
    },
    premium: {
      tag: 'قصر فيلا أيقوني — الخيار المميز',
      styleDetails:
        'تصميم قصور مودرن سكنية بكتل حجرية عائمة وفناء وسطي زجاجي (Internal Atrium)، وتراسات علوية Sky Lounge مع مسطحات مائية ونباتية.',
      descExterior:
        'واجهة استثنائية بفخامة فندقية، بروزات معمارية جريئة (Cantilevers)، زجاج دبل عاكس كامل الارتفاع، وألواح تكسيات معدنية وحجرية فاخرة.',
      descInterior:
        'صالة استقبال ملكية بارتفاع مزدوج (Double Height)، تطل مباشرة على الفناء المائي الوسطي مع تشطيبات رخام وإضاءات ذكية متطورة.',
      descAerial:
        'منظور جوي شامل يبرز الفناء الوسطي المفتوح، وتوزيع الأجنحة الفندقية والروف العلوي مع الحدائق المعلقة ومواقف السيارات الفارهة.',
      callouts: [
        { id: 'pc1', title: 'بهو الاستقبال الملكي المزدوج', roomRef: 'prem_g1', description: 'ارتفاع دورين (Double Height) مع واجهة زجاجية كاملة.', xPercent: 30, yPercent: 62 },
        { id: 'pc2', title: 'صالة العائلة المطلة على الفناء المائي', roomRef: 'prem_g3', description: 'إطلالة زجاجية بانورامية على الحديقة الوسطية والمسبح الارتدادي.', xPercent: 65, yPercent: 62 },
        { id: 'pc3', title: 'جناح الماستر الرئاسي والتراس العائم', roomRef: 'prem_f1', description: 'بروز معماري ممتد 2.5م مع شرفة خاصة معلقة وتكسيات حجر طبيعي.', xPercent: 42, yPercent: 34 },
      ],
    },
  },
  commercialWithShops: {
    optimal: {
      tag: 'مبنى تجاري وسكني / معارض ومحلات',
      styleDetails:
        'معارض تجارية بواجهات زجاجية ممتدة (Curtain Wall) وميزانين تجاري مع إعلانات مضيئة موحدة ومسارات مشاة ومواقف أمامية وفق كود SBC 201.',
      descExterior:
        'واجهة تجارية أمامية راقية تضم محلات ومعارض تجارية واسعة بارتفاع 5.5م مع سدة ميزانين، ومدخل جانبي مستقل ومصاعد للمكاتب والشقق السكنية.',
      descInterior:
        'تصميم داخلي مفتوح للمحلات التجارية بأرضيات بورسلان عالي التحمل، تكييف مركزي وأنظمة إنذار وإطفاء حريق SBC 801 معتمدة.',
      descAerial:
        'منظور علوي يوضح ارتداد الواجهة التجارية الأمامي لتأمين مواقف السيارات ومسار المشاة، مع فصل حركة الخدمة الخلفية.',
      callouts: [
        { id: 'com1', title: 'المعارض والمحلات التجارية الأمامية', roomRef: 'opt_s1', description: 'واجهات زجاج سيكوريت 12 ملم بارتفاع 5.5م مع ميزانين.', xPercent: 40, yPercent: 68 },
        { id: 'com2', title: 'المدخل الجانبي المستقل للشقق السكنية', roomRef: 'opt_ent', description: 'فصل تام بين حركة المتسوقين وسكان الشقق السكنية العلوية.', xPercent: 82, yPercent: 70 },
      ],
    },
    economical: {
      tag: 'معارض ومحلات تجارية عملية',
      styleDetails: 'تصميم خطي منتظم يوفر أقصى واجهة عرض تجارية للمحلات مع تشطيبات متينة سهلة الصيانة وتكلفة إنشائية سريعة الاسترداد.',
      descExterior: 'محلات تجارية أمامية موحدة بارتفاع قياسي مع واجهات زجاج سيكوريت 12 ملم ومواقف طولية مريحة للمتسوقين.',
      descInterior: 'فراغات تجارية مرنة بدون أعمدة ساقطة وسطية لتسهيل توزيع الرفوف والمكاتب ومناطق العرض.',
      descAerial: 'منظور علوي لمبنى المعارض مع مواقف السيارات المباشرة وسهولة الدخول والخروج من الشارع التجاري الرئيسي.',
      callouts: [],
    },
    premium: {
      tag: 'مجمع تجاري ومقرات أيقونية',
      styleDetails: 'واجهات كيرتن وول زجاجية ذكية، بهو استقبال فندقي رخامي، معارض رئيسية وتراسات علوية بإطلالات مميزة.',
      descExterior: 'تصميم أيقوني متعدد الأدوار يبرز العلامات التجارية بمعارض مزدوجة الارتفاع وبلازا خارجية مضيئة.',
      descInterior: 'بهو فاخر ثلاثي الارتفاع بمصاعد بانورامية وممرات تسوق واسعة وتجهيزات كهروميكانيكية متكاملة.',
      descAerial: 'منظور علوي شامل يظهر البلازا التفاعلية ومواقف السيارات السطحية والقبو وتكامل المبنى مع المحيط التجاري.',
      callouts: [],
    },
  },
  marketsCenters: {
    optimal: {
      tag: 'ستريب مول وبلازا مفتوحة (Strip Mall)',
      styleDetails: 'مركز تجاري مفتوح بممرات مشاة مظللة، مسطحات نباتية، مسار طلبات سيارات وجلسات مطاعم خارجية راقية.',
      descExterior: 'مجمع تجاري عصري بتوزيع أفقي مريح وواجهات زجاجية واسعة للمتاجر والمقاهي وأسقف مظللة.',
      descInterior: 'مسارات تسوق داخلية وبلازا وسطية مفتوحة تربط المتاجر بسلاسة مع إضاءة معمارية متوازنة.',
      descAerial: 'منظور جوي للمركز التجاري يوضح حركة السير الدائرية ومواقف السيارات المحيطية.',
      callouts: [],
    },
    economical: {
      tag: 'سوق تجاري نمطي منظم',
      styleDetails: 'وحدات تجارية خطية مصفوفة بنظام موديولر اقتصادي يوفر مساحات تأجيرية قياسية سهلة الدمج.',
      descExterior: 'سوق تجاري عملي بأسقف خرسانية معزولة وواجهات ألمنيوم وزجاج مقاومة للعوامل الجوية مع مواقف أمامية متصلة.',
      descInterior: 'ممرات مشاة واسعة وسهلة التنقل للمتسوقين وعربات البضائع مع تهوية مركزية فعالة.',
      descAerial: 'منظور علوي للسوق التجاري يبرز الانتظام الإنشائي ومواقف السيارات المستقيمة.',
      callouts: [],
    },
    premium: {
      tag: 'بوليفارد تجاري وترفيهي فاخر',
      styleDetails: 'وجهة تسوق وترفيه متكاملة بتصميم بوليفارد عصري يضم نوافير مائية وتكسيات حجرية ومعدنية مستدامة.',
      descExterior: 'واجهات تجارية بإضاءات معمارية متزامنة وجلسات مرتفعة مطلة على البلازا الرئيسية.',
      descInterior: 'ردهات استقبال وتوزيع فاخرة بمواد صديقة للبيئة ومساحات واسعة للفعاليات والمتاجر الكبرى.',
      descAerial: 'منظور علوي للبوليفارد يوضح ترابط الكتل المعمارية والمناطق الخضراء وشبكة المواقف.',
      callouts: [],
    },
  },
  mallsPublic: {
    optimal: {
      tag: 'مول تجاري إقليمي ومجمع ترفيهي',
      styleDetails: 'مجمع تجاري مغلق بتصميم سكاي لايت (Skylight)، ممرات تسوق متعددة الطوابق ومصاعد وسلالم متحركة فسيحة.',
      descExterior: 'صرح معماري تجاري بواجهات زجاجية ومعدنية حديثة تعكس روح العمارة السعودية المعاصرة.',
      descInterior: 'بهو رئيسي مضاء طبيعياً بضوء الشمس وأروقة تسوق فسيحة ومناطق مطاعم وترفيه.',
      descAerial: 'منظور علوي شامل للمول يوضح القبة الزجاجية ومهابط الخدمات ومواقف السيارات.',
      callouts: [],
    },
    economical: {
      tag: 'مركز تجاري وخدمي متعدد الأغراض',
      styleDetails: 'تصميم تجاري مدمج عالي الكفاءة في الحركة وتوزيع الخدمات وتكاليف الطاقة التشغيلية المنخفضة.',
      descExterior: 'واجهات تجارية نظيفة بخطوط معمارية معاصرة ومداخل متعددة تسهل وصول المشاة.',
      descInterior: 'فضاءات تجارية مفتوحة ومرنة تدعم أنشطة التجزئة والخدمات.',
      descAerial: 'منظور علوي يوضح سلاسة الربط المروري مع المحاور والشوارع وتوزيع المواقف.',
      callouts: [],
    },
    premium: {
      tag: 'مجمع ميجا مول وأبراج متعددة الاستخدام',
      styleDetails: 'تصميم يدمج المول التجاري الفاخر مع أبراج فندقية ومكتبية وسكنية بمواصفات الاستدامة الخضراء.',
      descExterior: 'مجمع تجاري أيقوني بهياكل زجاجية وحجرية متطورة وساحات بلازا خارجية.',
      descInterior: 'أفنية داخلية بارتفاعات شاهقة وحدائق معلقة ومساحات عرض فاخرة.',
      descAerial: 'منظور علوي للمشروع المتكامل يوضح التناغم بين الكتل والمواقف التحتية والسطحية.',
      callouts: [],
    },
  },
};

/**
 * Attaches locally rendered architectural SVG 3D/elevation views according to land zoning,
 * commercial shops choice, and tier — completely offline-capable with zero external image requests.
 */
export function getBlueprint3DRenders(
  landData: LandDocumentData,
  optionId: 'optimal' | 'economical' | 'premium',
  facadeOverride?: FacadeOption
): BlueprintOption['renders3D'] & { facadeCallouts?: FacadeCalloutPoint[] } {
  const zoning = landData.zoning;
  const hasCommercialShops =
    landData.commercialShopsConfig?.enabled &&
    (zoning === 'commercial' || landData.commercialShopsConfig.hasCommercialStreet);

  let renderGroup: any;
  if (zoning === 'malls_public') {
    renderGroup = ARCHITECTURAL_RENDERS.mallsPublic[optionId];
  } else if (zoning === 'markets_centers') {
    renderGroup = ARCHITECTURAL_RENDERS.marketsCenters[optionId];
  } else if (zoning === 'commercial' || hasCommercialShops) {
    renderGroup = ARCHITECTURAL_RENDERS.commercialWithShops[optionId];
  } else {
    renderGroup = ARCHITECTURAL_RENDERS.residential[optionId];
  }

  const defaultStyleId: FacadeStyleType =
    facadeOverride?.id ||
    (optionId === 'premium' ? 'neoclassic_luxury' : optionId === 'economical' ? 'saudi_heritage_luxury' : 'modern_luxury');

  const compactBlueprintShell = {
    id: optionId,
    floors: Array.from({ length: Math.max(2, Math.min(4, Math.ceil(landData.maxFloors || 3))) }, (_, i) => ({
      floorId: i === 0 ? 'ground' : i === 1 ? 'first' : 'roof',
    })),
  } as unknown as BlueprintOption;

  const exteriorSvg =
    facadeOverride?.elevationSvgUrl ||
    getFacadeElevationDataUrl({
      styleId: defaultStyleId,
      landData,
      blueprint: compactBlueprintShell,
      palette: facadeOverride?.colorPalette,
    });

  const nightSvg = buildNightElevationDataUrl(defaultStyleId, landData, optionId, facadeOverride?.colorPalette);
  const interiorSvg = buildInteriorSceneDataUrl(landData, optionId);
  const aerialSvg = buildAerialSiteDataUrl(landData, optionId);

  return {
    exteriorFacadeUrl: exteriorSvg,
    exteriorNightFacadeUrl: nightSvg,
    interiorLivingOrShopsUrl: interiorSvg,
    birdsEyeViewUrl: aerialSvg,
    architecturalStyleDetails: facadeOverride
      ? `${facadeOverride.name}: ${facadeOverride.description}`
      : renderGroup.styleDetails,
    buildingTypeTag: renderGroup.tag,
    facadeCallouts: renderGroup.callouts || [],
    viewDescriptions: {
      exterior: renderGroup.descExterior,
      interior: renderGroup.descInterior,
      aerial: renderGroup.descAerial,
    },
  };
}
