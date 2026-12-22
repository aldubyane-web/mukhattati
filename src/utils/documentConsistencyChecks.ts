import { LandDocumentData } from '../types';

export type DocCheckSeverity = 'error' | 'warning' | 'ok';

export interface DocumentConsistencyCheck {
  id: string;
  severity: DocCheckSeverity;
  title: string;
  detail: string;
}

export interface DocumentConsistencySummary {
  checks: DocumentConsistencyCheck[];
  errorCount: number;
  warningCount: number;
  computedAreaFromBounds: number | null;
  netBuildableWidthM: number | null;
  netBuildableDepthM: number | null;
  impliedGroundCoveragePct: number | null;
  impliedUpperCoveragePct: number | null;
  sumComponentsM2: number;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Runs deterministic internal consistency checks on extracted/edited license & survey data:
 * 1) Boundary lengths product vs. declared total plot area
 * 2) Sum of opposite setbacks vs. plot width / depth
 * 3) Declared ground & upper coverage % vs. declared component areas / total plot area
 * 4) Sum of extracted component areas vs. printed total built-up area
 * 5) Completeness warnings for unreadable / zero core fields (never guesses values)
 */
export function runDocumentConsistencyChecks(data: LandDocumentData): DocumentConsistencySummary {
  const checks: DocumentConsistencyCheck[] = [];

  const n = Number(data.boundaries?.north?.length) || 0;
  const s = Number(data.boundaries?.south?.length) || 0;
  const e = Number(data.boundaries?.east?.length) || 0;
  const w = Number(data.boundaries?.west?.length) || 0;
  const totalArea = Number(data.totalArea) || 0;

  const avgWidth = n > 0 && s > 0 ? (n + s) / 2 : n > 0 ? n : s > 0 ? s : 0;
  const avgDepth = e > 0 && w > 0 ? (e + w) / 2 : e > 0 ? e : w > 0 ? w : 0;

  // 1) Boundary product vs declared total plot area
  const computedAreaFromBounds =
    avgWidth > 0 && avgDepth > 0 ? round2(avgWidth * avgDepth) : null;

  if (computedAreaFromBounds !== null && totalArea > 0) {
    const diff = Math.abs(computedAreaFromBounds - totalArea);
    const diffPct = (diff / totalArea) * 100;
    if (diffPct > 8) {
      checks.push({
        id: 'bounds_vs_area_high',
        severity: 'error',
        title: 'فرق كبير بين حاصل ضرب أطوال الحدود والمساحة الإجمالية المعلنة',
        detail: `متوسط العرض (${round2(avgWidth)}م) × متوسط العمق (${round2(avgDepth)}م) = ${computedAreaFromBounds} م² مقابل مساحة معلنة ${totalArea} م² (فرق ${round1(diff)} م² / ${round1(diffPct)}%). تحقق من صحة الأرقام أو وجود شطفة/انكسار بالحدود.`,
      });
    } else if (diffPct > 2.5 || diff > 5) {
      checks.push({
        id: 'bounds_vs_area_warn',
        severity: 'warning',
        title: 'تباين طفيف بين حاصل ضرب الحدود والمساحة الإجمالية',
        detail: `الحساب التقريبي ${computedAreaFromBounds} م² مقابل ${totalArea} م² (فرق ${round1(diff)} م²). يُنصح بمطابقة القرار المساحي في حال وجود شطفات أو أضلاع غير متعامدة.`,
      });
    } else {
      checks.push({
        id: 'bounds_vs_area_ok',
        severity: 'ok',
        title: 'أطوال الحدود متسقة مع المساحة الإجمالية',
        detail: `${round2(avgWidth)}م × ${round2(avgDepth)}م = ${computedAreaFromBounds} م² ≈ المساحة المعلنة ${totalArea} م².`,
      });
    }
  } else if (totalArea <= 0) {
    checks.push({
      id: 'missing_total_area',
      severity: 'error',
      title: 'مساحة الأرض الإجمالية غير مقروءة بوضوح',
      detail: 'يرجى إدخال المساحة المطبوعة في المستند قبل تأكيد البيانات.',
    });
  }

  // 2) Sum of setbacks vs plot width and depth
  const sbN = Number(data.boundaries?.north?.actualSetback) || 0;
  const sbS = Number(data.boundaries?.south?.actualSetback) || 0;
  const sbE = Number(data.boundaries?.east?.actualSetback) || 0;
  const sbW = Number(data.boundaries?.west?.actualSetback) || 0;

  const netBuildableWidthM = avgWidth > 0 ? round2(avgWidth - sbE - sbW) : null;
  const netBuildableDepthM = avgDepth > 0 ? round2(avgDepth - sbN - sbS) : null;

  if (netBuildableWidthM !== null) {
    if (netBuildableWidthM <= 0) {
      checks.push({
        id: 'setbacks_ew_invalid',
        severity: 'error',
        title: 'مجموع الارتدادات الجانبية يتجاوز أو يساوي عرض القطعة',
        detail: `ارتداد الشرق (${sbE}م) + الغرب (${sbW}م) = ${round2(sbE + sbW)}م ≥ عرض القطعة (${round2(avgWidth)}م).`,
      });
    } else if (netBuildableWidthM < 4.5) {
      checks.push({
        id: 'setbacks_ew_narrow',
        severity: 'warning',
        title: 'صافي عرض البناء ضيق جداً بعد خصم الارتدادات',
        detail: `صافي العرض = ${round2(avgWidth)}م − (${sbE}م + ${sbW}م) = ${netBuildableWidthM}م فقط. تحقق من قيم الارتدادات.`,
      });
    } else {
      checks.push({
        id: 'setbacks_ew_ok',
        severity: 'ok',
        title: 'مجموع الارتدادات الشرق/الغرب متسق مع عرض القطعة',
        detail: `صافي عرض البناء المتاح: ${netBuildableWidthM}م (من أصل ${round2(avgWidth)}م).`,
      });
    }
  }

  if (netBuildableDepthM !== null) {
    if (netBuildableDepthM <= 0) {
      checks.push({
        id: 'setbacks_ns_invalid',
        severity: 'error',
        title: 'مجموع الارتدادات الأمامية/الخلفية يتجاوز أو يساوي عمق القطعة',
        detail: `ارتداد الشمال (${sbN}م) + الجنوب (${sbS}م) = ${round2(sbN + sbS)}م ≥ عمق القطعة (${round2(avgDepth)}م).`,
      });
    } else if (netBuildableDepthM < 4.5) {
      checks.push({
        id: 'setbacks_ns_narrow',
        severity: 'warning',
        title: 'صافي عمق البناء ضيق جداً بعد خصم الارتدادات',
        detail: `صافي العمق = ${round2(avgDepth)}م − (${sbN}م + ${sbS}م) = ${netBuildableDepthM}م فقط. تحقق من قيم الارتدادات.`,
      });
    } else {
      checks.push({
        id: 'setbacks_ns_ok',
        severity: 'ok',
        title: 'مجموع الارتدادات الشمال/الجنوب متسق مع عمق القطعة',
        detail: `صافي عمق البناء المتاح: ${netBuildableDepthM}م (من أصل ${round2(avgDepth)}م).`,
      });
    }
  }

  // 3) Declared coverage % vs declared ground / upper component areas
  const comps = data.extractedComponents || [];
  const sumComponentsM2 = round2(
    comps.reduce((sum, c) => sum + (Number(c.areaM2) || 0), 0)
  );
  const groundArea = round2(
    comps
      .filter((c) => c.floorType === 'ground' || c.floorType === 'commercial_shops')
      .reduce((sum, c) => sum + (Number(c.areaM2) || 0), 0) ||
      Number(data.netFloorAreas?.groundM2) ||
      0
  );
  const firstArea = round2(
    comps
      .filter((c) => c.floorType === 'first')
      .reduce((sum, c) => sum + (Number(c.areaM2) || 0), 0) ||
      Number(data.netFloorAreas?.firstM2) ||
      0
  );

  const impliedGroundCoveragePct =
    totalArea > 0 && groundArea > 0 ? round1((groundArea / totalArea) * 100) : null;
  const impliedUpperCoveragePct =
    totalArea > 0 && firstArea > 0 ? round1((firstArea / totalArea) * 100) : null;

  const declaredGroundPct = Number(data.allowedCoveragePercentage) || 0;
  if (declaredGroundPct > 0 && impliedGroundCoveragePct !== null) {
    const diffPct = Math.abs(impliedGroundCoveragePct - declaredGroundPct);
    if (impliedGroundCoveragePct > declaredGroundPct + 2) {
      checks.push({
        id: 'ground_cov_exceed',
        severity: 'error',
        title: 'مساحة الدور الأرضي تتجاوز نسبة البناء المسموحة المعلنة',
        detail: `المساحة المعلنة للدور الأرضي (${groundArea} م²) تمثل ${impliedGroundCoveragePct}% من الأرض، أعلى من النسبة المعلنة (${declaredGroundPct}%).`,
      });
    } else if (diffPct > 8) {
      checks.push({
        id: 'ground_cov_diff',
        severity: 'warning',
        title: 'فارق بين نسبة البناء المعلنة ومساحة الدور الأرضي الفعلية',
        detail: `المساحة المعلنة تمثل ${impliedGroundCoveragePct}% من الأرض بينما النسبة المسموحة ${declaredGroundPct}% (راجع المستند إن كانت المساحة المعلنة أقل من الحد الأقصى).`,
      });
    } else {
      checks.push({
        id: 'ground_cov_ok',
        severity: 'ok',
        title: 'نسبة الدور الأرضي متسقة مع المساحة المعلنة',
        detail: `${groundArea} م² = ${impliedGroundCoveragePct}% (ضمن المسموح ${declaredGroundPct}%).`,
      });
    }
  }

  const declaredUpperPct = Number(data.upperFloorCoveragePercentage) || 0;
  if (declaredUpperPct > 0 && impliedUpperCoveragePct !== null) {
    if (impliedUpperCoveragePct > declaredUpperPct + 2) {
      checks.push({
        id: 'upper_cov_exceed',
        severity: 'warning',
        title: 'مساحة الدور الأول تتجاوز نسبة البناء للأدوار العليا المعلنة',
        detail: `الدور الأول (${firstArea} م²) يمثل ${impliedUpperCoveragePct}% من الأرض مقابل نسبة عليا معلنة ${declaredUpperPct}%.`,
      });
    }
  }

  // 4) Printed total built-up area vs sum of component rows
  const printedBUA = Number(data.totalBuiltUpAreaM2) || 0;
  if (printedBUA > 0 && sumComponentsM2 > 0) {
    const diff = Math.abs(printedBUA - sumComponentsM2);
    if (diff > 1) {
      checks.push({
        id: 'bua_vs_components',
        severity: 'warning',
        title: 'فرق بين إجمالي مسطح البناء المطبوع ومجموع المكونات',
        detail: `إجمالي المستند (${printedBUA} م²) مقابل مجموع المكونات (${sumComponentsM2} م²) بفارق ${round2(diff)} م². تحقق من وجود مكون غير مدرج.`,
      });
    } else {
      checks.push({
        id: 'bua_vs_components_ok',
        severity: 'ok',
        title: 'مجموع المكونات يطابق إجمالي مسطح البناء المطبوع',
        detail: `${sumComponentsM2} م² ≈ ${printedBUA} م².`,
      });
    }
  }

  // 5) Check for net footprint vs declared ground area
  if (
    netBuildableWidthM !== null &&
    netBuildableDepthM !== null &&
    netBuildableWidthM > 0 &&
    netBuildableDepthM > 0 &&
    groundArea > 0
  ) {
    const maxBySetbacks = round1(netBuildableWidthM * netBuildableDepthM);
    if (groundArea > maxBySetbacks + 5) {
      checks.push({
        id: 'ground_exceeds_setbacks',
        severity: 'warning',
        title: 'مساحة الدور الأرضي تتجاوز المساحة المتبقية داخل الارتدادات',
        detail: `أقصى مستطيل داخل الارتدادات = ${maxBySetbacks} م² بينما الدور الأرضي المعلن = ${groundArea} م². راجع الارتدادات أو أبعاد الحدود.`,
      });
    }
  }

  return {
    checks,
    errorCount: checks.filter((c) => c.severity === 'error').length,
    warningCount: checks.filter((c) => c.severity === 'warning').length,
    computedAreaFromBounds,
    netBuildableWidthM,
    netBuildableDepthM,
    impliedGroundCoveragePct,
    impliedUpperCoveragePct,
    sumComponentsM2,
  };
}
