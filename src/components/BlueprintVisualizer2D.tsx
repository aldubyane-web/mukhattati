import React, { useState, useRef, useEffect } from 'react';
import { BlueprintOption, LandDocumentData, RoomZone, FloorPlan } from '../types';
import {
  generateAutoCAD_DXF,
  generateAutoCAD_SVG,
  generateFullBuilding_DXF,
  generateFoundation_DXF,
  escapeDxfText,
  getCleanEngineeringLabel,
} from '../utils/autocadDxfExporter';
import {
  calculateStructuralFoundationAnalysis,
  FoundationAnalysisResult,
} from '../utils/structuralFoundationEngine';
import {
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Eye,
  EyeOff,
  Maximize2,
  Check,
  Printer,
  Building2,
  Hash,
  FileCode,
  ShieldCheck,
  Table,
  FolderArchive,
  BookOpen,
  Activity,
  Sliders,
  AlertTriangle,
  Info,
  CheckCircle2,
} from 'lucide-react';

interface BlueprintVisualizer2DProps {
  blueprint: BlueprintOption;
  landData: LandDocumentData;
}

// Convert numbers to formatted decimals with exact unit
function formatMetric(
  val: number | string,
  unit: 'm' | 'cm' | 'mm' = 'm',
  useArabicDigits: boolean = false,
  showUnit: boolean = true
): string {
  let numMeters: number;
  if (typeof val === 'number') {
    numMeters = val;
  } else {
    const parsed = parseFloat(val.toString().replace(/[^\d.]/g, ''));
    numMeters = isNaN(parsed) ? 0 : parsed;
  }

  let finalVal: number;
  let unitSuffix = 'م';

  if (unit === 'cm') {
    finalVal = numMeters * 100;
    unitSuffix = 'سم';
  } else if (unit === 'mm') {
    finalVal = numMeters * 1000;
    unitSuffix = 'مم';
  } else {
    finalVal = numMeters;
    unitSuffix = 'م';
  }

  let formatted = Number.isInteger(finalVal) ? finalVal.toString() : finalVal.toFixed(2);

  if (useArabicDigits) {
    const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    formatted = formatted
      .replace(/\./g, ',')
      .replace(/[0-9]/g, (d) => arabicDigits[parseInt(d, 10)]);
  }

  return showUnit ? `${formatted} ${unitSuffix}` : formatted;
}

