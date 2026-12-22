import React, { useState, useEffect } from 'react';
import {
  LandDocumentData,
  ExtractedComponentItem,
  ExtractedFloorType,
  ZoningType,
} from '../types';
import {
  FileCheck,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Building2,
  Ruler,
  FileText,
  X,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { runDocumentConsistencyChecks } from '../utils/documentConsistencyChecks';

interface DocumentReviewTableProps {
  extractedData: LandDocumentData;
  missingFields?: string[];
  clarificationMessage?: string;
  isLoading: boolean;
  onConfirm: (confirmedData: LandDocumentData) => void;
  onCancel: () => void;
}

const MISSING_TOKEN = 'غير مذكور في المستند';
const UNCLEAR_TOKEN = 'غير واضح';
const UNREADABLE_TOKEN = 'غير مقروء بوضوح';

function isMissingOrUnclear(val: string | number | undefined | null): boolean {
  if (val === null || val === undefined || val === '' || val === 0) return true;
  if (typeof val === 'string') {
    const t = val.trim();
    return t === '' || t === MISSING_TOKEN || t === UNCLEAR_TOKEN || t === UNREADABLE_TOKEN;
  }
  return false;
}

const UnclearTag: React.FC<{ show: boolean }> = ({ show }) =>
  show ? (
    <span className="mr-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/20 border border-[#F59E0B]/40 text-[#FDE68A] text-[9px] font-bold whitespace-nowrap">
      غير مقروء بوضوح
    </span>
  ) : null;

const FLOOR_TYPE_OPTIONS: { value: ExtractedFloorType; label: string }[] = [
  { value: 'basement', label: 'قبو / بدروم' },
  { value: 'ground', label: 'الدور الأرضي' },
  { value: 'first', label: 'الدور الأول' },
  { value: 'typical', label: 'دور متكرر' },
  { value: 'annex', label: 'ملحق علوي' },
  { value: 'commercial_shops', label: 'محلات / معارض تجارية' },
  { value: 'other', label: 'مكون آخر (سور / خدمات / خزان)' },
];

export const DocumentReviewTable: React.FC<DocumentReviewTableProps> = ({
  extractedData,
  missingFields,
  clarificationMessage,
  isLoading,
  onConfirm,
  onCancel,
}) => {
  const [draft, setDraft] = useState<LandDocumentData>(() => ({
    ...extractedData,
    extractedComponents: extractedData.extractedComponents ? [...extractedData.extractedComponents] : [],
    specialConditions: extractedData.specialConditions ? [...extractedData.specialConditions] : [],
    notes: extractedData.notes ? [...extractedData.notes] : [],
  }));
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  useEffect(() => {
    setDraft({
      ...extractedData,
      extractedComponents: extractedData.extractedComponents ? [...extractedData.extractedComponents] : [],
      specialConditions: extractedData.specialConditions ? [...extractedData.specialConditions] : [],
      notes: extractedData.notes ? [...extractedData.notes] : [],
    });
    setValidationErrors([]);
  }, [extractedData]);

  const updateField = <K extends keyof LandDocumentData>(key: K, value: LandDocumentData[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateBoundary = (
    dir: 'north' | 'south' | 'east' | 'west',
    field: string,
    value: any
  ) => {
    setDraft((prev) => {
      const prevB = prev.boundaries[dir];
      const nextB = {
        ...prevB,
        [field]: value,
        ...(field === 'boundaryType'
          ? {
              boundaryTypeArabic:
                value === 'street'
                  ? 'شارع'
                  : value === 'public_park'
                  ? 'حديقة عامة'
                  : value === 'passage'
                  ? 'ممر'
                  : 'جار',
            }
          : {}),
        ...(field === 'actualSetback' ? { requiredSetback: Number(value) || 0 } : {}),
      };
      return {
        ...prev,
        literalSetbacksMentioned:
          field === 'actualSetback' ? true : prev.literalSetbacksMentioned,
        boundaries: {
          ...prev.boundaries,
          [dir]: nextB,
        },
      };
    });
  };

  const updateComponent = (
    index: number,
    field: keyof ExtractedComponentItem,
    value: any
  ) => {
    setDraft((prev) => {
      const list = [...(prev.extractedComponents || [])];
      list[index] = {
        ...list[index],
        [field]: value,
      };
      return { ...prev, extractedComponents: list };
    });
  };

  const addComponentRow = () => {
    setDraft((prev) => {
      const list = [...(prev.extractedComponents || [])];
      list.push({
        id: `comp_${Date.now()}`,
        name: 'دور أرضي',
        floorType: 'ground',
        areaM2: null,
        unitsCount: 1,
        usage: prev.buildingTypeLiteral && !isMissingOrUnclear(prev.buildingTypeLiteral) ? prev.buildingTypeLiteral : 'سكني',
        notes: '',
      });
      return { ...prev, extractedComponents: list };
    });
  };

  const removeComponentRow = (index: number) => {
    setDraft((prev) => {
      const list = [...(prev.extractedComponents || [])];
      list.splice(index, 1);
      return { ...prev, extractedComponents: list };
    });
  };

  const handleNoteChange = (index: number, value: string) => {
    setDraft((prev) => {
      const list = [...(prev.notes || [])];
      list[index] = value;
      return { ...prev, notes: list };
    });
  };

  const handleAddNote = () => {
    setDraft((prev) => ({ ...prev, notes: [...(prev.notes || []), ''] }));
  };

  const handleRemoveNote = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      notes: (prev.notes || []).filter((_, i) => i !== index),
    }));
  };

  const handleSpecialConditionChange = (index: number, value: string) => {
    setDraft((prev) => {
      const list = [...(prev.specialConditions || [])];
      list[index] = value;
      return { ...prev, specialConditions: list };
    });
  };

  const handleAddSpecialCondition = () => {
    setDraft((prev) => ({
      ...prev,
      specialConditions: [...(prev.specialConditions || []), ''],
    }));
  };

  const handleRemoveSpecialCondition = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      specialConditions: (prev.specialConditions || []).filter((_, i) => i !== index),
    }));
  };

  const handleConfirmClick = () => {
    const errors: string[] = [];
    const b = draft.boundaries;
    const validLengthsCount = [b.north.length, b.south.length, b.east.length, b.west.length].filter(
      (n) => Number(n) > 0
    ).length;

    if (!draft.totalArea || Number(draft.totalArea) <= 0) {
      errors.push('يرجى إدخال وتأكيد مساحة الأرض الإجمالية (م²) قبل توليد المخطط.');
    }
    if (validLengthsCount < 2) {
      errors.push('يرجى إدخال أطوال حدين على الأقل (مثل الشمال والشرق) مطابقة للوثيقة قبل الرسم.');
    }

    const comps = draft.extractedComponents || [];
    const hasFloorComponent = comps.some((c) =>
      ['basement', 'ground', 'first', 'typical', 'annex', 'commercial_shops'].includes(c.floorType)
    );
    if (!hasFloorComponent && (!draft.maxFloors || Number(draft.maxFloors) <= 0)) {
      errors.push('يرجى تحديد مكونات المبنى (الأدوار المعتمدة) أو إدخال عدد الأدوار قبل الرسم.');
    }

    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);

    // Recompute rectangular opposite lengths ONLY when user leaves one opposite side 0 after providing its pair
    const confirmedBoundaries = {
      north: { ...b.north },
      south: { ...b.south },
      east: { ...b.east },
      west: { ...b.west },
    };
    if (confirmedBoundaries.north.length <= 0 && confirmedBoundaries.south.length > 0) {
      confirmedBoundaries.north.length = confirmedBoundaries.south.length;
    }
    if (confirmedBoundaries.south.length <= 0 && confirmedBoundaries.north.length > 0) {
      confirmedBoundaries.south.length = confirmedBoundaries.north.length;
    }
    if (confirmedBoundaries.east.length <= 0 && confirmedBoundaries.west.length > 0) {
      confirmedBoundaries.east.length = confirmedBoundaries.west.length;
    }
    if (confirmedBoundaries.west.length <= 0 && confirmedBoundaries.east.length > 0) {
      confirmedBoundaries.west.length = confirmedBoundaries.east.length;
    }

    const roundExact = (n: number, decimals = 3) => {
      const f = Math.pow(10, decimals);
      return Math.round(n * f) / f;
    };

    // Derive netFloorAreas strictly from confirmed components when present WITHOUT rounding away decimals
    const basementArea = roundExact(
      comps
        .filter((c) => c.floorType === 'basement')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );
    const otherBuildableArea = roundExact(
      comps
        .filter(
          (c) =>
            c.floorType === 'other' &&
            (Number(c.areaM2) || 0) > 0 &&
            !/سور|سياج|خزان|بيارة/.test(c.name || '')
        )
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );
    const groundArea = roundExact(
      comps
        .filter((c) => c.floorType === 'ground' || c.floorType === 'commercial_shops')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0) + otherBuildableArea,
      3
    );
    const firstArea = roundExact(
      comps
        .filter((c) => c.floorType === 'first')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );
    const typicalArea = roundExact(
      comps
        .filter((c) => c.floorType === 'typical')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );
    const annexArea = roundExact(
      comps
        .filter((c) => c.floorType === 'annex')
        .reduce((s, c) => s + (Number(c.areaM2) || 0), 0),
      3
    );

    const floorCompsCount = comps.filter((c) =>
      ['ground', 'first', 'typical', 'annex'].includes(c.floorType)
    ).length;
    const hasAnnexComp = comps.some((c) => c.floorType === 'annex');
    const derivedMaxFloors =
      Number(draft.maxFloors) > 0
        ? Number(draft.maxFloors)
        : floorCompsCount > 0
        ? hasAnnexComp
          ? Math.max(1.5, floorCompsCount - 0.5)
          : floorCompsCount
        : 2;

    const shopComps = comps.filter((c) => c.floorType === 'commercial_shops');
    const totalShopsUnits = shopComps.reduce((s, c) => s + (Number(c.unitsCount) || 0), 0);
    const hasAnyLiteralSetback = [
      confirmedBoundaries.north.actualSetback,
      confirmedBoundaries.south.actualSetback,
      confirmedBoundaries.east.actualSetback,
      confirmedBoundaries.west.actualSetback,
    ].some((v) => Number(v) > 0);

    const componentsSum = roundExact(
      groundArea + firstArea + typicalArea + annexArea + basementArea,
      3
    );
    const printedTotalBUA =
      draft.totalBuiltUpAreaM2 !== null &&
      draft.totalBuiltUpAreaM2 !== undefined &&
      Number(draft.totalBuiltUpAreaM2) > 0
        ? roundExact(Number(draft.totalBuiltUpAreaM2), 3)
        : null;

    const confirmedPayload: LandDocumentData = {
      ...draft,
      totalArea: roundExact(Number(draft.totalArea), 3),
      totalBuiltUpAreaM2: printedTotalBUA,
      upperFloorCoveragePercentage:
        draft.upperFloorCoveragePercentage !== null &&
        draft.upperFloorCoveragePercentage !== undefined &&
        Number(draft.upperFloorCoveragePercentage) > 0
          ? roundExact(Number(draft.upperFloorCoveragePercentage), 2)
          : null,
      boundaries: confirmedBoundaries,
      maxFloors: derivedMaxFloors,
      literalSetbacksMentioned: hasAnyLiteralSetback,
      isUserConfirmed: true,
      specialConditions: (draft.specialConditions || []).map((s) => s.trim()).filter(Boolean),
      notes: (draft.notes || []).map((s) => s.trim()).filter(Boolean),
      netFloorAreas:
        componentsSum > 0 || printedTotalBUA
          ? {
              groundM2: groundArea,
              firstM2: roundExact(firstArea + typicalArea, 3),
              roofAnnexM2: annexArea,
              totalM2: printedTotalBUA && componentsSum <= 0 ? printedTotalBUA : componentsSum > 0 ? componentsSum : draft.netFloorAreas?.totalM2 || 0,
            }
          : draft.netFloorAreas,
      commercialShopsConfig:
        shopComps.length > 0
          ? {
              hasCommercialStreet: true,
              enabled: true,
              shopCount: Math.max(1, totalShopsUnits || shopComps.length),
              shopDepthMeters: 8,
              shopWidthMeters: 4.5,
              totalShopsAreaM2: roundExact(shopComps.reduce((s, c) => s + (Number(c.areaM2) || 0), 0), 2) || 100,
              mezzanineAllowed: comps.some((c) => c.name.includes('ميزانين')),
              frontSetbackApplied:
                confirmedBoundaries.south.actualSetback || confirmedBoundaries.north.actualSetback || 4,
              parkingSpacesFront: Math.max(2, totalShopsUnits || 2),
              facadeStyle: 'modern_glass',
            }
          : undefined,
    };

    onConfirm(confirmedPayload);
  };

  const consistency = runDocumentConsistencyChecks(draft);

  const inputStyle = (isFlagged: boolean) =>
    `w-full rounded-lg p-2 text-xs border focus:outline-none transition ${
      isFlagged
        ? 'bg-amber-950/35 border-[#F59E0B]/60 text-[#FDE68A]'
        : 'bg-[#0A0F1C] border-[#1E293B] text-[#F8F9FF] focus:border-[#3B82F6]'
    }`;

  return (
    <div
      id="document-review-stage"
      className="w-full bg-[#131A2A] rounded-2xl border-2 border-[#F59E0B]/70 shadow-2xl p-5 sm:p-6 text-[#F8F9FF] space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E293B]">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/40 shrink-0">
            <FileCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#F8F9FF]">
              مراجعة وتأكيد البيانات المستخرجة حرفياً قبل الرسم
            </h2>
            <p className="text-xs text-[#B0B8D4] mt-0.5 leading-relaxed">
              {clarificationMessage ||
                'تمت قراءة المستند حرفياً دون تخمين أو تعبئة افتراضية. كل حقل غير واضح موسوم بـ (غير مقروء بوضوح) ليُترك لك إدخاله. راجع التحذيرات أدناه ثم اضغط «تأكيد البيانات» لتصبح المصدر الوحيد للحقيقة لجميع الوكلاء.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#0A0F1C] hover:bg-[#1E293B] text-[#B0B8D4] border border-[#1E293B] text-xs font-bold flex items-center gap-1 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>إلغاء</span>
        </button>
      </div>

      {/* Missing / Unclear Fields Alert */}
      {missingFields && missingFields.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-950/30 border border-[#F59E0B]/40 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold text-[#F59E0B]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>حقول غير مذكورة أو غير واضحة في المستند المرفق (مُعلّمة باللون الكهرماني):</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {missingFields.map((field, idx) => (
              <span
                key={idx}
                className="px-2.5 py-0.5 rounded bg-[#0A0F1C] border border-[#F59E0B]/30 text-[#FDE68A] font-medium text-[11px]"
              >
                • {field}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Validation Errors Before Confirm */}
      {validationErrors.length > 0 && (
        <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/60 text-xs space-y-1">
          <div className="font-bold text-red-300">يرجى استكمال المتطلبات الأساسية قبل توليد المخطط:</div>
          {validationErrors.map((err, i) => (
            <div key={i} className="text-red-100">• {err}</div>
          ))}
        </div>
      )}

      {/* Table 1: Literal Permit & Parcel Metadata */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#F59E0B]">
          <FileText className="w-4 h-4" />
          <span>1. البيانات الأساسية والرخصة والقرار المساحي (حرفياً)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#0A0F1C]/60 p-4 rounded-xl border border-[#1E293B]">
          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">نوع المبنى / النشاط حرفياً</label>
            <input
              type="text"
              value={draft.buildingTypeLiteral || ''}
              onChange={(e) => updateField('buildingTypeLiteral', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.buildingTypeLiteral))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">التصنيف البرمجي للمخطط</label>
            <select
              value={draft.zoning}
              onChange={(e) => updateField('zoning', e.target.value as ZoningType)}
              className={inputStyle(false)}
            >
              <option value="residential">سكني (فيلا / عمارة سكنية)</option>
              <option value="commercial">تجاري / إداري</option>
              <option value="markets_centers">أسواق ومراكز تجارية</option>
              <option value="malls_public">مولات ومباني عامة</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">رقم رخصة البناء</label>
            <input
              type="text"
              value={draft.licenseNumber || ''}
              onChange={(e) => updateField('licenseNumber', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.licenseNumber))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">رقم القرار المساحي</label>
            <input
              type="text"
              value={draft.documentNumber || ''}
              onChange={(e) => updateField('documentNumber', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.documentNumber))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">رقم الصك</label>
            <input
              type="text"
              value={draft.deedNumber || ''}
              onChange={(e) => updateField('deedNumber', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.deedNumber))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">اسم المالك</label>
            <input
              type="text"
              value={draft.ownerName || ''}
              onChange={(e) => updateField('ownerName', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.ownerName))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">المدينة</label>
            <input
              type="text"
              value={draft.city || ''}
              onChange={(e) => updateField('city', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.city))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              الحي
              <UnclearTag show={isMissingOrUnclear(draft.neighborhood)} />
            </label>
            <input
              type="text"
              value={draft.neighborhood || ''}
              onChange={(e) => updateField('neighborhood', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.neighborhood))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              رقم القطعة
              <UnclearTag show={isMissingOrUnclear(draft.plotNumber)} />
            </label>
            <input
              type="text"
              value={draft.plotNumber || ''}
              onChange={(e) => updateField('plotNumber', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.plotNumber))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">رقم المخطط</label>
            <input
              type="text"
              value={draft.planNumber || ''}
              onChange={(e) => updateField('planNumber', e.target.value)}
              className={inputStyle(isMissingOrUnclear(draft.planNumber))}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              مساحة الأرض الإجمالية (م²) *
              <UnclearTag show={!draft.totalArea || draft.totalArea <= 0} />
            </label>
            <input
              type="number"
              step="any"
              value={draft.totalArea || ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) => updateField('totalArea', e.target.value === '' ? 0 : Number(e.target.value))}
              className={inputStyle(!draft.totalArea || draft.totalArea <= 0)}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">إجمالي مسطح البناء الكلي (م²)</label>
            <input
              type="number"
              step="any"
              value={draft.totalBuiltUpAreaM2 ?? ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) =>
                updateField('totalBuiltUpAreaM2', e.target.value === '' ? null : Number(e.target.value))
              }
              className={inputStyle(
                draft.totalBuiltUpAreaM2 === null || draft.totalBuiltUpAreaM2 === undefined
              )}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              عدد الأدوار المسموح
              <UnclearTag show={!draft.maxFloors || draft.maxFloors <= 0} />
            </label>
            <input
              type="number"
              step="any"
              value={draft.maxFloors || ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) => updateField('maxFloors', Number(e.target.value) || 0)}
              className={inputStyle(!draft.maxFloors || draft.maxFloors <= 0)}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              نسبة البناء المسموحة — الدور الأرضي (%)
              <UnclearTag show={!draft.allowedCoveragePercentage} />
            </label>
            <input
              type="number"
              step="any"
              value={draft.allowedCoveragePercentage || ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) => updateField('allowedCoveragePercentage', Number(e.target.value) || 0)}
              className={inputStyle(!draft.allowedCoveragePercentage)}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              نسبة البناء المسموحة — الأدوار العليا (%)
              <UnclearTag
                show={
                  draft.upperFloorCoveragePercentage === null ||
                  draft.upperFloorCoveragePercentage === undefined ||
                  draft.upperFloorCoveragePercentage <= 0
                }
              />
            </label>
            <input
              type="number"
              step="any"
              value={draft.upperFloorCoveragePercentage ?? ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) =>
                updateField(
                  'upperFloorCoveragePercentage',
                  e.target.value === '' ? null : Number(e.target.value)
                )
              }
              className={inputStyle(
                draft.upperFloorCoveragePercentage === null ||
                  draft.upperFloorCoveragePercentage === undefined ||
                  draft.upperFloorCoveragePercentage <= 0
              )}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              الارتفاع الأقصى (م)
              <UnclearTag show={!draft.maxHeightMeters} />
            </label>
            <input
              type="number"
              step="any"
              value={draft.maxHeightMeters || ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) => updateField('maxHeightMeters', Number(e.target.value) || 0)}
              className={inputStyle(!draft.maxHeightMeters)}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">إجمالي عدد الوحدات</label>
            <input
              type="number"
              value={draft.totalUnitsCount ?? ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) =>
                updateField('totalUnitsCount', e.target.value === '' ? null : Number(e.target.value))
              }
              className={inputStyle(draft.totalUnitsCount === null || draft.totalUnitsCount === undefined)}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#B0B8D4] mb-1">
              متطلبات المواقف (عدد المواقف)
              <UnclearTag show={!draft.parkingSpotsRequired} />
            </label>
            <input
              type="number"
              value={draft.parkingSpotsRequired || ''}
              placeholder="غير مقروء بوضوح"
              onChange={(e) => updateField('parkingSpotsRequired', Number(e.target.value) || 0)}
              className={inputStyle(!draft.parkingSpotsRequired)}
            />
          </div>
        </div>
      </div>

      {/* Table 2: Boundaries, Lengths, Streets & Setbacks */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#3B82F6]">
          <Ruler className="w-4 h-4" />
          <span>2. جدول الحدود والأطوال والشوارع والارتدادات الواردة في المستند</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#1E293B] bg-[#0A0F1C]/60">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#0A0F1C] text-[#94A3B8] border-b border-[#1E293B]">
              <tr>
                <th className="py-2.5 px-3">الجهة</th>
                <th className="py-2.5 px-3">الطول (م) *</th>
                <th className="py-2.5 px-3">نوع الحد</th>
                <th className="py-2.5 px-3">عرض الشارع (م)</th>
                <th className="py-2.5 px-3">اسم الشارع / الجار / الوصف الحرفي</th>
                <th className="py-2.5 px-3">الارتداد المذكور (م)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/70">
              {(['north', 'south', 'east', 'west'] as const).map((dir) => {
                const b = draft.boundaries[dir];
                const dirTitle =
                  dir === 'north'
                    ? 'الشمال'
                    : dir === 'south'
                    ? 'الجنوب'
                    : dir === 'east'
                    ? 'الشرق'
                    : 'الغرب';
                return (
                  <tr key={dir}>
                    <td className="py-2 px-3 font-bold text-[#F8F9FF] whitespace-nowrap">{dirTitle}</td>
                    <td className="py-2 px-3 min-w-[115px]">
                      <input
                        type="number"
                        step="any"
                        value={b.length || ''}
                        placeholder="غير مقروء بوضوح"
                        onChange={(e) => updateBoundary(dir, 'length', Number(e.target.value) || 0)}
                        className={inputStyle(!b.length || b.length <= 0)}
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[120px]">
                      <select
                        value={b.boundaryType}
                        onChange={(e) => updateBoundary(dir, 'boundaryType', e.target.value)}
                        className={inputStyle(false)}
                      >
                        <option value="street">شارع</option>
                        <option value="neighbor">جار</option>
                        <option value="passage">ممر</option>
                        <option value="public_park">حديقة عامة</option>
                      </select>
                    </td>
                    <td className="py-2 px-3 min-w-[115px]">
                      <input
                        type="number"
                        step="any"
                        value={b.streetWidth ?? ''}
                        disabled={b.boundaryType !== 'street'}
                        placeholder={b.boundaryType === 'street' ? 'غير مقروء بوضوح' : '-'}
                        onChange={(e) =>
                          updateBoundary(
                            dir,
                            'streetWidth',
                            e.target.value === '' ? undefined : Number(e.target.value)
                          )
                        }
                        className={`${inputStyle(b.boundaryType === 'street' && !b.streetWidth)} disabled:opacity-40`}
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[190px]">
                      <input
                        type="text"
                        value={
                          b.boundaryType === 'street'
                            ? b.streetName || b.literalDescription || ''
                            : b.neighborName || b.literalDescription || ''
                        }
                        onChange={(e) =>
                          updateBoundary(
                            dir,
                            b.boundaryType === 'street' ? 'streetName' : 'neighborName',
                            e.target.value
                          )
                        }
                        className={inputStyle(false)}
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[115px]">
                      <input
                        type="number"
                        step="any"
                        value={b.actualSetback || ''}
                        placeholder="غير مقروء بوضوح"
                        onChange={(e) =>
                          updateBoundary(dir, 'actualSetback', Number(e.target.value) || 0)
                        }
                        className={inputStyle(!b.actualSetback || b.actualSetback <= 0)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table 3: Extracted Building Components / Floors / Units */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#10B981]">
            <Building2 className="w-4 h-4" />
            <span>3. جدول مكونات البناء والأدوار والوحدات المستخرجة (يُعتمد الرسم وفق هذه المكونات فقط)</span>
          </div>
          <button
            type="button"
            onClick={addComponentRow}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#10B981]/15 hover:bg-[#10B981]/25 text-[#10B981] border border-[#10B981]/40 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة مكون / دور</span>
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#1E293B] bg-[#0A0F1C]/60">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#0A0F1C] text-[#94A3B8] border-b border-[#1E293B]">
              <tr>
                <th className="py-2.5 px-3">اسم المكون / الدور حرفياً</th>
                <th className="py-2.5 px-3">التصنيف الهندسي للدور</th>
                <th className="py-2.5 px-3">المساحة (م²)</th>
                <th className="py-2.5 px-3">عدد الوحدات</th>
                <th className="py-2.5 px-3">الاستخدام</th>
                <th className="py-2.5 px-3">ملاحظات</th>
                <th className="py-2.5 px-3 text-center">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/70">
              {(draft.extractedComponents || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-4 px-3 text-center text-[#B0B8D4]">
                    لم يُذكر جدول مكونات في المستند — أضف الأدوار الفعلية المطلوبة عبر زر (+ إضافة مكون / دور) أو أكد عدد الأدوار أعلاه.
                  </td>
                </tr>
              ) : (
                (draft.extractedComponents || []).map((comp, idx) => (
                  <tr key={comp.id || idx}>
                    <td className="py-2 px-3 min-w-[150px]">
                      <input
                        type="text"
                        value={comp.name}
                        onChange={(e) => updateComponent(idx, 'name', e.target.value)}
                        className={inputStyle(isMissingOrUnclear(comp.name))}
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[160px]">
                      <select
                        value={comp.floorType}
                        onChange={(e) =>
                          updateComponent(idx, 'floorType', e.target.value as ExtractedFloorType)
                        }
                        className={inputStyle(false)}
                      >
                        {FLOOR_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-3 min-w-[100px]">
                      <input
                        type="number"
                        step="any"
                        value={comp.areaM2 ?? ''}
                        placeholder="غير مذكور"
                        onChange={(e) =>
                          updateComponent(
                            idx,
                            'areaM2',
                            e.target.value === '' ? null : Number(e.target.value)
                          )
                        }
                        className={inputStyle(comp.areaM2 === null || comp.areaM2 <= 0)}
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[90px]">
                      <input
                        type="number"
                        value={comp.unitsCount ?? ''}
                        placeholder="-"
                        onChange={(e) =>
                          updateComponent(
                            idx,
                            'unitsCount',
                            e.target.value === '' ? null : Number(e.target.value)
                          )
                        }
                        className={inputStyle(false)}
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[120px]">
                      <input
                        type="text"
                        value={comp.usage || ''}
                        onChange={(e) => updateComponent(idx, 'usage', e.target.value)}
                        className={inputStyle(isMissingOrUnclear(comp.usage))}
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[130px]">
                      <input
                        type="text"
                        value={comp.notes || ''}
                        onChange={(e) => updateComponent(idx, 'notes', e.target.value)}
                        className={inputStyle(false)}
                      />
                    </td>
                    <td className="py-2 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => removeComponentRow(idx)}
                        className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20 cursor-pointer"
                        title="حذف المكون"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Exact Sum Reconciliation Strip */}
        {(() => {
          const sumComps = Math.round(
            (draft.extractedComponents || []).reduce((s, c) => s + (Number(c.areaM2) || 0), 0) * 1000
          ) / 1000;
          const printedBUA = Number(draft.totalBuiltUpAreaM2) || 0;
          const hasDiff = printedBUA > 0 && sumComps > 0 && Math.abs(printedBUA - sumComps) > 0.5;
          return (
            <div
              className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                hasDiff
                  ? 'bg-amber-950/30 border-[#F59E0B]/50 text-[#FDE68A]'
                  : 'bg-[#0A0F1C] border-[#1E293B] text-[#B0B8D4]'
              }`}
            >
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  مجموع مساحات المكونات المدرجة:{' '}
                  <strong className="font-mono text-[#10B981]">{sumComps} م²</strong>
                </span>
                {printedBUA > 0 && (
                  <span>
                    إجمالي مسطح البناء المطبوع بالمستند:{' '}
                    <strong className="font-mono text-[#F59E0B]">{printedBUA} م²</strong>
                  </span>
                )}
              </div>
              {hasDiff && (
                <span className="text-[11px] font-semibold">
                  تنبيه: يوجد فرق بمقدار {Math.abs(Math.round((printedBUA - sumComps) * 1000) / 1000)} م² بين إجمالي الرخصة ومجموع المكونات (تحقق من مكون ناقص مثل ملحق أرضي أو غرفة خدمات).
                </span>
              )}
            </div>
          );
        })()}
      </div>

      {/* Section 4: Special Conditions Written in Documents */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#F59E0B]">
            4. الشروط الخاصة المكتوبة في المستندات
          </span>
          <button
            type="button"
            onClick={handleAddSpecialCondition}
            className="text-[11px] px-2.5 py-1 rounded bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#FDE68A] border border-[#F59E0B]/40 cursor-pointer"
          >
            + إضافة شرط خاص
          </button>
        </div>
        {(draft.specialConditions || []).length === 0 ? (
          <div className="text-[11px] text-[#94A3B8] bg-[#0A0F1C]/60 border border-[#1E293B] rounded-lg px-3 py-2">
            لا توجد شروط خاصة مستخرجة من المستند — يمكنك إضافة أي شرط مكتوب يدوياً.
          </div>
        ) : (
          <div className="space-y-2">
            {(draft.specialConditions || []).map((cond, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={cond}
                  placeholder="اكتب الشرط الخاص كما ورد في الرخصة/القرار المساحي"
                  onChange={(e) => handleSpecialConditionChange(idx, e.target.value)}
                  className={inputStyle(isMissingOrUnclear(cond))}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveSpecialCondition(idx)}
                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20 border border-[#1E293B] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 5: Literal Notes */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#B0B8D4]">
            5. الملاحظات والاشتراطات الإضافية
          </span>
          <button
            type="button"
            onClick={handleAddNote}
            className="text-[11px] px-2.5 py-1 rounded bg-[#0A0F1C] hover:bg-[#1E293B] text-[#F8F9FF] border border-[#1E293B] cursor-pointer"
          >
            + إضافة ملاحظة
          </button>
        </div>
        <div className="space-y-2">
          {(draft.notes || []).map((note, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={note}
                onChange={(e) => handleNoteChange(idx, e.target.value)}
                className={inputStyle(false)}
              />
              <button
                type="button"
                onClick={() => handleRemoveNote(idx)}
                className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20 border border-[#1E293B] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Section 6: Live Internal Consistency Checks */}
      <div className="space-y-2.5 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F8F9FF]">
            {consistency.errorCount > 0 ? (
              <ShieldAlert className="w-4 h-4 text-red-400" />
            ) : consistency.warningCount > 0 ? (
              <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            )}
            <span>6. فحوص الاتساق الداخلي للمستند (تُحدَّث فورياً أثناء التحرير)</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            {consistency.errorCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40">
                {consistency.errorCount} تعارض حرج
              </span>
            )}
            {consistency.warningCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-[#FDE68A] border border-[#F59E0B]/40">
                {consistency.warningCount} تحذير
              </span>
            )}
            {consistency.errorCount === 0 && consistency.warningCount === 0 && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                البيانات متسقة داخلياً
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {consistency.checks.map((chk) => (
            <div
              key={chk.id}
              className={`p-3 rounded-xl border text-xs space-y-1 ${
                chk.severity === 'error'
                  ? 'bg-red-950/35 border-red-500/50 text-red-100'
                  : chk.severity === 'warning'
                  ? 'bg-amber-950/30 border-[#F59E0B]/45 text-[#FDE68A]'
                  : 'bg-emerald-950/25 border-emerald-500/35 text-emerald-100'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                {chk.severity === 'error' ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
                ) : chk.severity === 'warning' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                )}
                <span>{chk.title}</span>
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">{chk.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Confirmation CTA */}
      <div className="pt-4 border-t border-[#1E293B] flex flex-col sm:flex-row items-center justify-between gap-3">
        <span className="text-[11px] text-[#B0B8D4]">
          لن يُولَّد أي مخطط أو واجهة أو تقرير من بيانات غير مؤكدة. بالضغط على «تأكيد البيانات» تصبح هذه القيم المصدر الوحيد للحقيقة لكل الوكلاء.
        </span>
        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] text-[#B0B8D4] border border-[#1E293B] text-xs font-bold cursor-pointer"
          >
            إلغاء
          </button>
          <button
            id="btn-confirm-reviewed-document"
            type="button"
            disabled={isLoading}
            onClick={handleConfirmClick}
            className="px-6 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-[#F59E0B]/20 flex items-center gap-2 transition disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isLoading ? 'جاري الاعتماد...' : 'تأكيد البيانات'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
