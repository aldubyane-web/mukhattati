import React, { useState, useEffect } from 'react';
import { LandDocumentData } from '../types';
import { X, Check, Compass, Ruler, AlertTriangle } from 'lucide-react';

interface LandDataEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  landData: LandDocumentData;
  onSave: (updatedData: LandDocumentData) => void;
  missingFields?: string[];
}

export const LandDataEditorModal: React.FC<LandDataEditorModalProps> = ({
  isOpen,
  onClose,
  landData,
  onSave,
  missingFields,
}) => {
  const [formData, setFormData] = useState<LandDocumentData>({ ...landData });

  useEffect(() => {
    if (isOpen) {
      setFormData({ ...landData });
    }
  }, [landData, isOpen]);

  if (!isOpen) return null;

  const handleChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleBoundaryChange = (dir: 'north' | 'south' | 'east' | 'west', field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      boundaries: {
        ...prev.boundaries,
        [dir]: {
          ...prev.boundaries[dir],
          [field]: value,
        },
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const northLen = Number(formData.boundaries.north.length) || 0;
    const eastLen = Number(formData.boundaries.east.length) || 0;
    const computedArea =
      northLen > 0 && eastLen > 0
        ? Number((northLen * eastLen).toFixed(2))
        : Number(formData.totalArea) || 600;

    const finalData: LandDocumentData = {
      ...formData,
      totalArea: Number(formData.totalArea) > 0 && formData.totalArea !== landData.totalArea ? Number(formData.totalArea) : computedArea,
    };
    onSave(finalData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="bg-[#131A2A] border border-[#1E293B] rounded-2xl w-full max-w-2xl p-6 shadow-2xl text-[#F8F9FF] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#1E293B] mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#0A0F1C] text-[#F59E0B] border border-[#F59E0B]/30">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#F8F9FF]">تعديل أبعاد الأرض والحدود والشوارع</h3>
              <p className="text-xs text-[#B0B8D4]">خصص القياسات الحقيقية لتطبيق اشتراطات كود البناء السعودي بدقة</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0A0F1C] hover:bg-[#1E293B] text-[#B0B8D4] hover:text-[#F8F9FF] border border-[#1E293B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {missingFields && missingFields.length > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-amber-950/40 border border-[#F59E0B]/50 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-[#F59E0B] mb-0.5">حقول تحتاج تأكيد أو إدخال من المهندس:</div>
              <div className="text-[#F8F9FF]">{missingFields.join(' • ')}</div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* General Information */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#B0B8D4] mb-1">المدينة</label>
              <input
                type="text"
                value={formData.city || ''}
                onChange={(e) => handleChange('city', e.target.value)}
                className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-lg p-2 text-xs text-[#F8F9FF] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#B0B8D4] mb-1">الحي</label>
              <input
                type="text"
                value={formData.neighborhood || ''}
                onChange={(e) => handleChange('neighborhood', e.target.value)}
                className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-lg p-2 text-xs text-[#F8F9FF] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#B0B8D4] mb-1">رقم القطعة والمخطط</label>
              <input
                type="text"
                value={`${formData.plotNumber || ''} / ${formData.planNumber || ''}`}
                onChange={(e) => {
                  const parts = e.target.value.split('/');
                  handleChange('plotNumber', parts[0]?.trim() || '1');
                  handleChange('planNumber', parts[1]?.trim() || '2000');
                }}
                className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-lg p-2 text-xs text-[#F8F9FF] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#B0B8D4] mb-1">اسم المالك</label>
              <input
                type="text"
                value={formData.ownerName || ''}
                onChange={(e) => handleChange('ownerName', e.target.value)}
                className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-lg p-2 text-xs text-[#F8F9FF] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#B0B8D4] mb-1">رقم الرخصة / القرار المساحي</label>
              <input
                type="text"
                value={formData.licenseNumber || formData.documentNumber || ''}
                onChange={(e) => {
                  handleChange('licenseNumber', e.target.value);
                  handleChange('documentNumber', e.target.value);
                }}
                className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-lg p-2 text-xs text-[#F8F9FF] focus:border-[#F59E0B] focus:outline-none font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#B0B8D4] mb-1">مساحة الأرض الإجمالية (م²)</label>
              <input
                type="number"
                step="0.01"
                value={formData.totalArea || ''}
                onChange={(e) => handleChange('totalArea', Number(e.target.value))}
                className="w-full bg-[#0A0F1C] border border-[#1E293B] rounded-lg p-2 text-xs text-[#F59E0B] font-mono font-bold focus:border-[#F59E0B] focus:outline-none"
              />
            </div>
          </div>

          {/* Boundaries & Street Widths */}
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-bold text-[#F8F9FF] flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>أبعاد الأضلاع والشوارع المحيطة:</span>
            </h4>

            {/* North */}
            <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B] grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs items-center">
              <span className="font-bold text-[#3B82F6]">الحد الشمالي:</span>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">الطول (متر)</label>
                <input
                  type="number"
                  value={formData.boundaries.north.length}
                  onChange={(e) => handleBoundaryChange('north', 'length', Number(e.target.value))}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">نوع الحد</label>
                <select
                  value={formData.boundaries.north.boundaryType}
                  onChange={(e) => handleBoundaryChange('north', 'boundaryType', e.target.value)}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] text-xs focus:border-[#F59E0B] focus:outline-none"
                >
                  <option value="street">شارع</option>
                  <option value="neighbor">جار</option>
                  <option value="public_park">حديقة</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">عرض الشارع (م)</label>
                <input
                  type="number"
                  value={formData.boundaries.north.streetWidth || 15}
                  onChange={(e) => handleBoundaryChange('north', 'streetWidth', Number(e.target.value))}
                  disabled={formData.boundaries.north.boundaryType !== 'street'}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs disabled:opacity-40 focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>

            {/* South */}
            <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B] grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs items-center">
              <span className="font-bold text-[#3B82F6]">الحد الجنوبي:</span>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">الطول (متر)</label>
                <input
                  type="number"
                  value={formData.boundaries.south.length}
                  onChange={(e) => handleBoundaryChange('south', 'length', Number(e.target.value))}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">نوع الحد</label>
                <select
                  value={formData.boundaries.south.boundaryType}
                  onChange={(e) => handleBoundaryChange('south', 'boundaryType', e.target.value)}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] text-xs focus:border-[#F59E0B] focus:outline-none"
                >
                  <option value="neighbor">جار</option>
                  <option value="street">شارع</option>
                  <option value="public_park">حديقة</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">عرض الشارع (م)</label>
                <input
                  type="number"
                  value={formData.boundaries.south.streetWidth || 0}
                  onChange={(e) => handleBoundaryChange('south', 'streetWidth', Number(e.target.value))}
                  disabled={formData.boundaries.south.boundaryType !== 'street'}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs disabled:opacity-40 focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>

            {/* East */}
            <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B] grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs items-center">
              <span className="font-bold text-[#3B82F6]">الحد الشرقي:</span>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">الطول (متر)</label>
                <input
                  type="number"
                  value={formData.boundaries.east.length}
                  onChange={(e) => handleBoundaryChange('east', 'length', Number(e.target.value))}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">نوع الحد</label>
                <select
                  value={formData.boundaries.east.boundaryType}
                  onChange={(e) => handleBoundaryChange('east', 'boundaryType', e.target.value)}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] text-xs focus:border-[#F59E0B] focus:outline-none"
                >
                  <option value="neighbor">جار</option>
                  <option value="street">شارع</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">عرض الشارع (م)</label>
                <input
                  type="number"
                  value={formData.boundaries.east.streetWidth || 0}
                  onChange={(e) => handleBoundaryChange('east', 'streetWidth', Number(e.target.value))}
                  disabled={formData.boundaries.east.boundaryType !== 'street'}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs disabled:opacity-40 focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>

            {/* West */}
            <div className="p-3 rounded-xl bg-[#0A0F1C] border border-[#1E293B] grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs items-center">
              <span className="font-bold text-[#3B82F6]">الحد الغربي:</span>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">الطول (متر)</label>
                <input
                  type="number"
                  value={formData.boundaries.west.length}
                  onChange={(e) => handleBoundaryChange('west', 'length', Number(e.target.value))}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">نوع الحد</label>
                <select
                  value={formData.boundaries.west.boundaryType}
                  onChange={(e) => handleBoundaryChange('west', 'boundaryType', e.target.value)}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] text-xs focus:border-[#F59E0B] focus:outline-none"
                >
                  <option value="neighbor">جار</option>
                  <option value="street">شارع</option>
                  <option value="public_park">حديقة</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-[#B0B8D4] block">عرض الشارع (م)</label>
                <input
                  type="number"
                  value={formData.boundaries.west.streetWidth || 0}
                  onChange={(e) => handleBoundaryChange('west', 'streetWidth', Number(e.target.value))}
                  disabled={formData.boundaries.west.boundaryType !== 'street'}
                  className="w-full bg-[#131A2A] border border-[#1E293B] rounded p-1 text-[#F8F9FF] font-mono text-xs disabled:opacity-40 focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
            </div>

          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#1E293B]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#0A0F1C] hover:bg-[#1E293B] text-[#B0B8D4] border border-[#1E293B] text-xs font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D98A00] text-slate-950 text-xs font-bold shadow-md shadow-[#F59E0B]/20 flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>حفظ وتوليد المخططات المتطابقة</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