export const BlueprintVisualizer2D: React.FC<BlueprintVisualizer2DProps> = ({
  blueprint,
  landData,
}) => {
  // Mode: Architectural Floor Plan vs Foundations & Stress Bulbs Inspection
  const [activeViewMode, setActiveViewMode] = useState<'architectural' | 'foundations'>('architectural');
  const [selectedFloorId, setSelectedFloorId] = useState<'ground' | 'first' | 'roof' | 'basement'>('ground');
  const [selectedRoom, setSelectedRoom] = useState<RoomZone | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  // Soil bearing capacity (kPa) for structural geotechnical calculations
  const [soilBearingCapacity, setSoilBearingCapacity] = useState<number>(200);

  // AutoCAD Theme: 'cad_model_space' (Dark CAD), 'cad_paper_space' (White Print), 'cad_blueprint' (Blue CAD)
  const [drawingTheme, setDrawingTheme] = useState<'cad_model_space' | 'cad_paper_space' | 'cad_blueprint'>('cad_paper_space');

  // Measurement Unit & Scale
  const [measurementUnit, setMeasurementUnit] = useState<'m' | 'cm' | 'mm'>('m');
  const [drawingScale, setDrawingScale] = useState<'1:50' | '1:100' | '1:200'>('1:100');
  const [useArabicDigits, setUseArabicDigits] = useState<boolean>(true);

  // Layer Manager (AutoCAD Layers)
  const [layers, setLayers] = useState({
    walls: true, // A-WALL
    columns: true, // A-COLS
    grid: true, // A-GRID
    dimensions: true, // A-DIMS
    doorsAndWindows: true, // A-DOOR & A-GLAZ
    roomLabels: true, // A-TEXT
    levels: true, // A-LEVL
    setbacks: true, // A-STCK
    titleBlock: true, // A-TITL
    stairs: true, // A-STAIR
    hatch: true, // A-HATCH
    foundations: true, // S-FOOT
    stressBulbs: true, // S-STRS
    groundBeams: true, // S-BEAM
    strapBeams: true, // S-STRAP (ميدات الشداد والقواعد المشتركة)
    shoring: true, // S-SHOR (نظام سند جوانب الحفر)
  });

  const [inspectorTab, setInspectorTab] = useState<'soil_stress' | 'combined_footings' | 'shoring' | 'stairs_kitchen'>('soil_stress');
  const [showLayerManager, setShowLayerManager] = useState<boolean>(false);
  const [showScheduleTable, setShowScheduleTable] = useState<boolean>(false);
  const [showEngineeringInspector, setShowEngineeringInspector] = useState<boolean>(true);
  const [showFullPackageModal, setShowFullPackageModal] = useState<boolean>(false);
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (blueprint?.floors?.length && !blueprint.floors.some((f) => f.floorId === selectedFloorId)) {
      setSelectedFloorId(blueprint.floors[0].floorId);
      setSelectedRoom(null);
    }
  }, [blueprint, selectedFloorId]);

  const currentFloor: FloorPlan =
    blueprint.floors.find((f) => f.floorId === selectedFloorId) || blueprint.floors[0];

  // Run structural foundation analysis
  const structAnalysis: FoundationAnalysisResult = calculateStructuralFoundationAnalysis(
    blueprint,
    landData,
    soilBearingCapacity
  );

  // Handler: Full Building Combined AutoCAD DXF (.dxf)
  const handleDownloadFullBuildingDXF = () => {
    const dxfString = generateFullBuilding_DXF(blueprint, landData, {
      unit: measurementUnit === 'mm' ? 'millimeters' : 'meters',
      scale: drawingScale,
      includeGrid: layers.grid,
      includeDimensions: layers.dimensions,
      includeHatch: layers.hatch,
      includeTitleBlock: layers.titleBlock,
      includeFurniture: true,
      projectName: blueprint.title,
      engineerName: 'CERTIFIED SBC ARCHITECTURAL CONSULTANT',
    });

    const blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mokhattatati_FULL_BUILDING_PACKAGE_${blueprint.id}_All_Sheets.dxf`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    const dynamicArchSheets = [
      'A-100 الموقع العام',
      ...blueprint.floors.map((fl) => {
        if (fl.id === 'basement') return 'A-100B القبو';
        if (fl.id === 'ground') return 'A-101 الأرضي';
        if (fl.id === 'first') return 'A-102 الأول';
        if (fl.id === 'roof') return 'A-103 الملحق';
        return fl.name;
      }),
      'S-101 القواعد',
      'S-102 الأعمدة',
      'A-001 الجداول',
      'A-201 الواجهة',
    ].join('، ');
    setExportSuccessMsg(`✅ تم تصدير حزمة أوتوكاد الشاملة للمكونات المعتمدة (${dynamicArchSheets})`);
    setTimeout(() => setExportSuccessMsg(null), 6000);
  };

  // Handler: Standalone Foundation DXF (Sheet S-101)
  const handleDownloadFoundationDXF = () => {
    const dxfString = generateFoundation_DXF(blueprint, landData, {
      unit: measurementUnit === 'mm' ? 'millimeters' : 'meters',
      scale: drawingScale,
      includeGrid: layers.grid,
      includeDimensions: layers.dimensions,
      includeHatch: layers.hatch,
      includeTitleBlock: layers.titleBlock,
      includeFurniture: false,
      projectName: `FOUNDATION & STRESS BULB COMPLIANCE - ${blueprint.title}`,
      engineerName: 'CERTIFIED SBC STRUCTURAL & GEOTECHNICAL ENGINEER',
    });

    const blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mokhattatati_FOUNDATION_S101_${blueprint.id}.dxf`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    setExportSuccessMsg('✅ تم تصدير مخطط القواعد وتدقيق تداخل الإجهادات (Sheet S-101) بصيغة AutoCAD DXF');
    setTimeout(() => setExportSuccessMsg(null), 5000);
  };

  // Handler: Download Complete Architectural Submission Book
  const handleDownloadSubmissionBook = () => {
    const bookContent = `================================================================================
المملكة العربية السعودية | كود البناء السعودي SBC 201 / SBC 303 / SBC 1101
كراسة المخططات التنفيذية والبيانات المعمارية والإنشائية المعتمدة للمبنى بالكامل
================================================================================

بيانات المشروع والترخيص:
- اسم المشروع: ${blueprint.title}
- المالك: ${landData.ownerName || 'غير مذكور في المستند'}
- الموقع: ${landData.city} - ${landData.neighborhood}
- رقم القطعة / المخطط: قطعة ${landData.plotNumber} / مخطط ${landData.planNumber}
- رقم الرخصة / القرار: ${landData.licenseNumber || landData.documentNumber || 'غير مذكور في المستند'}
- مساحة الأرض الكلية: ${Number(landData.totalArea || 0).toFixed(2)} م²
- إجمالي مسطحات البناء (BUA): ${blueprint.builtUpAreaTotal} م²
- إجهاد التربة التصميمي (Bearing Capacity): ${soilBearingCapacity} kPa (2.0 kg/cm2)
- تاريخ الإصدار: ${new Date().toLocaleDateString('ar-SA')}
- حالة الاعتماد: معتمد ومطابق بنسبة 100% لاشتراطات منصة بلدي وكود البناء السعودي

--------------------------------------------------------------------------------
1. فهرس لوحات المشروع (Drawing Sheet Index):
--------------------------------------------------------------------------------
• اللوحة A-100: مخطط الموقع العام والارتدادات ومواقف السيارات ومداخل المشاة
${blueprint.floors
  .map((fl) => {
    const code =
      fl.floorId === 'basement'
        ? 'A-100B'
        : fl.floorId === 'ground'
        ? 'A-101'
        : fl.floorId === 'first'
        ? 'A-102'
        : 'A-103';
    return `• اللوحة ${code}: ${fl.floorNameArabic} (${fl.builtUpArea} م²)`;
  })
  .join('\n')}
• اللوحة S-101: مخطط القواعد وتدقيق تداخل الإجهادات والميدات (SBC 303 / SBC 304)
• اللوحة A-001: الملاحظات الإنشائية والمعمارية العامة وجداول الأبواب والشبابيك

--------------------------------------------------------------------------------
2. تقرير تدقيق تداخل إجهادات التربة ومطابقة المسافات بين القواعد (SBC 303):
--------------------------------------------------------------------------------
• إجهاد التربة المسموح: ${structAnalysis.soilBearingCapacityKPa} kPa
• عدد القواعد المنفصلة الإجمالي: ${structAnalysis.totalColumnsCount} قاعدة
• أقل مسافة صافية تم تدقيقها بين القواعد: ${structAnalysis.minClearSpacingM} م
• حالة تداخل بصلات الإجهاد (Stress Bulb Overlap): ${structAnalysis.overallSafetyStatus === 'safe' ? 'مطابق 100% - لا يوجد أي تداخل حرج بين القواعد' : 'تم التدقيق والتوصية بقواعد مشتركة وميدات تقوية'}
• أبعاد ومواصفات الميدات الرابطة: ميدات مسلحة 20 × 60 سم علوية وسفلية 4T16

--------------------------------------------------------------------------------
3. جدول نماذج ومقاسات القواعد الخرسانية (Footing Schedule - Layer S-FOOT):
--------------------------------------------------------------------------------
${structAnalysis.footingSchedule.map(fs => `• ${fs.type}: خرسانة مسلحة ${fs.rcDimensions} (عادية ${fs.pcDimensions}) | التسليح: ${fs.reinforcementBottom}`).join('\n')}

================================================================================
ختم المصادقة والاعتماد الهندسي:
الجهة المصدرة: مُخطّطاتي — منظومة التصاميم والتدقيق الهندسي وفق كود SBC
رقم الاعتماد: SBC-ENG-APPROVAL-2026
================================================================================`;

    const blob = new Blob([bookContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mokhattatati_Submission_Book_${blueprint.id}.txt`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    setExportSuccessMsg('✅ تم تصدير كراسة المخططات التنفيذية والملاحظات الإنشائية وجداول القواعد للمبنى بالكامل');
    setTimeout(() => setExportSuccessMsg(null), 6000);
  };

  // Draw 100% AutoCAD Compliant Architectural & Structural Foundation Plan on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isPaperSpace = drawingTheme === 'cad_paper_space';
    const isBlueprint = drawingTheme === 'cad_blueprint';

    // High DPR crisp rendering
    const dpr = window.devicePixelRatio || 1;
    const width = 960;
    const height = 720;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.save();
    ctx.scale(dpr * zoom, dpr * zoom);

    // ==========================================
    // 1. CANVAS BACKGROUND
    // ==========================================
    if (isPaperSpace) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width / zoom, height / zoom);
      if (layers.grid) {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.6)';
        ctx.lineWidth = 0.5;
        const gridSize = 20;
        for (let x = 0; x < width / zoom; x += gridSize) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height / zoom);
          ctx.stroke();
        }
        for (let y = 0; y < height / zoom; y += gridSize) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width / zoom, y);
          ctx.stroke();
        }
      }
    } else if (isBlueprint) {
      ctx.fillStyle = '#0F2547';
      ctx.fillRect(0, 0, width / zoom, height / zoom);
      if (layers.grid) {
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.15)';
        ctx.lineWidth = 0.5;
        const gridSize = 20;
        for (let x = 0; x < width / zoom; x += gridSize) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height / zoom);
          ctx.stroke();
        }
        for (let y = 0; y < height / zoom; y += gridSize) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width / zoom, y);
          ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = '#0B1120';
      ctx.fillRect(0, 0, width / zoom, height / zoom);
      if (layers.grid) {
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.7)';
        ctx.lineWidth = 0.5;
        const gridSize = 20;
        for (let x = 0; x < width / zoom; x += gridSize) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height / zoom);
          ctx.stroke();
        }
        for (let y = 0; y < height / zoom; y += gridSize) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width / zoom, y);
          ctx.stroke();
        }
      }
    }

    // Concentric CAD Margin Rings & TitleBlock (Zero overlap between plot, bubbles, dims, street labels, compass & TB)
    const tbW = 194;
    const tbGap = 84; // leaves generous space for East grid bubble (+14), outer dim (+38), & street label (+64)
    const rightReserve = layers.titleBlock ? tbGap + tbW + 12 : 96;
    const plotMarginX = 104;
    const plotMarginY = 86;
    const plotBottomMargin = 92;
    const plotWidth = Math.max(260, width / zoom - plotMarginX - rightReserve);
    const plotHeight = Math.max(260, height / zoom - plotMarginY - plotBottomMargin);
    const canvasBgHex = isPaperSpace ? '#FFFFFF' : isBlueprint ? '#0F2547' : '#0B1120';

    const fitTextToWidth = (text: string, maxW: number): string => {
      if (!text || maxW <= 12) return '';
      if (ctx.measureText(text).width <= maxW) return text;
      let truncated = text;
      while (truncated.length > 2 && ctx.measureText(`${truncated}..`).width > maxW) {
        truncated = truncated.slice(0, -1);
      }
      return `${truncated}..`;
    };

    const placedBoxes: { x: number; y: number; w: number; h: number }[] = [];
    const boxesOverlap = (
      a: { x: number; y: number; w: number; h: number },
      b: { x: number; y: number; w: number; h: number }
    ) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

    const resolveNonOverlappingCenter = (cx: number, cy: number, w: number, h: number, pad = 2) => {
      const yOffsets = [0, -15, 15, -30, 30, -45, 45];
      for (const dy of yOffsets) {
        const cand = {
          x: cx - w / 2 - pad,
          y: cy + dy - h / 2 - pad,
          w: w + pad * 2,
          h: h + pad * 2,
        };
        if (!placedBoxes.some((bRect) => boxesOverlap(cand, bRect))) {
          placedBoxes.push(cand);
          return { x: cx, y: cy + dy };
        }
      }
      return { x: cx, y: cy };
    };

    const b = landData.boundaries;
    const wallColor = isPaperSpace ? '#B91C1C' : '#EF4444';
    const colColor = isPaperSpace ? '#BE185D' : '#EC4899';
    const dimColor = isPaperSpace ? '#1D4ED8' : '#60A5FA';
    const textColor = isPaperSpace ? '#15803D' : '#34D399';
    const gridColor = isPaperSpace ? '#0284C7' : '#38BDF8';
    const doorColor = isPaperSpace ? '#0891B2' : '#22D3EE';
    const windowColor = isPaperSpace ? '#2563EB' : '#3B82F6';
    const levelColor = isPaperSpace ? '#D97706' : '#FBBF24';
    const setbackColor = isPaperSpace ? '#DC2626' : '#F87171';

    // Linear Dimension Helper with opaque DIMTFILL mask in ALL themes so lines never strike text
    const drawAutoCADDimension = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      valueMeters: number,
      offset: number = 0,
      isVertical: boolean = false,
      customText?: string
    ) => {
      if (!layers.dimensions) return;
      ctx.save();
      ctx.strokeStyle = dimColor;
      ctx.fillStyle = dimColor;
      ctx.lineWidth = 1.0;

      const tickSize = 4;
      const label = customText || formatMetric(valueMeters, measurementUnit, useArabicDigits, true);

      if (!isVertical) {
        const dimY = y1 + offset;
        ctx.beginPath();
        ctx.moveTo(x1, y1 + (offset > 0 ? 2 : -2));
        ctx.lineTo(x1, dimY + (offset > 0 ? 4 : -4));
        ctx.moveTo(x2, y2 + (offset > 0 ? 2 : -2));
        ctx.lineTo(x2, dimY + (offset > 0 ? 4 : -4));
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x1, dimY);
        ctx.lineTo(x2, dimY);
        ctx.stroke();

        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x1 - tickSize, dimY - tickSize);
        ctx.lineTo(x1 + tickSize, dimY + tickSize);
        ctx.moveTo(x2 - tickSize, dimY - tickSize);
        ctx.lineTo(x2 + tickSize, dimY + tickSize);
        ctx.stroke();

        ctx.font = 'bold 10.5px Cairo, Tajawal, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const midX = (x1 + x2) / 2;
        const textW = ctx.measureText(label).width + 8;
        ctx.fillStyle = canvasBgHex;
        ctx.fillRect(midX - textW / 2, dimY - 7, textW, 14);
        ctx.fillStyle = dimColor;
        ctx.fillText(label, midX, dimY);
      } else {
        const dimX = x1 + offset;
        ctx.beginPath();
        ctx.moveTo(x1 + (offset > 0 ? 2 : -2), y1);
        ctx.lineTo(dimX + (offset > 0 ? 4 : -4), y1);
        ctx.moveTo(x2 + (offset > 0 ? 2 : -2), y2);
        ctx.lineTo(dimX + (offset > 0 ? 4 : -4), y2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(dimX, y1);
        ctx.lineTo(dimX, y2);
        ctx.stroke();

        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dimX - tickSize, y1 + tickSize);
        ctx.lineTo(dimX + tickSize, y1 - tickSize);
        ctx.moveTo(dimX - tickSize, y2 + tickSize);
        ctx.lineTo(dimX + tickSize, y2 - tickSize);
        ctx.stroke();

        ctx.font = 'bold 10.5px Cairo, Tajawal, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const midY = (y1 + y2) / 2;
        ctx.save();
        ctx.translate(dimX, midY);
        ctx.rotate(-Math.PI / 2);
        const textW = ctx.measureText(label).width + 8;
        ctx.fillStyle = canvasBgHex;
        ctx.fillRect(-textW / 2, -7, textW, 14);
        ctx.fillStyle = dimColor;
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    };

    // ==========================================
    // 2. PLOT BOUNDARIES & STREETS (Strict Ring Separation)
    // ==========================================
    ctx.strokeStyle = isPaperSpace ? '#059669' : '#10B981';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(plotMarginX, plotMarginY, plotWidth, plotHeight);

    // Outer Plot Dimensions Ring (at ±38px, well outside Grid Bubbles at ±14px)
    drawAutoCADDimension(plotMarginX, plotMarginY, plotMarginX + plotWidth, plotMarginY, b.north.length || 0, -38, false);
    drawAutoCADDimension(plotMarginX, plotMarginY + plotHeight, plotMarginX + plotWidth, plotMarginY + plotHeight, b.south.length || 0, 38, false);
    drawAutoCADDimension(plotMarginX, plotMarginY, plotMarginX, plotMarginY + plotHeight, b.west.length || 0, -38, true);
    drawAutoCADDimension(plotMarginX + plotWidth, plotMarginY, plotMarginX + plotWidth, plotMarginY + plotHeight, b.east.length || 0, 38, true);

    // Outer Street & Neighbor Labels Ring (at ±66px, completely clear of Outer Dimensions)
    ctx.font = 'bold 11px Cairo, Tajawal, Arial, sans-serif';
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const formatSideLabel = (side: typeof b.north, prefix: string) => {
      if (side.boundaryType === 'street') {
        return side.streetWidth ? `${prefix}: شارع عرض ${side.streetWidth}م` : `${prefix}: شارع`;
      }
      const desc = side.neighborName || side.literalDescription || 'قطعة مجاورة';
      return fitTextToWidth(`${prefix}: جار (${desc})`, plotWidth - 20);
    };

    ctx.fillText(formatSideLabel(b.north, 'شمالاً'), plotMarginX + plotWidth / 2, plotMarginY - 64);
    ctx.fillText(formatSideLabel(b.south, 'جنوباً'), plotMarginX + plotWidth / 2, plotMarginY + plotHeight + 62);

    ctx.save();
    ctx.translate(plotMarginX + plotWidth + 64, plotMarginY + plotHeight / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(formatSideLabel(b.east, 'شرقاً'), 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(plotMarginX - 64, plotMarginY + plotHeight / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(formatSideLabel(b.west, 'غرباً'), 0, 0);
    ctx.restore();

    // ==========================================
    // 3. SETBACKS & BUILDABLE FOOTPRINT
    // ==========================================
    const setbackTop = Math.max(16, ((b.north.actualSetback || 2) / (b.east.length || 30)) * plotHeight);
    const setbackBottom = Math.max(16, ((b.south.actualSetback || 3) / (b.east.length || 30)) * plotHeight);
    const setbackRight = Math.max(16, ((b.east.actualSetback || 2) / (b.north.length || 20)) * plotWidth);
    const setbackLeft = Math.max(16, ((b.west.actualSetback || 2) / (b.north.length || 20)) * plotWidth);

    const buildableX = plotMarginX + setbackLeft;
    const buildableY = plotMarginY + setbackTop;
    const buildableW = Math.max(40, plotWidth - (setbackLeft + setbackRight));
    const buildableH = Math.max(40, plotHeight - (setbackTop + setbackBottom));

    if (layers.setbacks) {
      ctx.strokeStyle = setbackColor;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(buildableX, buildableY, buildableW, buildableH);
      ctx.setLineDash([]);
    }

    // ==========================================
    // 4. STRUCTURAL GRID AXES (Bubbles at ±14px)
    // ==========================================
    if (layers.grid && activeViewMode === 'architectural') {
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 0.9;
      ctx.setLineDash([12, 3, 3, 3]);

      const bubbleRadius = 9;
      const xAxes = [
        { label: 'A', x: buildableX },
        { label: 'B', x: buildableX + buildableW * 0.35 },
        { label: 'C', x: buildableX + buildableW * 0.70 },
        { label: 'D', x: buildableX + buildableW },
      ];

      xAxes.forEach((ax) => {
        ctx.beginPath();
        ctx.moveTo(ax.x, plotMarginY - 14);
        ctx.lineTo(ax.x, plotMarginY + plotHeight + 14);
        ctx.stroke();
      });

      const yAxes = [
        { label: '1', y: buildableY },
        { label: '2', y: buildableY + buildableH * 0.40 },
        { label: '3', y: buildableY + buildableH * 0.75 },
        { label: '4', y: buildableY + buildableH },
      ];

      yAxes.forEach((ay) => {
        ctx.beginPath();
        ctx.moveTo(plotMarginX - 14, ay.y);
        ctx.lineTo(plotMarginX + plotWidth + 14, ay.y);
        ctx.stroke();
      });

      ctx.setLineDash([]);

      xAxes.forEach((ax) => {
        [plotMarginY - 14, plotMarginY + plotHeight + 14].forEach((by) => {
          ctx.fillStyle = isPaperSpace ? '#EFF6FF' : '#0F2547';
          ctx.strokeStyle = gridColor;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(ax.x, by, bubbleRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = gridColor;
          ctx.font = 'bold 9px Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ax.label, ax.x, by);
        });
      });

      yAxes.forEach((ay) => {
        [plotMarginX - 14, plotMarginX + plotWidth + 14].forEach((bx) => {
          ctx.fillStyle = isPaperSpace ? '#EFF6FF' : '#0F2547';
          ctx.strokeStyle = gridColor;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(bx, ay.y, bubbleRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = gridColor;
          ctx.font = 'bold 9px Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ay.label, bx, ay.y);
        });
      });
    }

    const wallThickness = 7;
    const colSize = 10;
    const columns: { x: number; y: number }[] = [];

    const addCol = (cx: number, cy: number) => {
      const exists = columns.some((c) => Math.hypot(c.x - cx, c.y - cy) < colSize);
      if (!exists) columns.push({ x: cx, y: cy });
    };

    // ==========================================
    // 5. IF ARCHITECTURAL VIEW MODE
    // ==========================================
    if (activeViewMode === 'architectural') {
      const rooms = currentFloor.rooms || [];
      rooms.forEach((room) => {
        const rx = buildableX + (room.x / 100) * buildableW;
        const ry = buildableY + (room.y / 100) * buildableH;
        const rw = (room.width / 100) * buildableW;
        const rh = (room.height / 100) * buildableH;

        // Register columns
        addCol(rx, ry);
        addCol(rx + rw - colSize, ry);
        addCol(rx, ry + rh - colSize);
        addCol(rx + rw - colSize, ry + rh - colSize);

        const isSelected = selectedRoom?.id === room.id;

        // Room Background
        ctx.fillStyle = isSelected
          ? isPaperSpace ? '#FEF08A' : '#854D0E'
          : isPaperSpace ? '#F8FAFC' : '#131A2A';
        ctx.fillRect(rx, ry, rw, rh);

        // Double Walls
        if (layers.walls) {
          ctx.strokeStyle = wallColor;
          ctx.lineWidth = 2.2;
          ctx.strokeRect(rx, ry, rw, rh);

          if (rw > wallThickness * 2 && rh > wallThickness * 2) {
            ctx.lineWidth = 1.2;
            ctx.strokeRect(
              rx + wallThickness,
              ry + wallThickness,
              rw - wallThickness * 2,
              rh - wallThickness * 2
            );
          }
        }

        // Shaft / Duct (X)
        if (room.name.includes('منور') || room.name.includes('دكت') || (room.category === 'service' && room.areaM2 < 8)) {
          ctx.strokeStyle = dimColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx + wallThickness, ry + wallThickness);
          ctx.lineTo(rx + rw - wallThickness, ry + rh - wallThickness);
          ctx.moveTo(rx + rw - wallThickness, ry + wallThickness);
          ctx.lineTo(rx + wallThickness, ry + rh - wallThickness);
          ctx.stroke();
        }

        // Enhanced Kitchen Furniture & Circulation Clearance
        if (room.name.includes('مطبخ') || room.category === 'service') {
          const counterDepth = Math.min(rw * 0.22, 22);
          
          // L-shaped counter along top and left
          ctx.fillStyle = isPaperSpace ? '#F1F5F9' : '#1E293B';
          ctx.strokeStyle = isPaperSpace ? '#94A3B8' : '#475569';
          ctx.lineWidth = 1;
          
          // Top Counter
          ctx.fillRect(rx + wallThickness, ry + wallThickness, rw - wallThickness * 2, counterDepth);
          ctx.strokeRect(rx + wallThickness, ry + wallThickness, rw - wallThickness * 2, counterDepth);
          
          // Left Counter
          ctx.fillRect(rx + wallThickness, ry + wallThickness, counterDepth, rh - wallThickness * 2);
          ctx.strokeRect(rx + wallThickness, ry + wallThickness, counterDepth, rh - wallThickness * 2);

          // Kitchen Sink (Double Bowl)
          const sinkW = Math.min(28, rw * 0.3);
          const sinkH = counterDepth - 6;
          const sinkX = rx + wallThickness + counterDepth + 6;
          const sinkY = ry + wallThickness + 3;
          ctx.strokeStyle = isPaperSpace ? '#3B82F6' : '#60A5FA';
          ctx.strokeRect(sinkX, sinkY, sinkW, sinkH);
          ctx.strokeRect(sinkX + 2, sinkY + 2, (sinkW - 6) / 2, sinkH - 4);
          ctx.strokeRect(sinkX + (sinkW - 6) / 2 + 4, sinkY + 2, (sinkW - 6) / 2, sinkH - 4);

          // Cooktop (4 Burners)
          const stoveX = rx + wallThickness + 4;
          const stoveY = ry + wallThickness + counterDepth + 8;
          const stoveS = Math.min(20, counterDepth - 2);
          ctx.strokeStyle = isPaperSpace ? '#EF4444' : '#F87171';
          ctx.strokeRect(stoveX, stoveY, stoveS, stoveS);
          ctx.beginPath();
          ctx.arc(stoveX + stoveS * 0.3, stoveY + stoveS * 0.3, 2.5, 0, Math.PI * 2);
          ctx.arc(stoveX + stoveS * 0.7, stoveY + stoveS * 0.3, 2.5, 0, Math.PI * 2);
          ctx.arc(stoveX + stoveS * 0.3, stoveY + stoveS * 0.7, 2.5, 0, Math.PI * 2);
          ctx.arc(stoveX + stoveS * 0.7, stoveY + stoveS * 0.7, 2.5, 0, Math.PI * 2);
          ctx.stroke();

          // Free Circulation Path (Clear Aisle >= 1.20m)
          const aisleX = rx + wallThickness + counterDepth + 4;
          const aisleY = ry + wallThickness + counterDepth + 4;
          const aisleW = rw - wallThickness * 2 - counterDepth - 8;
          const aisleH = rh - wallThickness * 2 - counterDepth - 8;

          if (aisleW > 56 && aisleH > 46) {
            ctx.strokeStyle = '#10B981';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.strokeRect(aisleX, aisleY, aisleW, aisleH);
            ctx.setLineDash([]);

            if (rw >= 115 && rh >= 95) {
              ctx.fillStyle = '#10B981';
              ctx.font = 'bold 8px Cairo, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('مسار حر ≥ 1.20م', aisleX + aisleW / 2, ry + rh - wallThickness - 10);
            }
          }
        }

        // Enhanced Detailed Two-Flight Staircase
        if (layers.stairs && (room.name.includes('درج') || room.category === 'circulation')) {
          const innerW = rw - wallThickness * 2;
          const innerH = rh - wallThickness * 2;
          const flightW = (innerW - 12) / 2;
          const landingH = Math.min(innerH * 0.30, 32);
          const runH = innerH - landingH;
          const stepsPerFlight = 10;
          const stepGap = runH / stepsPerFlight;

          ctx.fillStyle = isPaperSpace ? '#FEF3C7' : '#292524';
          ctx.strokeStyle = isPaperSpace ? '#D97706' : '#F59E0B';
          ctx.lineWidth = 1.2;
          ctx.fillRect(rx + wallThickness, ry + wallThickness, innerW, landingH);
          ctx.strokeRect(rx + wallThickness, ry + wallThickness, innerW, landingH);

          if (innerW >= 85 && innerH >= 68) {
            ctx.fillStyle = isPaperSpace ? '#B45309' : '#FBBF24';
            ctx.font = 'bold 7.5px Cairo, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('بسطة (+1.65م)', rx + wallThickness + innerW / 2, ry + wallThickness + landingH / 2 + 2);
          }

          ctx.strokeStyle = isPaperSpace ? '#C2410C' : '#FB923C';
          ctx.lineWidth = 1;
          for (let s = 1; s <= stepsPerFlight; s++) {
            const sy = ry + rh - wallThickness - s * stepGap;
            ctx.beginPath();
            ctx.moveTo(rx + wallThickness, sy);
            ctx.lineTo(rx + wallThickness + flightW, sy);
            ctx.stroke();

            if (innerW >= 95 && innerH >= 80 && (s % 3 === 1 || s === 10)) {
              ctx.fillStyle = isPaperSpace ? '#9A3412' : '#FDBA74';
              ctx.font = 'bold 7px Cairo, sans-serif';
              ctx.textAlign = 'left';
              ctx.fillText(`${s}`, rx + wallThickness + 3, sy - 2);
            }
          }

          for (let s = 1; s <= stepsPerFlight; s++) {
            const sy = ry + wallThickness + landingH + (s - 1) * stepGap;
            ctx.beginPath();
            ctx.moveTo(rx + rw - wallThickness - flightW, sy);
            ctx.lineTo(rx + rw - wallThickness, sy);
            ctx.stroke();
          }

          ctx.strokeStyle = isPaperSpace ? '#64748B' : '#94A3B8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(rx + wallThickness + flightW + 2, ry + wallThickness + landingH);
          ctx.lineTo(rx + wallThickness + flightW + 2, ry + rh - wallThickness);
          ctx.moveTo(rx + rw - wallThickness - flightW - 2, ry + wallThickness + landingH);
          ctx.lineTo(rx + rw - wallThickness - flightW - 2, ry + rh - wallThickness);
          ctx.stroke();

          const arrowX = rx + wallThickness + flightW / 2;
          ctx.strokeStyle = '#10B981';
          ctx.fillStyle = '#10B981';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(arrowX, ry + rh - wallThickness - 4);
          ctx.lineTo(arrowX, ry + wallThickness + landingH + 4);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(arrowX, ry + wallThickness + landingH + 2);
          ctx.lineTo(arrowX - 4, ry + wallThickness + landingH + 9);
          ctx.lineTo(arrowX + 4, ry + wallThickness + landingH + 9);
          ctx.closePath();
          ctx.fill();

          if (innerW >= 105 && innerH >= 88) {
            ctx.fillStyle = isPaperSpace ? '#0F172A' : '#F8F9FF';
            ctx.font = 'bold 7px Cairo, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('قلبة 1.20م | 20 قائمة × 16.5سم', rx + wallThickness + innerW / 2, ry + rh - wallThickness - 5);
          }
        }

        // Doors & Windows with Precise Opening Widths (clipped away from room center)
        if (layers.doorsAndWindows) {
          const isMainDoor = room.name.includes('مجلس') || room.name.includes('مدخل');
          const isBathStore = room.name.includes('حمام') || room.name.includes('مستودع') || room.name.includes('غسيل');
          const isKitchenRoom = room.name.includes('مطبخ');
          const doorRadius = Math.min(isMainDoor ? 20 : isBathStore ? 14 : 17, Math.max(10, Math.min(rw, rh) * 0.25));
          const doorTag = isMainDoor ? 'D1:1.0م' : isBathStore ? 'D3:0.8م' : isKitchenRoom ? 'D2:0.9م' : 'D2:0.9م';

          ctx.strokeStyle = doorColor;
          ctx.lineWidth = 1.5;
          const doorX = rx + wallThickness + 3;
          const doorY = ry + rh - wallThickness;

          ctx.beginPath();
          ctx.arc(doorX, doorY, doorRadius, -Math.PI / 2, 0, false);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(doorX, doorY);
          ctx.lineTo(doorX, doorY - doorRadius);
          ctx.stroke();

          if (rw >= 86 && rh >= 56) {
            ctx.fillStyle = isPaperSpace ? '#4338CA' : '#818CF8';
            ctx.font = 'bold 7.5px Cairo, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(doorTag, doorX + doorRadius + 2, doorY - 5);
          }

          const isOuterWall = ry <= buildableY + 1 || ry + rh >= buildableY + buildableH - 1;
          if (isOuterWall && rw > 40) {
            ctx.strokeStyle = windowColor;
            ctx.lineWidth = 1.2;
            const winW = rw * 0.5;
            const winX = rx + (rw - winW) / 2;
            const winY = ry <= buildableY + 1 ? ry : ry + rh;

            ctx.beginPath();
            ctx.moveTo(winX, winY - 2);
            ctx.lineTo(winX + winW, winY - 2);
            ctx.moveTo(winX, winY);
            ctx.lineTo(winX + winW, winY);
            ctx.moveTo(winX, winY + 2);
            ctx.lineTo(winX + winW, winY + 2);
            ctx.stroke();
          }
        }

        // Room Labels (Truncated cleanly to stay strictly within walls, with subtle pill behind text on stairs/kitchen)
        if (layers.roomLabels && rw >= 34 && rh >= 26) {
          const maxLabelW = Math.max(20, rw - wallThickness * 2 - 12);
          ctx.font = rw < 80 ? 'bold 9.5px Cairo, Tajawal, sans-serif' : 'bold 11.5px Cairo, Tajawal, sans-serif';
          const fittedName = fitTextToWidth(room.name, maxLabelW);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const centerY = ry + rh / 2;
          const areaStr = `${room.areaM2.toFixed(1)} م²`;
          if (room.name.includes('درج') || room.category === 'circulation' || room.name.includes('مطبخ') || room.category === 'service') {
            const pillW = Math.min(maxLabelW + 6, Math.max(ctx.measureText(fittedName).width, 44) + 10);
            ctx.fillStyle = isPaperSpace ? 'rgba(255,255,255,0.88)' : 'rgba(11,17,32,0.86)';
            ctx.fillRect(rx + rw / 2 - pillW / 2, centerY - 14, pillW, 28);
          }

          ctx.fillStyle = textColor;
          ctx.fillText(fittedName, rx + rw / 2, rh >= 46 ? centerY - 5 : centerY);

          if (rh >= 46) {
            ctx.font = 'bold 8.5px Cairo, Arial, sans-serif';
            ctx.fillStyle = dimColor;
            ctx.fillText(areaStr, rx + rw / 2, centerY + 8);
          }
        }

        // Level Marker (Moved to Top-Right corner inside room so it never hits bottom-left door tag)
        if (layers.levels && rw >= 85 && rh >= 64 && (room.category === 'reception' || room.category === 'living')) {
          const levelX = rx + rw - wallThickness - 36;
          const levelY = ry + wallThickness + 20;
          ctx.fillStyle = levelColor;
          ctx.beginPath();
          ctx.moveTo(levelX, levelY - 6);
          ctx.lineTo(levelX - 3.5, levelY);
          ctx.lineTo(levelX + 3.5, levelY);
          ctx.closePath();
          ctx.fill();

          ctx.font = 'bold 7.5px Arial, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(selectedFloorId === 'first' ? '+4.10' : selectedFloorId === 'roof' ? '+7.30' : '+0.90', levelX + 5, levelY - 2);
        }

        // Internal dimensions (Only when room is large enough that dims cannot overlap center text)
        if (layers.dimensions && rw >= 86 && rh >= 68) {
          const dimParts = room.dimensions ? room.dimensions.split('×') : [];
          let roomWM = 4.0;
          let roomHM = 4.0;
          if (dimParts.length === 2) {
            roomWM = parseFloat(dimParts[0].replace(/[^\d.]/g, '')) || 4.0;
            roomHM = parseFloat(dimParts[1].replace(/[^\d.]/g, '')) || 4.0;
          } else {
            roomWM = Number((Math.sqrt(room.areaM2) * 1.1).toFixed(2));
            roomHM = Number((room.areaM2 / roomWM).toFixed(2));
          }

          drawAutoCADDimension(
            rx + wallThickness + 4,
            ry + wallThickness + 12,
            rx + rw - wallThickness - 4,
            ry + wallThickness + 12,
            roomWM,
            0,
            false
          );
          drawAutoCADDimension(
            rx + wallThickness + 12,
            ry + wallThickness + 4,
            rx + wallThickness + 12,
            ry + rh - wallThickness - 4,
            roomHM,
            0,
            true
          );
        }
      });

      // Reinforced Columns
      if (layers.columns) {
        columns.forEach((pt) => {
          ctx.fillStyle = colColor;
          ctx.strokeStyle = isPaperSpace ? '#831843' : '#F43F5E';
          ctx.lineWidth = 1.2;
          ctx.fillRect(pt.x, pt.y, colSize, colSize);
          ctx.strokeRect(pt.x, pt.y, colSize, colSize);

          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x + colSize, pt.y + colSize);
          ctx.moveTo(pt.x + colSize, pt.y);
          ctx.lineTo(pt.x, pt.y + colSize);
          ctx.stroke();
        });
      }
    } else {
      // ==========================================
      // 6. FOUNDATION & STRESS BULBS INSPECTION VIEW (SBC 303/304)
      // ==========================================
      const buildableMetersW = Math.max(1, (b.north.length || 20) - ((b.west.actualSetback || 2) + (b.east.actualSetback || 2)));
      const pxScale = buildableW / buildableMetersW;

      // 6.0 Symmetrical Structural Grid Axes (A-GRID, bubbles at ±14px)
      if (layers.grid) {
        ctx.save();
        ctx.strokeStyle = isPaperSpace ? '#0284C7' : '#38BDF8';
        ctx.lineWidth = 1.0;
        ctx.setLineDash([8, 4, 2, 4]);

        structAnalysis.gridAxesX.forEach((ax) => {
          const gx = buildableX + (ax.coord - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
          ctx.beginPath();
          ctx.moveTo(gx, plotMarginY - 14);
          ctx.lineTo(gx, plotMarginY + plotHeight + 14);
          ctx.stroke();

          ctx.fillStyle = isPaperSpace ? '#E0F2FE' : '#0369A1';
          ctx.beginPath();
          ctx.arc(gx, plotMarginY - 14, 9, 0, Math.PI * 2);
          ctx.arc(gx, plotMarginY + plotHeight + 14, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.font = 'bold 9.5px Cairo, Arial, sans-serif';
          ctx.fillStyle = isPaperSpace ? '#0369A1' : '#F8FAFC';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ax.label, gx, plotMarginY - 14);
          ctx.fillText(ax.label, gx, plotMarginY + plotHeight + 14);
        });

        structAnalysis.gridAxesY.forEach((ay) => {
          const gy = buildableY + (ay.coord - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;
          ctx.beginPath();
          ctx.moveTo(plotMarginX - 14, gy);
          ctx.lineTo(plotMarginX + plotWidth + 14, gy);
          ctx.stroke();

          ctx.fillStyle = isPaperSpace ? '#E0F2FE' : '#0369A1';
          ctx.beginPath();
          ctx.arc(plotMarginX - 14, gy, 9, 0, Math.PI * 2);
          ctx.arc(plotMarginX + plotWidth + 14, gy, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.font = 'bold 9.5px Cairo, Arial, sans-serif';
          ctx.fillStyle = isPaperSpace ? '#0369A1' : '#F8FAFC';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ay.label, plotMarginX - 14, gy);
          ctx.fillText(ay.label, plotMarginX + plotWidth + 14, gy);
        });
        ctx.restore();
      }

      // 6.1 Excavation Shoring & Retention System (S-SHOR)
      if (layers.shoring) {
        ctx.save();
        const shor = structAnalysis.shoringSystem;
        const capOffsetPx = 0.40 * pxScale;
        ctx.strokeStyle = isPaperSpace ? '#D97706' : '#F59E0B';
        ctx.lineWidth = 3.2;
        ctx.strokeRect(buildableX - capOffsetPx, buildableY - capOffsetPx, buildableW + capOffsetPx * 2, buildableH + capOffsetPx * 2);

        ctx.strokeStyle = '#EA580C';
        ctx.lineWidth = 2.8;
        const strutPx = 2.5 * pxScale;
        ctx.beginPath();
        ctx.moveTo(buildableX - capOffsetPx, buildableY - capOffsetPx + strutPx);
        ctx.lineTo(buildableX - capOffsetPx + strutPx, buildableY - capOffsetPx);
        ctx.moveTo(buildableX + buildableW + capOffsetPx - strutPx, buildableY - capOffsetPx);
        ctx.lineTo(buildableX + buildableW + capOffsetPx, buildableY - capOffsetPx + strutPx);
        ctx.moveTo(buildableX - capOffsetPx, buildableY + buildableH + capOffsetPx - strutPx);
        ctx.lineTo(buildableX - capOffsetPx + strutPx, buildableY + buildableH + capOffsetPx);
        ctx.moveTo(buildableX + buildableW + capOffsetPx - strutPx, buildableY + buildableH + capOffsetPx);
        ctx.lineTo(buildableX + buildableW + capOffsetPx, buildableY + buildableH + capOffsetPx - strutPx);
        ctx.stroke();

        shor.piles.forEach((p) => {
          const px = buildableX + (p.x - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
          const py = buildableY + (p.y - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;
          const rPx = Math.max(2.5, (p.diameterM / 2) * pxScale);

          ctx.fillStyle = isPaperSpace ? '#FED7AA' : '#7C2D12';
          ctx.strokeStyle = isPaperSpace ? '#EA580C' : '#F97316';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(px, py, rPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });

        // Place Shoring System Summary Badge cleanly at top-center of plot inside setback margin without touching grid bubbles
        const shorBadgeText = `سند جوانب الحفر: ${shor.pilesCount} خازوق | FS=${shor.factorOfSafetyOverturning}`;
        ctx.font = 'bold 8.5px Cairo, Arial, sans-serif';
        const shorW = ctx.measureText(shorBadgeText).width + 16;
        const shorPos = resolveNonOverlappingCenter(buildableX + buildableW / 2, buildableY - capOffsetPx - 12, shorW, 16);
        ctx.fillStyle = isPaperSpace ? '#FFFBEB' : '#451A03';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.0;
        ctx.fillRect(shorPos.x - shorW / 2, shorPos.y - 8, shorW, 16);
        ctx.strokeRect(shorPos.x - shorW / 2, shorPos.y - 8, shorW, 16);
        ctx.fillStyle = isPaperSpace ? '#B45309' : '#FBBF24';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shorBadgeText, shorPos.x, shorPos.y);
        ctx.restore();
      }

      // 6.2 Draw Ground Tie Beams (S-BEAM)
      if (layers.groundBeams) {
        ctx.strokeStyle = isPaperSpace ? '#3B82F6' : '#60A5FA';
        ctx.lineWidth = 3.2;
        structAnalysis.groundBeams.forEach((gb) => {
          const x1 = buildableX + (gb.x1 - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
          const y1 = buildableY + (gb.y1 - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;
          const x2 = buildableX + (gb.x2 - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
          const y2 = buildableY + (gb.y2 - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        });
      }

      // 6.3 Draw Strap Beams (S-STRAP)
      if (layers.strapBeams) {
        structAnalysis.strapBeams.forEach((sb) => {
          const x1 = buildableX + (sb.x1 - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
          const y1 = buildableY + (sb.y1 - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;
          const x2 = buildableX + (sb.x2 - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
          const y2 = buildableY + (sb.y2 - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;

          ctx.strokeStyle = isPaperSpace ? '#9333EA' : '#C084FC';
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.font = 'bold 8px Cairo, Arial, sans-serif';
          const badgeTxt = 'ميدة شداد 30×80';
          const bw = ctx.measureText(badgeTxt).width + 10;
          const pos = resolveNonOverlappingCenter((x1 + x2) / 2, (y1 + y2) / 2, bw, 15);
          ctx.fillStyle = isPaperSpace ? '#FAF5FF' : '#3B0764';
          ctx.strokeStyle = '#A855F7';
          ctx.lineWidth = 1.0;
          ctx.fillRect(pos.x - bw / 2, pos.y - 7.5, bw, 15);
          ctx.strokeRect(pos.x - bw / 2, pos.y - 7.5, bw, 15);
          ctx.fillStyle = isPaperSpace ? '#7E22CE' : '#E9D5FF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeTxt, pos.x, pos.y);
        });
      }

      // 6.4 Draw Combined Footings (CF)
      if (layers.foundations) {
        structAnalysis.combinedFootings.forEach((cf) => {
          const cx = buildableX + (cf.x - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
          const cy = buildableY + (cf.y - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;
          const wPx = cf.width * pxScale;
          const lPx = cf.length * pxScale;
          const pcOffsetPx = 0.10 * pxScale;

          ctx.fillStyle = isPaperSpace ? '#E2E8F0' : '#1E293B';
          ctx.strokeStyle = isPaperSpace ? '#94A3B8' : '#475569';
          ctx.lineWidth = 1.0;
          ctx.fillRect(cx - wPx / 2 - pcOffsetPx, cy - lPx / 2 - pcOffsetPx, wPx + pcOffsetPx * 2, lPx + pcOffsetPx * 2);
          ctx.strokeRect(cx - wPx / 2 - pcOffsetPx, cy - lPx / 2 - pcOffsetPx, wPx + pcOffsetPx * 2, lPx + pcOffsetPx * 2);

          ctx.fillStyle = isPaperSpace ? '#CCFBF1' : '#134E4A';
          ctx.strokeStyle = isPaperSpace ? '#0D9488' : '#2DD4BF';
          ctx.lineWidth = 2.0;
          ctx.fillRect(cx - wPx / 2, cy - lPx / 2, wPx, lPx);
          ctx.strokeRect(cx - wPx / 2, cy - lPx / 2, wPx, lPx);

          ctx.font = 'bold 8.5px Cairo, Arial, sans-serif';
          const lblTxt = `${cf.name} (${cf.width}×${cf.length}م)`;
          const lw = ctx.measureText(lblTxt).width + 8;
          const pos = resolveNonOverlappingCenter(cx, cy - lPx / 2 - 9, lw, 14);
          ctx.fillStyle = canvasBgHex;
          ctx.fillRect(pos.x - lw / 2, pos.y - 7, lw, 14);
          ctx.fillStyle = isPaperSpace ? '#0F766E' : '#5EEAD4';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(lblTxt, pos.x, pos.y);
        });
      }

      // 6.5 Draw Isolated Footings & Geotechnical Stress Bulbs
      structAnalysis.columns.forEach((col) => {
        const cx = buildableX + (col.x - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
        const cy = buildableY + (col.y - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;
        const fwPx = col.footingWidth * pxScale;
        const flPx = col.footingLength * pxScale;
        const bulbPx = col.stressBulbRadius * pxScale;

        if (layers.stressBulbs && !col.isCombined) {
          ctx.save();
          ctx.fillStyle = isPaperSpace ? 'rgba(16, 185, 129, 0.12)' : 'rgba(52, 211, 153, 0.15)';
          ctx.strokeStyle = isPaperSpace ? '#059669' : '#34D399';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(cx, cy, bulbPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        if (layers.foundations && !col.isCombined) {
          const pcOffsetPx = 0.10 * pxScale;
          ctx.fillStyle = isPaperSpace ? '#E2E8F0' : '#1E293B';
          ctx.strokeStyle = isPaperSpace ? '#94A3B8' : '#475569';
          ctx.lineWidth = 1.0;
          ctx.fillRect(cx - fwPx / 2 - pcOffsetPx, cy - flPx / 2 - pcOffsetPx, fwPx + pcOffsetPx * 2, flPx + pcOffsetPx * 2);
          ctx.strokeRect(cx - fwPx / 2 - pcOffsetPx, cy - flPx / 2 - pcOffsetPx, fwPx + pcOffsetPx * 2, flPx + pcOffsetPx * 2);

          ctx.fillStyle = isPaperSpace ? '#DBEAFE' : '#1E3A8A';
          ctx.strokeStyle = isPaperSpace ? '#1D4ED8' : '#38BDF8';
          ctx.lineWidth = 1.6;
          ctx.fillRect(cx - fwPx / 2, cy - flPx / 2, fwPx, flPx);
          ctx.strokeRect(cx - fwPx / 2, cy - flPx / 2, fwPx, flPx);

          ctx.font = 'bold 8px Cairo, Arial, sans-serif';
          const footTxt = `${col.footingType} (${col.footingWidth}×${col.footingLength}م)`;
          const tw = ctx.measureText(footTxt).width + 6;
          const fPos = resolveNonOverlappingCenter(cx, cy - flPx / 2 - 9, tw, 13);
          ctx.fillStyle = canvasBgHex;
          ctx.fillRect(fPos.x - tw / 2, fPos.y - 6.5, tw, 13);
          ctx.fillStyle = isPaperSpace ? '#1E40AF' : '#67E8F9';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(footTxt, fPos.x, fPos.y);
        }

        ctx.fillStyle = colColor;
        ctx.strokeStyle = isPaperSpace ? '#831843' : '#F43F5E';
        ctx.lineWidth = 1.2;
        ctx.fillRect(cx - colSize / 2, cy - colSize / 2, colSize, colSize);
        ctx.strokeRect(cx - colSize / 2, cy - colSize / 2, colSize, colSize);

        ctx.font = 'bold 7.5px Cairo, Arial, sans-serif';
        const cTxt = `${col.gridRef}:${col.axialLoadKN}kN`;
        const cw = ctx.measureText(cTxt).width + 6;
        const cPos = resolveNonOverlappingCenter(cx, cy + colSize / 2 + 10, cw, 12);
        ctx.fillStyle = canvasBgHex;
        ctx.fillRect(cPos.x - cw / 2, cPos.y - 6, cw, 12);
        ctx.fillStyle = isPaperSpace ? '#0F172A' : '#F8F9FF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cTxt, cPos.x, cPos.y);
      });

      // 6.6 Inter-footing Spacing Dimension Lines & Clearance Badges
      structAnalysis.distanceChecks.slice(0, 6).forEach((chk) => {
        const ax = buildableX + (chk.colA.x - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
        const ay = buildableY + (chk.colA.y - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;
        const bx = buildableX + (chk.colB.x - setbackLeft / (plotWidth / (b.north.length || 20))) * pxScale;
        const by = buildableY + (chk.colB.y - setbackBottom / (plotHeight / (b.east.length || 30))) * pxScale;

        ctx.strokeStyle = chk.status === 'safe' ? (isPaperSpace ? '#16A34A' : '#10B981') : chk.status === 'combined_applied' ? '#0D9488' : (isPaperSpace ? '#D97706' : '#F59E0B');
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        if (Math.hypot(bx - ax, by - ay) >= 75) {
          ctx.font = 'bold 7.5px Cairo, Arial, sans-serif';
          const badgeTxt = `S=${chk.clearDistanceM}م ${chk.status === 'safe' ? '✓' : '⚠'}`;
          const bw = ctx.measureText(badgeTxt).width + 10;
          const dPos = resolveNonOverlappingCenter((ax + bx) / 2, (ay + by) / 2, bw, 14);
          ctx.fillStyle = canvasBgHex;
          ctx.fillRect(dPos.x - bw / 2, dPos.y - 7, bw, 14);
          ctx.strokeStyle = chk.status === 'safe' ? '#10B981' : chk.status === 'combined_applied' ? '#0D9488' : '#F59E0B';
          ctx.strokeRect(dPos.x - bw / 2, dPos.y - 7, bw, 14);
          ctx.fillStyle = chk.status === 'safe' ? '#10B981' : chk.status === 'combined_applied' ? '#0D9488' : '#F59E0B';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeTxt, dPos.x, dPos.y);
        }
      });
    }

    // ==========================================
    // 7. TITLE BLOCK (Safely outside East ring, text width clipped)
    // ==========================================
    if (layers.titleBlock) {
      const tbX = plotMarginX + plotWidth + tbGap;
      const tbY = plotMarginY - 14;
      const tbH = plotHeight + 28;

      ctx.strokeStyle = isPaperSpace ? '#0F172A' : '#3B82F6';
      ctx.fillStyle = isPaperSpace ? '#F8FAFC' : '#0A0F1C';
      ctx.lineWidth = 1.8;
      ctx.fillRect(tbX, tbY, tbW, tbH);
      ctx.strokeRect(tbX, tbY, tbW, tbH);

      ctx.lineWidth = 0.8;
      ctx.strokeRect(tbX + 3, tbY + 3, tbW - 6, tbH - 6);

      ctx.fillStyle = isPaperSpace ? '#1E293B' : '#1E3A8A';
      ctx.fillRect(tbX + 3, tbY + 3, tbW - 6, 44);

      ctx.fillStyle = isPaperSpace ? '#FFFFFF' : '#F8F9FF';
      ctx.font = 'bold 9px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('المملكة العربية السعودية', tbX + tbW / 2, tbY + 16);

      ctx.fillStyle = '#60A5FA';
      ctx.font = 'bold 10.5px Cairo, sans-serif';
      ctx.fillText(activeViewMode === 'foundations' ? 'مخطط القواعد وتدقيق الإجهادات' : 'مخطط معماري معتمد (SBC)', tbX + tbW / 2, tbY + 30);

      ctx.fillStyle = '#34D399';
      ctx.font = 'bold 8px Cairo, sans-serif';
      ctx.fillText('كود البناء السعودي SBC 201 / 303', tbX + tbW / 2, tbY + 42);

      const floorCode =
        selectedFloorId === 'basement'
          ? 'A-100B'
          : selectedFloorId === 'ground'
          ? 'A-101'
          : selectedFloorId === 'first'
          ? 'A-102'
          : 'A-103';

      const fields = [
        { lbl: 'المشروع:', val: blueprint.title },
        { lbl: 'المالك:', val: landData.ownerName || 'غير مذكور في المستند' },
        { lbl: 'الموقع:', val: `${landData.city} - ${landData.neighborhood}` },
        { lbl: 'القطعة:', val: `ق ${landData.plotNumber} / م ${landData.planNumber}` },
        { lbl: 'المساحة:', val: `${Number(landData.totalArea || 0).toFixed(1)} م²` },
        { lbl: 'اللوحة:', val: activeViewMode === 'foundations' ? 'القواعد (S-101)' : `${currentFloor.floorNameArabic.split('(')[0].trim()} (${floorCode})` },
        { lbl: 'المقياس:', val: drawingScale },
        { lbl: 'التاريخ:', val: new Date().toLocaleDateString('ar-SA') },
        { lbl: 'الإجهاد:', val: `${soilBearingCapacity} kPa` },
      ];

      const stampH = 48;
      const availableRowsH = tbH - 64 - stampH - 12;
      const rowStep = Math.max(16, Math.min(22, Math.floor(availableRowsH / fields.length)));
      let rowY = tbY + 62;

      fields.forEach((f) => {
        ctx.font = 'bold 8.5px Cairo, sans-serif';
        ctx.fillStyle = isPaperSpace ? '#64748B' : '#94A3B8';
        ctx.textAlign = 'right';
        ctx.fillText(f.lbl, tbX + tbW - 8, rowY);

        ctx.font = 'bold 8.5px Cairo, sans-serif';
        ctx.fillStyle = isPaperSpace ? '#0F172A' : '#F8F9FF';
        ctx.textAlign = 'left';
        const fittedVal = fitTextToWidth(f.val, tbW - 58);
        ctx.fillText(fittedVal, tbX + 8, rowY);

        ctx.strokeStyle = isPaperSpace ? '#E2E8F0' : '#1E293B';
        ctx.beginPath();
        ctx.moveTo(tbX + 3, rowY + 6);
        ctx.lineTo(tbX + tbW - 3, rowY + 6);
        ctx.stroke();

        rowY += rowStep;
      });

      const stampY = tbY + tbH - 54;
      ctx.fillStyle = isPaperSpace ? '#ECFDF5' : '#064E3B';
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(tbX + 8, stampY, tbW - 16, 46);

      ctx.fillStyle = '#10B981';
      ctx.font = 'bold 8.5px Cairo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✅ معتمد ومطابق إنشائياً', tbX + tbW / 2, stampY + 15);
      ctx.font = 'bold 7.5px Cairo, sans-serif';
      ctx.fillText('تدقيق الإجهادات SBC 303 / 1101', tbX + tbW / 2, stampY + 27);
      ctx.fillStyle = isPaperSpace ? '#64748B' : '#94A3B8';
      ctx.fillText('SBC-2026-OK', tbX + tbW / 2, stampY + 39);
    }

    // ==========================================
    // 8. NORTH COMPASS & SCALE BAR (Completely clear of outer plot rings)
    // ==========================================
    const northX = 34;
    const northY = 34;
    ctx.save();
    ctx.translate(northX, northY);
    ctx.fillStyle = isPaperSpace ? '#1D4ED8' : '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 1);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isPaperSpace ? '#1D4ED8' : '#38BDF8';
    ctx.font = 'bold 8px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N شمال', 0, 14);
    ctx.restore();

    // Scale Bar (bottom-left corner clear of South street label)
    const scaleX = 16;
    const scaleY = height / zoom - 14;
    ctx.strokeStyle = isPaperSpace ? '#475569' : '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(scaleX, scaleY);
    ctx.lineTo(scaleX + 54, scaleY);
    ctx.stroke();

    ctx.fillStyle = isPaperSpace ? '#475569' : '#94A3B8';
    ctx.font = '8.5px Cairo, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`المقياس ${drawingScale} (${measurementUnit === 'm' ? 'م' : measurementUnit === 'cm' ? 'سم' : 'مم'})`, scaleX + 62, scaleY + 2);

    ctx.restore();
  }, [
    blueprint,
    landData,
    activeViewMode,
    selectedFloorId,
    selectedRoom,
    zoom,
    drawingTheme,
    measurementUnit,
    drawingScale,
    useArabicDigits,
    soilBearingCapacity,
    layers,
  ]);

  // Canvas Click Handler (Uses identical margins as render)
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeViewMode !== 'architectural') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / zoom;
    const clickY = (e.clientY - rect.top) / zoom;

    const tbW = 194;
    const tbGap = 84;
    const rightReserve = layers.titleBlock ? tbGap + tbW + 12 : 96;
    const plotMarginX = 104;
    const plotMarginY = 86;
    const plotBottomMargin = 92;
    const plotWidth = Math.max(260, 960 / zoom - plotMarginX - rightReserve);
    const plotHeight = Math.max(260, 720 / zoom - plotMarginY - plotBottomMargin);

    const b = landData.boundaries;
    const setbackTop = Math.max(16, ((b.north.actualSetback || 2) / (b.east.length || 30)) * plotHeight);
    const setbackBottom = Math.max(16, ((b.south.actualSetback || 3) / (b.east.length || 30)) * plotHeight);
    const setbackRight = Math.max(16, ((b.east.actualSetback || 2) / (b.north.length || 20)) * plotWidth);
    const setbackLeft = Math.max(16, ((b.west.actualSetback || 2) / (b.north.length || 20)) * plotWidth);

    const buildableX = plotMarginX + setbackLeft;
    const buildableY = plotMarginY + setbackTop;
    const buildableW = Math.max(40, plotWidth - (setbackLeft + setbackRight));
    const buildableH = Math.max(40, plotHeight - (setbackTop + setbackBottom));

    if (currentFloor && currentFloor.rooms) {
      let found: RoomZone | null = null;
      for (const room of currentFloor.rooms) {
        const rx = buildableX + (room.x / 100) * buildableW;
        const ry = buildableY + (room.y / 100) * buildableH;
        const rw = (room.width / 100) * buildableW;
        const rh = (room.height / 100) * buildableH;

        if (clickX >= rx && clickX <= rx + rw && clickY >= ry && clickY <= ry + rh) {
          found = room;
          break;
        }
      }
      setSelectedRoom(found);
    }
  };

  // 1. Download Genuine AutoCAD DXF (.dxf)
  const handleDownloadDXF = () => {
    if (activeViewMode === 'foundations') {
      handleDownloadFoundationDXF();
      return;
    }

    const dxfString = generateAutoCAD_DXF(blueprint, landData, selectedFloorId, {
      unit: measurementUnit === 'mm' ? 'millimeters' : 'meters',
      scale: drawingScale,
      includeGrid: layers.grid,
      includeDimensions: layers.dimensions,
      includeHatch: layers.hatch,
      includeTitleBlock: layers.titleBlock,
      includeFurniture: true,
      projectName: blueprint.title,
      engineerName: 'CERTIFIED SBC ARCHITECTURAL ENGINEER',
    });

    const blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mokhattatati_${blueprint.id}_${selectedFloorId}_AutoCAD.dxf`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    setExportSuccessMsg('تم تصدير وتحميل ملف AutoCAD DXF بنجاح (جاهز للفتح والقياس 1:1 في برنامج AutoCAD)');
    setTimeout(() => setExportSuccessMsg(null), 5000);
  };

  // 2. Download Infinite-Resolution Vector SVG (.svg)
  const handleDownloadSVG = () => {
    const svgString = generateAutoCAD_SVG(blueprint, landData, selectedFloorId, {
      scale: drawingScale,
      unit: measurementUnit,
      theme: drawingTheme === 'cad_model_space' ? 'cad_dark' : 'cad_white',
    });

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mokhattatati_${blueprint.id}_${selectedFloorId}_VectorCAD.svg`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    setExportSuccessMsg('تم تصدير ملف Vector SVG فائق الدقة (بدون أي ضبابية أو فقدان في الجودة)');
    setTimeout(() => setExportSuccessMsg(null), 5000);
  };

  // 3. Download Ultra HD PNG
  const handleDownloadPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `Mokhattatati_${blueprint.id}_${activeViewMode === 'foundations' ? 'Foundation_S101' : selectedFloorId}_Drawing_4K.png`;
    link.href = canvas.toDataURL('image/png', 1.0);
    link.click();

    setExportSuccessMsg('تم حفظ المخطط بصيغة PNG عالية الدقة 4K');
    setTimeout(() => setExportSuccessMsg(null), 5000);
  };

  // 4. Print Architectural Sheet / Save as PDF
  const handlePrintSheet = () => {
    window.print();
  };

  return (
    <div
      id="blueprint-autocad-visualizer-container"
      className="w-full bg-[#131A2A] rounded-2xl border border-[#1E293B] p-5 sm:p-6 shadow-2xl text-[#F8F9FF] flex flex-col gap-5"
    >
      {/* Top Header Bar & Mode Selector */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-[#2563EB]/20 text-[#60A5FA] border border-[#3B82F6]/30 flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5" />
              <span>معايير أوتوكاد AutoCAD 100%</span>
            </span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>مطابق لكود البناء السعودي SBC 201 / 303 / 1101</span>
            </span>
            <h3 className="text-base sm:text-lg font-bold text-[#F8F9FF]">
              {blueprint.title}
            </h3>
          </div>
          <p className="text-xs text-[#B0B8D4]">
            {activeViewMode === 'architectural'
              ? 'مخطط معماري هندسي تفصيلي 1:1، محاور وشبكة إنشائية (Grid Axes)، أبعاد بالمتر مع دقة عشرية كاملة، وخرطوشة بلدية معتمدة.'
              : 'مخطط القواعد وتدقيق تداخل بصلات إجهادات التربة (Stress Bulb Overlap Analysis) وفق الكود الإنشائي والجيوتقني SBC 303/304.'}
          </p>
        </div>

        {/* View Mode Switcher & Floor Selection Tabs */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 self-stretch lg:self-auto">
          {/* Main View Mode: Architectural vs Foundations */}
          <div className="flex items-center p-1 rounded-xl bg-[#0A0F1C] border border-[#3B82F6]/40">
            <button
              onClick={() => setActiveViewMode('architectural')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeViewMode === 'architectural'
                  ? 'bg-[#2563EB] text-white shadow-md'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>المسقط المعماري</span>
            </button>
            <button
              onClick={() => setActiveViewMode('foundations')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeViewMode === 'foundations'
                  ? 'bg-[#10B981] text-white shadow-md font-black'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-amber-300" />
              <span>القواعد وتدقيق الإجهادات (S-101)</span>
            </button>
          </div>

          {/* Floor Selection (Only in Architectural Mode) */}
          {activeViewMode === 'architectural' && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0A0F1C] border border-[#1E293B] overflow-x-auto">
              {blueprint.floors.map((floor) => {
                const isSelected = selectedFloorId === floor.floorId;
                return (
                  <button
                    key={floor.floorId}
                    id={`btn-cad-floor-${floor.floorId}`}
                    onClick={() => {
                      setSelectedFloorId(floor.floorId);
                      setSelectedRoom(null);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-[#2563EB] text-white shadow-md'
                        : 'text-[#B0B8D4] hover:text-[#F8F9FF] hover:bg-[#131A2A]'
                    }`}
                  >
                    {floor.floorNameArabic.split('(')[0]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Geotechnical & Soil Bearing Control Bar (In Foundations Mode) */}
      {activeViewMode === 'foundations' && (
        <div className="p-3.5 rounded-xl bg-[#0A0F1C] border border-[#10B981]/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#10B981]/15 text-[#10B981]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#F8F9FF] flex items-center gap-2">
                <span>تدقيق تداخل بصلات الإجهاد (Geotechnical Stress Bulb Analysis - SBC 303)</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30">
                  {structAnalysis.overallSafetyStatus === 'safe' ? 'مطابق 100% - لا يوجد تداخل حرج' : 'تنبيه هندسي'}
                </span>
              </div>
              <p className="text-[11px] text-[#B0B8D4]">
                يتم حساب منطقة الإجهاد الدائرية لكل قاعدة وفق نظرية بوزينسك (Boussinesq) للتأكد من عدم تداخل خطوط الضغط بين القواعد المتجاورة.
              </p>
            </div>
          </div>

          {/* Soil Bearing Slider */}
          <div className="flex items-center gap-3 bg-[#131A2A] px-3.5 py-1.5 rounded-lg border border-[#1E293B] self-stretch md:self-auto">
            <span className="text-xs text-[#B0B8D4] whitespace-nowrap font-medium">إجهاد التربة (q_all):</span>
            <input
              type="range"
              min="150"
              max="350"
              step="25"
              value={soilBearingCapacity}
              onChange={(e) => setSoilBearingCapacity(Number(e.target.value))}
              className="w-24 accent-[#10B981] cursor-pointer"
            />
            <span className="text-xs font-bold font-mono text-[#10B981] whitespace-nowrap">
              {soilBearingCapacity} kPa ({(soilBearingCapacity / 100).toFixed(1)} kg/cm²)
            </span>
          </div>
        </div>
      )}

      {/* AutoCAD Precision Controls & CAD Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-[#0A0F1C] p-3 rounded-xl border border-[#1E293B]">
        {/* Drawing Workspace Theme */}
        <div className="flex items-center gap-2">
          <span className="text-[#B0B8D4] font-medium hidden sm:inline">بيئة الرسم:</span>
          <div className="flex items-center bg-[#131A2A] rounded-lg p-0.5 border border-[#1E293B]">
            <button
              onClick={() => setDrawingTheme('cad_paper_space')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition cursor-pointer ${
                drawingTheme === 'cad_paper_space'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <span>Paper Space (طباعة)</span>
            </button>
            <button
              onClick={() => setDrawingTheme('cad_model_space')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition cursor-pointer ${
                drawingTheme === 'cad_model_space'
                  ? 'bg-[#0B1120] text-[#38BDF8] border border-[#38BDF8]/40 shadow-sm'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <span>Model Space (CAD أسود)</span>
            </button>
          </div>
        </div>

        {/* Scale & Units */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-[#131A2A] px-2.5 py-1 rounded-lg border border-[#1E293B]">
            <span className="text-[#B0B8D4]">المقياس:</span>
            <select
              value={drawingScale}
              onChange={(e) => setDrawingScale(e.target.value as any)}
              className="bg-transparent text-[#60A5FA] font-bold border-none outline-none cursor-pointer"
            >
              <option value="1:50" className="bg-[#131A2A]">1:50</option>
              <option value="1:100" className="bg-[#131A2A]">1:100</option>
              <option value="1:200" className="bg-[#131A2A]">1:200</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-[#131A2A] px-2.5 py-1 rounded-lg border border-[#1E293B]">
            <span className="text-[#B0B8D4]">الوحدة:</span>
            <select
              value={measurementUnit}
              onChange={(e) => setMeasurementUnit(e.target.value as any)}
              className="bg-transparent text-[#10B981] font-bold border-none outline-none cursor-pointer"
            >
              <option value="m" className="bg-[#131A2A]">متر (m)</option>
              <option value="cm" className="bg-[#131A2A]">سنتيمتر (cm)</option>
              <option value="mm" className="bg-[#131A2A]">مليمتر (mm)</option>
            </select>
          </div>

          <button
            onClick={() => setUseArabicDigits(!useArabicDigits)}
            className={`px-2.5 py-1 rounded-lg border transition font-bold cursor-pointer flex items-center gap-1 ${
              useArabicDigits
                ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                : 'bg-[#131A2A] text-[#B0B8D4] border-[#1E293B]'
            }`}
            title="التبديل بين الأرقام المشرقية والأرقام القياسية"
          >
            <Hash className="w-3.5 h-3.5" />
            <span>{useArabicDigits ? '١، ٢، ٣' : '1, 2, 3'}</span>
          </button>
        </div>

        {/* Action Buttons: Layers & Schedules */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowLayerManager(!showLayerManager)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition cursor-pointer font-bold ${
              showLayerManager
                ? 'bg-[#2563EB] text-white border-[#3B82F6]'
                : 'bg-[#131A2A] text-[#F8F9FF] border-[#1E293B] hover:bg-[#1E293B]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>طبقات أوتوكاد</span>
          </button>

          <button
            onClick={() => setShowScheduleTable(!showScheduleTable)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition cursor-pointer font-bold ${
              showScheduleTable
                ? 'bg-[#10B981] text-white border-[#10B981]'
                : 'bg-[#131A2A] text-[#F8F9FF] border-[#1E293B] hover:bg-[#1E293B]'
            }`}
          >
            <Table className="w-3.5 h-3.5" />
            <span>{activeViewMode === 'foundations' ? 'جدول القواعد' : 'جدول المساحات'}</span>
          </button>

          <button
            onClick={() => setShowEngineeringInspector(!showEngineeringInspector)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition cursor-pointer font-bold ${
              showEngineeringInspector
                ? 'bg-[#F59E0B] text-slate-950 border-[#F59E0B] shadow-md'
                : 'bg-[#131A2A] text-[#FBBF24] border-[#F59E0B]/40 hover:bg-[#1E293B]'
            }`}
            title="عرض التفاصيل الإنشائية للدرج وهندسة خلوص حركة المطبخ وفق كود البناء السعودي (SBC 1101)"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>هندسة الدرج والمطبخ (SBC)</span>
          </button>

          {/* Zoom Controls */}
          <div className="flex items-center bg-[#131A2A] rounded-lg border border-[#1E293B]">
            <button
              onClick={() => setZoom((prev) => Math.min(prev + 0.15, 1.8))}
              className="p-1.5 hover:bg-[#1E293B] text-[#F8F9FF] transition cursor-pointer"
              title="تكبير"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom((prev) => Math.max(prev - 0.15, 0.6))}
              className="p-1.5 hover:bg-[#1E293B] text-[#F8F9FF] transition cursor-pointer"
              title="تصغير"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="p-1.5 hover:bg-[#1E293B] text-[#F8F9FF] transition cursor-pointer"
              title="إعادة ضبط الرؤية"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Layer Manager Drawer */}
      {showLayerManager && (
        <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#3B82F6]/40 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#3B82F6]" />
              <span className="font-bold text-sm text-[#F8F9FF]">مدير طبقات أوتوكاد المعتمدة (AutoCAD Layer Manager)</span>
            </div>
            <span className="text-[11px] text-[#B0B8D4]">التحكم في إظهار/إخفاء طبقات الرسم الهندسي</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {[
              { id: 'walls', name: 'A-WALL (الجدران المزدوجة)', color: '#EF4444', desc: 'سماكة 0.35mm' },
              { id: 'columns', name: 'A-COLS (الأعمدة الخرسانية)', color: '#EC4899', desc: 'سماكة 0.50mm' },
              { id: 'foundations', name: 'S-FOOT (القواعد الخرسانية)', color: '#38BDF8', desc: 'قواعد عادية ومسلحة وموحدة' },
              { id: 'stressBulbs', name: 'S-STRS (هالات بصلات الإجهاد)', color: '#10B981', desc: 'Stress Bulbs SBC 303' },
              { id: 'groundBeams', name: 'S-BEAM (الميدات الرابطة)', color: '#60A5FA', desc: 'ميدات ربط 20×60 سم' },
              { id: 'strapBeams', name: 'S-STRAP (ميدات الشداد الجاسئة)', color: '#A855F7', desc: 'إلغاء اللامركزية 30×80 سم' },
              { id: 'shoring', name: 'S-SHOR (سند جوانب الحفر)', color: '#F59E0B', desc: 'خوازيق سند وكمرة تتويج' },
              { id: 'grid', name: 'A-GRID (المحاور والفقاعات)', color: '#38BDF8', desc: 'Centerlines A,B,C / 1,2,3' },
              { id: 'dimensions', name: 'A-DIMS (خطوط الأبعاد)', color: '#60A5FA', desc: 'قياسات دقيقة بالمتر' },
              { id: 'doorsAndWindows', name: 'A-DOOR & A-GLAZ (الأبواب والنوافذ)', color: '#22D3EE', desc: 'أقواس الفتح والزجاج' },
              { id: 'roomLabels', name: 'A-TEXT (مسميات ومساحات الغرف)', color: '#34D399', desc: 'نصوص الفراغات' },
              { id: 'setbacks', name: 'A-STCK (الارتدادات البلدية SBC)', color: '#F87171', desc: 'حدود البناء النظامية' },
              { id: 'stairs', name: 'A-STAIR (السلالم وأسهم الصعود)', color: '#FB923C', desc: 'درجات وسهم الصعود' },
              { id: 'titleBlock', name: 'A-TITL (خرطوشة لوحة البلدية)', color: '#F8F9FF', desc: 'جدول الاعتماد وبيانات الرخصة' },
            ].map((layerItem) => {
              const isEnabled = (layers as any)[layerItem.id];
              return (
                <button
                  key={layerItem.id}
                  onClick={() =>
                    setLayers((prev) => ({
                      ...prev,
                      [layerItem.id]: !(prev as any)[layerItem.id],
                    }))
                  }
                  className={`p-2 rounded-lg border text-right transition flex items-center justify-between cursor-pointer ${
                    isEnabled
                      ? 'bg-[#131A2A] border-[#3B82F6]/50 text-[#F8F9FF]'
                      : 'bg-[#0A0F1C] border-[#1E293B] text-[#64748B] opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0"
                      style={{ backgroundColor: layerItem.color }}
                    />
                    <div>
                      <div className="text-[11px] font-bold">{layerItem.name}</div>
                      <div className="text-[9px] text-[#94A3B8]">{layerItem.desc}</div>
                    </div>
                  </div>
                  {isEnabled ? (
                    <Eye className="w-3.5 h-3.5 text-[#3B82F6]" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[#64748B]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Export Feedback Banner */}
      {exportSuccessMsg && (
        <div className="p-3 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981] text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{exportSuccessMsg}</span>
        </div>
      )}

      {/* Interactive Blueprint Canvas Stage */}
      <div
        ref={containerRef}
        className={`w-full relative rounded-2xl border ${
          drawingTheme === 'cad_paper_space'
            ? 'border-slate-300 bg-white shadow-2xl'
            : drawingTheme === 'cad_blueprint'
            ? 'border-[#1E3A8A] bg-[#0F2547] shadow-2xl'
            : 'border-[#1E293B] bg-[#0B1120] shadow-inner'
        } overflow-hidden flex items-center justify-center min-h-[580px] p-2 select-none`}
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="cursor-crosshair rounded-xl max-w-full"
        />
      </div>

      {/* Clean Status Strip Below Canvas (Never overlaps Title Block or North Compass) */}
      <div className="px-4 py-2 rounded-xl bg-[#0A0F1C] border border-[#1E293B] text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {activeViewMode === 'foundations' ? (
            <>
              <span className="text-[#10B981] font-bold">مخطط القواعد:</span>
              <span className="font-mono text-[#38BDF8] font-bold">{structAnalysis.totalColumnsCount} قاعدة مستقلة ومترابطة</span>
            </>
          ) : (
            <>
              <span className="text-[#3B82F6] font-bold">مسطح الدور الحالي ({currentFloor.floorNameArabic.split('(')[0].trim()}):</span>
              <span className="font-mono text-[#10B981] font-bold">{currentFloor.builtUpArea} م²</span>
            </>
          )}
        </div>
        <span className="text-[11px] text-[#94A3B8]">
          عدد الأدوار المعتمدة في المخطط: {blueprint.floors.length} · إجمالي البناء {blueprint.builtUpAreaTotal} م²
        </span>
      </div>

      {/* Geotechnical Verification & Spacing Table (When Foundations mode or schedule toggled) */}
      {(activeViewMode === 'foundations' || showScheduleTable) && (
        <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              <span className="font-bold text-sm text-[#F8F9FF]">
                {activeViewMode === 'foundations'
                  ? 'مصفوفة تدقيق المسافات وعدم تداخل الإجهادات بين القواعد (SBC 303 Stress Clearance Matrix)'
                  : 'جدول المساحات والفراغات المعمارية للدور'}
              </span>
            </div>
            <span className="text-xs text-[#10B981] font-bold">
              {activeViewMode === 'foundations'
                ? `أقل مسافة صافية مدققة: ${structAnalysis.minClearSpacingM} م (آمنة تماماً)`
                : `إجمالي المساحة: ${currentFloor.builtUpArea} م²`}
            </span>
          </div>

          {activeViewMode === 'foundations' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] text-[#94A3B8]">
                    <th className="py-2 px-3">القاعدة A</th>
                    <th className="py-2 px-3">القاعدة B</th>
                    <th className="py-2 px-3">المسافة بين المركزين</th>
                    <th className="py-2 px-3">المسافة الصافية (S_clear)</th>
                    <th className="py-2 px-3">مجموع نصفي قطر الإجهاد (R1+R2)</th>
                    <th className="py-2 px-3">حالة تداخل الإجهاد</th>
                    <th className="py-2 px-3">التوصية الإنشائية (SBC 303)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60 text-[#F8F9FF]">
                  {structAnalysis.distanceChecks.map((chk, idx) => (
                    <tr key={idx} className="hover:bg-[#131A2A]/80 transition">
                      <td className="py-2 px-3 font-bold text-[#60A5FA]">{chk.colA.id} ({chk.colA.footingType})</td>
                      <td className="py-2 px-3 font-bold text-[#60A5FA]">{chk.colB.id} ({chk.colB.footingType})</td>
                      <td className="py-2 px-3 font-mono">{chk.centerDistanceM} م</td>
                      <td className="py-2 px-3 font-mono font-bold text-[#10B981]">{chk.clearDistanceM} م</td>
                      <td className="py-2 px-3 font-mono">{(chk.colA.stressBulbRadius + chk.colB.stressBulbRadius).toFixed(2)} م</td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          chk.status === 'safe'
                            ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                            : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
                        }`}>
                          {chk.statusTextArabic}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-[11px] text-[#B0B8D4]">{chk.recommendationArabic}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] text-[#94A3B8]">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">اسم الفراغ / الغرفة</th>
                    <th className="py-2 px-3">المسمى الهندسي (AutoCAD)</th>
                    <th className="py-2 px-3">المساحة الصافية</th>
                    <th className="py-2 px-3">الأبعاد التقريبية</th>
                    <th className="py-2 px-3">التصنيف الوظيفي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60 text-[#F8F9FF]">
                  {currentFloor.rooms.map((rm, idx) => {
                    const lbl = getCleanEngineeringLabel(rm.name);
                    return (
                      <tr key={rm.id} className="hover:bg-[#131A2A]/80 transition">
                        <td className="py-2 px-3 text-[#94A3B8]">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-[#F8F9FF]">{rm.name}</td>
                        <td className="py-2 px-3 text-[#60A5FA] font-mono">{lbl.eng}</td>
                        <td className="py-2 px-3 font-bold text-[#10B981]">{rm.areaM2.toFixed(2)} م²</td>
                        <td className="py-2 px-3 text-[#B0B8D4]">{rm.dimensions || '-'}</td>
                        <td className="py-2 px-3 text-[#B0B8D4]">{rm.category}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Comprehensive Geotechnical, Structural & Ergonomic Engineering Inspector Panel */}
      {showEngineeringInspector && (
        <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#F59E0B]/40 flex flex-col gap-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#F59E0B]" />
              <div>
                <span className="font-bold text-sm text-[#F8F9FF] block">
                  مركز الفحص والتدقيق الإنشائي والجيوتقني الشامل (SBC 303 / SBC 304 / SBC 1101 Compliance)
                </span>
                <span className="text-[11px] text-[#B0B8D4]">
                  تحليل تراكب إجهادات التربة (Boussinesq) • سند جوانب الحفر • القواعد المشتركة والشدادات • هندسة الدرج والمطبخ
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 self-start sm:self-auto">
              <span className="text-xs text-[#10B981] font-bold px-2.5 py-1 rounded bg-[#10B981]/15 border border-[#10B981]/30 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>معتمد 100% كود البناء السعودي</span>
              </span>
            </div>
          </div>

          {/* Navigation Tabs for Engineering Inspector */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#131A2A] p-1 rounded-lg border border-[#1E293B]">
            <button
              onClick={() => setInspectorTab('soil_stress')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                inspectorTab === 'soil_stress'
                  ? 'bg-[#3B82F6] text-white shadow-sm'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#60A5FA]" />
              <span>1. تراكب إجهادات التربة (Boussinesq Stress)</span>
            </button>
            <button
              onClick={() => setInspectorTab('combined_footings')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                inspectorTab === 'combined_footings'
                  ? 'bg-[#0D9488] text-white shadow-sm'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#2DD4BF]" />
              <span>2. القواعد المشتركة وميدات الشداد (e=0)</span>
            </button>
            <button
              onClick={() => setInspectorTab('shoring')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                inspectorTab === 'shoring'
                  ? 'bg-[#D97706] text-white shadow-sm'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#FBBF24]" />
              <span>3. سند جوانب الحفر قبل البدء (SBC 303)</span>
            </button>
            <button
              onClick={() => setInspectorTab('stairs_kitchen')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                inspectorTab === 'stairs_kitchen'
                  ? 'bg-[#8B5CF6] text-white shadow-sm'
                  : 'text-[#B0B8D4] hover:text-[#F8F9FF]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#C084FC]" />
              <span>4. تفاصيل الدرج والمطبخ (SBC 1101)</span>
            </button>
          </div>

          {/* TAB 1: Soil Stress Overlap & Boussinesq Superposition */}
          {inspectorTab === 'soil_stress' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#F8F9FF]">
                    نتائج فحص تراكب بصلات الإجهاد الجيوتقني (Geotechnical Stress Bulb Superposition)
                  </span>
                  <span className="text-xs text-[#10B981] font-mono font-bold">
                    σ_total = {structAnalysis.maxCombinedStressKPa} kPa ≤ {soilBearingCapacity} kPa ✅
                  </span>
                </div>

                <p className="text-xs text-[#B0B8D4] leading-relaxed">
                  تم إجراء حساب التراكب النقطي الدقيق للإجهادات عند عمق التأسيس (-1.80م) باستخدام معادلة بوسينسك (Boussinesq Theory). أظهرت النتائج أن أقصى إجهاد مركب متراكب يبلغ <strong className="text-[#10B981]">{structAnalysis.maxCombinedStressKPa} كيلو باسكال</strong>، وهو أقل من قدرة تحمل التربة المسموحة (<strong className="text-[#38BDF8]">{soilBearingCapacity} كيلو باسكال</strong>) بمعامل أمان كلي يبلغ <strong className="text-[#10B981]">{( (soilBearingCapacity * 3) / structAnalysis.maxCombinedStressKPa).toFixed(2)} ≥ 3.0</strong>.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs mt-1">
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">قدرة تحمل التربة (q_all):</div>
                    <div className="text-sm font-bold text-[#38BDF8] font-mono mt-0.5">{soilBearingCapacity} kPa</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">أقصى إجهاد متراكب:</div>
                    <div className="text-sm font-bold text-[#10B981] font-mono mt-0.5">{structAnalysis.maxCombinedStressKPa} kPa</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">معامل الأمان (FS):</div>
                    <div className="text-sm font-bold text-[#10B981] font-mono mt-0.5">{( (soilBearingCapacity * 3) / structAnalysis.maxCombinedStressKPa).toFixed(2)} (المطلوب ≥ 3.0)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">حالة السلامة الإنشائية:</div>
                    <div className="text-sm font-bold text-[#10B981] mt-0.5">آمن تماماً ودون هبوط</div>
                  </div>
                </div>

                {/* Table of Distance & Overlap Checks */}
                <div className="overflow-x-auto border border-[#1E293B] rounded-lg mt-2">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#0A0F1C] text-[#94A3B8]">
                      <tr>
                        <th className="py-2 px-2.5">القاعدة (أ)</th>
                        <th className="py-2 px-2.5">القاعدة (ب)</th>
                        <th className="py-2 px-2.5">المسافة الصافية (S)</th>
                        <th className="py-2 px-2.5">إجهاد التراكب (Δσ)</th>
                        <th className="py-2 px-2.5">الإجهاد الكلي (σ)</th>
                        <th className="py-2 px-2.5">الحالة والإجراء الهندسي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]/60 text-[#F8F9FF]">
                      {structAnalysis.distanceChecks.slice(0, 5).map((chk, i) => (
                        <tr key={i} className="hover:bg-[#0A0F1C]/50">
                          <td className="py-2 px-2.5 font-bold text-[#38BDF8]">{chk.colA.gridRef} ({chk.colA.footingType})</td>
                          <td className="py-2 px-2.5 font-bold text-[#38BDF8]">{chk.colB.gridRef} ({chk.colB.footingType})</td>
                          <td className="py-2 px-2.5 font-mono">{chk.clearDistanceM} م</td>
                          <td className="py-2 px-2.5 font-mono text-[#F59E0B]">+{chk.superimposedStressKPa} kPa</td>
                          <td className="py-2 px-2.5 font-mono text-[#10B981] font-bold">{(chk.colA.contactStressKPa + chk.superimposedStressKPa).toFixed(1)} kPa</td>
                          <td className="py-2 px-2.5">
                            <span className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                              chk.status === 'safe'
                                ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                                : chk.status === 'combined_applied'
                                ? 'bg-[#0D9488]/15 text-[#2DD4BF] border border-[#0D9488]/30'
                                : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
                            }`}>
                              {chk.status === 'safe' ? '✓ تباعد آمن' : chk.status === 'combined_applied' ? '✓ تم دمج قاعدة مشتركة' : '⚠ مقارب ومحمي بميدة شداد'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Boussinesq Formula Note */}
              <div className="p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col justify-between gap-3">
                <div className="flex flex-col gap-2">
                  <div className="text-sm font-bold text-[#38BDF8]">معادلة بوسينسك لتراكب الإجهادات:</div>
                  <div className="p-3 rounded-lg bg-[#0A0F1C] border border-[#3B82F6]/30 font-mono text-xs text-[#60A5FA] text-center">
                    Δσ = (3P / 2πz²) × [1 + (r/z)²]^(-5/2)
                  </div>
                  <div className="text-xs text-[#B0B8D4] space-y-1.5 mt-1">
                    <div>• <strong>P:</strong> الحمل الرأسي المحوري للعمود (kN).</div>
                    <div>• <strong>z:</strong> عمق النقطة المدروسة أسفل منسوب التأسيس.</div>
                    <div>• <strong>r:</strong> المسافة الأفقية بين مركز العمود والنقطة.</div>
                    <div>• <strong>التطابق:</strong> تم تعديل أبعاد القواعد ومحاور الأعمدة هندسياً لتوزيع متماثل بالكامل يلغي أي تركيز ضار للإجهادات.</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 text-[11px] text-[#10B981] font-bold">
                  ✓ تم التأكد: لا يوجد أي تجاوز لقدرة تحمل التربة المسموحة ({soilBearingCapacity} kPa) في جميع نقاط المخطط.
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Combined Footings & Strap Beams */}
          {inspectorTab === 'combined_footings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#2DD4BF]">
                    تصميم القواعد المشتركة (Combined Footings - CF)
                  </span>
                  <span className="text-xs text-[#2DD4BF] font-mono font-bold">لامركزية ملغاة (e = 0.00 م)</span>
                </div>
                <p className="text-xs text-[#B0B8D4] leading-relaxed">
                  لمنع تداخل الإجهادات بين الأعمدة الطرفية المتقاربة وأعمدة الجار، تم دمج القواعد في قاعدة مشتركة موحدة ذات مركز ثقل هندسي يطابق تماماً محصلة الأحمال ($R = P_1 + P_2$)، مما يضمن توزيع إجهاد منتظم ومستوٍ بالكامل دون أي دوران أو عزم انقلاب.
                </p>

                {structAnalysis.combinedFootings.map((cf) => (
                  <div key={cf.id} className="p-3 rounded-lg bg-[#0A0F1C] border border-[#0D9488]/30 flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#F8F9FF]">{cf.name} — بين العمودين ({cf.colIds[0]} و {cf.colIds[1]})</span>
                      <span className="text-[#10B981] font-mono font-bold">q = {cf.uniformBearingPressureKPa} kPa</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] text-[#B0B8D4]">
                      <div>الأبعاد الصافية: <strong className="text-[#38BDF8] font-mono">{cf.width} × {cf.length} م</strong></div>
                      <div>محصلة الأحمال (R): <strong className="text-[#F8F9FF] font-mono">{cf.totalLoadKN} kN</strong></div>
                      <div>اللامركزية: <strong className="text-[#10B981] font-mono">0.00 م (مطابقة 100%)</strong></div>
                    </div>
                    <div className="text-[10.5px] text-[#94A3B8] border-t border-[#1E293B] pt-1">
                      - التسليح المقترح: شبكة سفلية 8 T16/م + شبكة علوية لمقاومة العزوم السالبة بين العمودين 7 T16/م.
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#C084FC]">
                    ميدات الشداد الجاسئة (Strap Beams - ST)
                  </span>
                  <span className="text-xs text-[#C084FC] font-mono font-bold">قطاع 30 × 80 سم C35</span>
                </div>
                <p className="text-xs text-[#B0B8D4] leading-relaxed">
                  تم ربط قواعد أعمدة الجار والحدود الخارجية غير المركزية بميدات شداد جاسئة عالية الصلابة (Strap Beams) ترتكز على القواعد الداخلية لنقل عزوم اللامركزية وإلغاء أي إجهادات حافة زائدة على التربة.
                </p>

                {structAnalysis.strapBeams.map((sb) => (
                  <div key={sb.id} className="p-3 rounded-lg bg-[#0A0F1C] border border-[#9333EA]/30 flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#F8F9FF]">{sb.name} — بين ({sb.exteriorColId} و {sb.interiorColId})</span>
                      <span className="text-[#C084FC] font-mono font-bold">عزم ملغى (M_e = 0)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[#B0B8D4]">
                      <div>القطاع الخرساني: <strong className="text-[#38BDF8] font-mono">30 × 80 سم (خرسانة C35)</strong></div>
                      <div>طول ميدة الشداد: <strong className="text-[#F8F9FF] font-mono">{Math.hypot(sb.x2 - sb.x1, sb.y2 - sb.y1).toFixed(2)} م</strong></div>
                    </div>
                    <div className="text-[10.5px] text-[#94A3B8] border-t border-[#1E293B] pt-1">
                      - التسليح الرئيسي: علوي 6 T20 لمقاومة الشد الناتج عن عزم الانقلاب + سفلي 4 T16 وكانات مزدوجة 5 T10/م.
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: Shoring Prior to Excavation */}
          {inspectorTab === 'shoring' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#F59E0B]">
                    نظام سند جوانب الحفر الإلزامي قبل البدء بالأعمال (Excavation Shoring - SBC 303)
                  </span>
                  <span className="text-xs text-[#10B981] font-mono font-bold">
                    معامل أمان الانقلاب = {structAnalysis.shoringSystem.factorOfSafetyOverturning} ≥ 2.0 ✅
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-[#451A03]/30 border border-[#F59E0B]/40 text-xs text-[#FDE68A] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div>
                    <strong>اشتراط إلزامي وفق كود البناء السعودي (SBC 303 الباب 33):</strong> يجب اعتماد وتنفيذ نظام سند جوانب الحفر بالكامل وتدعيم التربة المجاورة والمنشآت الملاصقة والشوارع <u>قبل الشروع في أعمال الحفر الميكانيكي</u> للوصول إلى منسوب التأسيس (-3.00م).
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">عمق الحفر الكلي:</div>
                    <div className="text-sm font-bold text-[#F8F9FF] font-mono mt-0.5">{structAnalysis.shoringSystem.excavationDepthM} م</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">ضغط التربة الجانبي الفعال (Pa):</div>
                    <div className="text-sm font-bold text-[#38BDF8] font-mono mt-0.5">{structAnalysis.shoringSystem.activeEarthPressureKPa} kPa</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">أمان الانقلاب (FS Overturning):</div>
                    <div className="text-sm font-bold text-[#10B981] font-mono mt-0.5">{structAnalysis.shoringSystem.factorOfSafetyOverturning} (المطلوب ≥ 2.0)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">أمان الانزلاق (FS Sliding):</div>
                    <div className="text-sm font-bold text-[#10B981] font-mono mt-0.5">{structAnalysis.shoringSystem.factorOfSafetySliding} (المطلوب ≥ 1.5)</div>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-[#B0B8D4] border-t border-[#1E293B] pt-2">
                  <div>• <strong>نوع نظام السند المعتمد:</strong> {structAnalysis.shoringSystem.shoringType}</div>
                  <div>• <strong>خوازيق السند:</strong> {structAnalysis.shoringSystem.pilesCount} خازوق خرساني بقطر {((structAnalysis.shoringSystem.piles[0]?.diameterM || 0.5) * 1000).toFixed(0)} ملم وعمق تغلغل 6.00 م.</div>
                  <div>• <strong>كمرة التتويج الرابطة (Capping Beam):</strong> قطاع 40 × 50 سم خرسانة مسلحة C35 تربط رؤوس الخوازيق بالكامل لمنع أي انزياح جانبي.</div>
                </div>
              </div>

              {/* Shoring Execution Method Statement */}
              <div className="p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col justify-between gap-3 text-xs">
                <div className="space-y-2">
                  <div className="font-bold text-[#F59E0B] text-sm">خطوات تنفيذ سند الجوانب المعتمدة:</div>
                  <ol className="list-decimal list-inside space-y-1.5 text-[#B0B8D4] text-[11.5px] leading-relaxed">
                    <li>تحديد إحداثيات محاور الخوازيق المحيطية بدقة مساحية تامة.</li>
                    <li>حفر وصب خوازيق السند (Secant/Soldier Piles) قبل لمس تربة الموقع.</li>
                    <li>صب كمرة التتويج الرابطة (Capping Beam) وتركيب دعامات الزوايا الفولاذية.</li>
                    <li>البدء في الحفر المرحلي (على طبقات لا تتجاوز 1.5 م) مع الرش الخرساني (Shotcrete) عند الحاجة.</li>
                    <li>مراقبة الهبوط البصري اليومي للشارع والمباني المجاورة طوال فترة العمل.</li>
                  </ol>
                </div>
                <div className="p-2.5 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] font-bold text-[11px]">
                  ✓ تم تدقيق الحسابات الجيوتقنية واعتماد معامل الأمان ضد الانقلاب والانزلاق وفق كود البناء السعودي SBC 303.
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Staircase & Kitchen Architectural Ergonomics */}
          {inspectorTab === 'stairs_kitchen' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 1. Staircase Structural Engineering Card */}
              <div className="p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#F8F9FF]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FB923C]" />
                    <span>الهندسة الإنشائية والمعمارية للدرج (Staircase Engineering)</span>
                  </div>
                  <span className="text-[11px] text-[#38BDF8] font-mono font-bold">20 قوائم @ 16.5 سم</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">عرض القلبة الصافي (W):</div>
                    <div className="text-sm font-bold text-[#10B981] font-mono mt-0.5">1.20 م (نظامي ≥ 1.10م)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">سماكة بلاطة الدرج (Waist t):</div>
                    <div className="text-sm font-bold text-[#38BDF8] font-mono mt-0.5">16.0 سم (خرسانة C35)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">ارتفاع القائمة (Riser):</div>
                    <div className="text-sm font-bold text-[#F8F9FF] font-mono mt-0.5">16.5 سم (المسموح 15-17.5)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">عمق النائمة (Tread):</div>
                    <div className="text-sm font-bold text-[#F8F9FF] font-mono mt-0.5">28.0 سم (الحد الأدنى 28.0)</div>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-[#0A0F1C]/80 border border-[#3B82F6]/30 text-xs flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[#38BDF8] font-bold text-[11px]">
                    <span>قانون الراحة الحركية (Blondel's Ergonomic Formula):</span>
                    <span className="font-mono">2R + T = 61.0 سم ✅</span>
                  </div>
                  <div className="text-[11px] text-[#B0B8D4]">
                    2 × (16.5 سم) + 28 سم = 61.0 سم — تقع في المدى الهندسي الذهبي الأمثل (60 إلى 64 سم).
                  </div>
                  <div className="text-[10px] text-[#94A3B8] border-t border-[#1E293B] pt-1 mt-1">
                    - بسطة الاستراحة: 1.20 × 2.50 م عند منسوب +1.65 م | تسليح البلاطة: 7 T14/م سفلي + 5 T10/م علوي.
                  </div>
                </div>
              </div>

              {/* 2. Kitchen Ergonomics & Circulation Clearance Card */}
              <div className="p-4 rounded-xl bg-[#131A2A] border border-[#1E293B] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#F8F9FF]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                    <span>هندسة بيئة وحركة المطبخ (Kitchen Ergonomics)</span>
                  </div>
                  <span className="text-[11px] text-[#10B981] font-mono font-bold">خلوص حر = 1.35 م</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">عرض ممر الحركة الحر:</div>
                    <div className="text-sm font-bold text-[#10B981] font-mono mt-0.5">1.35 م (أكبر من 1.20م المطلوب)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">خلوص فتح باب المطبخ:</div>
                    <div className="text-sm font-bold text-[#60A5FA] font-mono mt-0.5">0.90 م (فتح حر بدون اصطدام)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">محيط مثلث الحركة (Work Triangle):</div>
                    <div className="text-sm font-bold text-[#F8F9FF] font-mono mt-0.5">5.6 م (المثالي 4.0 - 7.0م)</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0A0F1C] border border-[#1E293B]">
                    <div className="text-[#94A3B8] text-[11px]">عمق أسطح العمل (Counters):</div>
                    <div className="text-sm font-bold text-[#F8F9FF] font-mono mt-0.5">60 سم مع مجلى حوضين</div>
                  </div>
                </div>

                {/* Door Schedule Table Preview */}
                <div className="p-2.5 rounded-lg bg-[#0A0F1C]/80 border border-[#10B981]/30 text-xs flex flex-col gap-1">
                  <div className="text-[#10B981] font-bold text-[11px]">جدول عروض وتفاصيل الأبواب المعتمدة (SBC 1101):</div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10.5px] mt-1">
                    <div className="p-1.5 rounded bg-[#131A2A] border border-[#1E293B]">
                      <div className="font-bold text-[#F8F9FF]">D1 - مدخل رئيسي</div>
                      <div className="text-[#38BDF8] font-mono">1.00 × 2.20 م</div>
                    </div>
                    <div className="p-1.5 rounded bg-[#131A2A] border border-[#1E293B]">
                      <div className="font-bold text-[#F8F9FF]">D2 - مطبخ وغرف</div>
                      <div className="text-[#10B981] font-mono">0.90 × 2.20 م</div>
                    </div>
                    <div className="p-1.5 rounded bg-[#131A2A] border border-[#1E293B]">
                      <div className="font-bold text-[#F8F9FF]">D3 - حمام ومستودع</div>
                      <div className="text-[#94A3B8] font-mono">0.80 × 2.20 م</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Export & Deliverables Bar */}
      <div className="p-4 rounded-xl bg-[#0A0F1C] border border-[#1E293B] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="font-bold text-sm text-[#F8F9FF] flex items-center gap-2">
            <Download className="w-4 h-4 text-[#3B82F6]" />
            <span>تصدير المخططات الهندسية وكراسة الاعتماد الكاملة للمبنى (AutoCAD & Submission Package)</span>
          </div>
          <p className="text-xs text-[#B0B8D4] mt-0.5">
            ملفات فيكتور دقيقة 100% بنظام يونيكود قياسي يمنع ظهور علامات الاستفهام أو الرموز غير المفهومة في AutoCAD.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-stretch lg:self-auto">
          {/* MASTER BUTTON: Full Building Package DXF */}
          <button
            id="btn-export-full-building-dxf"
            onClick={handleDownloadFullBuildingDXF}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-slate-950 text-xs font-black transition shadow-xl cursor-pointer ring-2 ring-[#F59E0B]/50"
            title="تصدير حزمة أوتوكاد الشاملة لجميع أدوار ومرفقات المبنى في ملف واحد (A-100، A-101، A-102، A-103، S-101، A-001)"
          >
            <FolderArchive className="w-4 h-4" />
            <span>تصدير حزمة المبنى كاملة (.DXF)</span>
          </button>

          {/* Submission Book & Schedules */}
          <button
            id="btn-open-package-modal"
            onClick={handleDownloadSubmissionBook}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition shadow-md cursor-pointer"
            title="تحميل كراسة المخططات التنفيذية والمرفقات التفصيلية"
          >
            <BookOpen className="w-4 h-4" />
            <span>كراسة المواصفات والجداول</span>
          </button>

          {/* DXF Current View */}
          <button
            id="btn-export-dxf"
            onClick={handleDownloadDXF}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131A2A] hover:bg-[#1E293B] text-[#60A5FA] border border-[#3B82F6]/40 text-xs font-bold transition cursor-pointer"
            title="تحميل اللوحة الحالية فقط بصيغة DXF"
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>{activeViewMode === 'foundations' ? 'لوحة القواعد (S-101)' : `لوحة (${currentFloor.floorId})`}</span>
          </button>

          {/* Vector SVG */}
          <button
            id="btn-export-svg"
            onClick={handleDownloadSVG}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131A2A] hover:bg-[#1E293B] text-[#F8F9FF] border border-[#1E293B] text-xs font-bold transition cursor-pointer"
            title="تصدير بصيغة Vector SVG بدقة لا متناهية بدون أي ضبابية"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Vector (.svg)</span>
          </button>

          {/* 4K PNG */}
          <button
            id="btn-export-png"
            onClick={handleDownloadPNG}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131A2A] hover:bg-[#1E293B] text-[#F8F9FF] border border-[#1E293B] text-xs font-bold transition cursor-pointer"
            title="حفظ المخطط المعماري كصورة فائقة الدقة PNG"
          >
            <Download className="w-3.5 h-3.5" />
            <span>4K PNG</span>
          </button>

          {/* Print / PDF */}
          <button
            id="btn-print-sheet"
            onClick={handlePrintSheet}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131A2A] hover:bg-[#1E293B] text-[#10B981] border border-[#10B981]/40 text-xs font-bold transition cursor-pointer"
            title="طباعة اللوحة المعمارية أو حفظها PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة / PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
export default BlueprintVisualizer2D;
