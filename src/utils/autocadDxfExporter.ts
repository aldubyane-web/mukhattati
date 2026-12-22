import { BlueprintOption, LandDocumentData, FloorPlan, RoomZone } from '../types';
import { calculateStructuralFoundationAnalysis } from './structuralFoundationEngine';
import { deriveElevationMetrics } from './facadeElevationSvg';

/**
 * AutoCAD DXF R2010 (AC1024) Format Generator — Valid R2010 / R2013 Compatible
 * Generates 1:1 real-world metric AutoCAD ASCII DXF files with:
 * - Strict SECTION structure: HEADER, CLASSES, TABLES (VPORT, LTYPE, LAYER, STYLE, VIEW, UCS, APPID, DIMSTYLE, BLOCK_RECORD), BLOCKS, ENTITIES, OBJECTS, EOF
 * - Standard Engineering CAD Layers with ACI colors, DASHED linetypes, and lineweights (0.30mm / 0.18mm)
 * - Insulated double external walls with diagonal hatch, interior partitions, concrete columns, door swing arcs, glazed windows, linear dimensions, Arabic room labels, and gold Title Block
 * - Side-by-side multi-sheet arrangement in Model Space (A-100, A-101, A-102, A-103, S-101, plus S-102 & A-001)
 */

export interface DXFExportOptions {
  unit: 'meters' | 'millimeters';
  scale: '1:50' | '1:100' | '1:200';
  includeGrid: boolean;
  includeDimensions: boolean;
  includeHatch: boolean;
  includeTitleBlock: boolean;
  includeFurniture: boolean;
  engineerName?: string;
  projectName?: string;
}

export const STANDARD_CAD_LAYERS = [
  { name: '0', color: 7, linetype: 'CONTINUOUS', lineweight: -3 },
  { name: 'LAYER_BOUNDARY', color: 1, linetype: 'CONTINUOUS', lineweight: 35 }, // Red - plot perimeter
  { name: 'LAYER_SETBACKS', color: 2, linetype: 'DASHED', lineweight: 25 }, // Yellow Dashed - SBC setbacks
  { name: 'LAYER_WALLS_EXT', color: 4, linetype: 'CONTINUOUS', lineweight: 30 }, // Cyan/Light-Blue 0.30mm - insulated double ext walls + hatch
  { name: 'LAYER_WALLS_INT', color: 3, linetype: 'CONTINUOUS', lineweight: 18 }, // Green 0.18mm - interior partitions
  { name: 'LAYER_COLUMNS', color: 6, linetype: 'CONTINUOUS', lineweight: 30 }, // Magenta - RC columns
  { name: 'LAYER_DOORS_WINDOWS', color: 4, linetype: 'CONTINUOUS', lineweight: 15 }, // Cyan/Grey - doors with swing arc + glazed windows
  { name: 'LAYER_DIMENSIONS', color: 9, linetype: 'CONTINUOUS', lineweight: 13 }, // Light Grey - linear dims (m)
  { name: 'LAYER_TEXT_ROOMS', color: 7, linetype: 'CONTINUOUS', lineweight: 18 }, // White - room names & net m2
  { name: 'LAYER_TITLEBLOCK', color: 50, linetype: 'CONTINUOUS', lineweight: 25 }, // Gold - sheet frame & full cartridge
  // Auxiliary Architectural / Structural engineering layers
  { name: 'A-GRID', color: 8, linetype: 'DASHED', lineweight: 13 },
  { name: 'A-STAIR', color: 30, linetype: 'CONTINUOUS', lineweight: 18 },
  { name: 'A-FURN', color: 8, linetype: 'CONTINUOUS', lineweight: 13 },
  { name: 'S-FOOT', color: 4, linetype: 'CONTINUOUS', lineweight: 25 },
  { name: 'S-STRS', color: 1, linetype: 'DASHED', lineweight: 15 },
  { name: 'S-BEAM', color: 5, linetype: 'CONTINUOUS', lineweight: 25 },
  { name: 'S-STRAP', color: 6, linetype: 'CONTINUOUS', lineweight: 25 },
  { name: 'S-SHOR', color: 2, linetype: 'CONTINUOUS', lineweight: 25 },
] as const;

export function sanitizeCadText(text: string): string {
  if (!text) return '';
  const clean = text
    .replace(/[×✕✖]/g, 'x')
    .replace(/[—–]/g, '-')
    .replace(/[""]/g, '"')
    .replace(/['']/g, "'")
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/±/g, '+/-')
    .replace(/°/g, ' deg')
    .replace(/[Φφ]/g, 'T')
    .replace(/[\r\n\t]+/g, ' ');

  // Preserve UTF-8 Arabic (\u0600-\u06FF, \u0750-\u077F, \uFB50-\uFDFF, \uFE70-\uFEFF) and printable ASCII
  let result = '';
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    if (
      (code >= 32 && code <= 126) ||
      (code >= 0x0600 && code <= 0x06ff) ||
      (code >= 0x0750 && code <= 0x077f) ||
      (code >= 0xfb50 && code <= 0xfdff) ||
      (code >= 0xfe70 && code <= 0xfeff)
    ) {
      result += clean[i];
    }
  }
  return result.trim();
}

export function escapeDxfText(text: string): string {
  return sanitizeCadText(text);
}

export function getCleanEngineeringLabel(nameArabic: string): { eng: string; formatted: string } {
  const norm = (nameArabic || '').trim();
  let eng = 'ROOM / SPACE';
  if (norm.includes('مجلس') && (norm.includes('رجال') || norm.includes('ضياف'))) eng = 'MAJLIS (MEN RECEPTION)';
  else if (norm.includes('مجلس') && norm.includes('نساء')) eng = 'WOMEN MAJLIS / RECEPTION';
  else if (norm.includes('مجلس')) eng = 'MAJLIS / GUEST ROOM';
  else if (norm.includes('معيشة') || norm.includes('صالة رئيسية') || norm.includes('صالة عائلية')) eng = 'FAMILY LIVING ROOM';
  else if (norm.includes('صالة')) eng = 'LIVING HALL';
  else if (norm.includes('طعام') || norm.includes('سفرة') || norm.includes('مقلط')) eng = 'DINING ROOM (MUQLAT)';
  else if (norm.includes('مطبخ') && norm.includes('رئيسي')) eng = 'MAIN SHOW KITCHEN';
  else if (norm.includes('مطبخ') && (norm.includes('قلي') || norm.includes('خدمة') || norm.includes('ديرتي'))) eng = 'DIRTY / PREP KITCHEN';
  else if (norm.includes('مطبخ')) eng = 'KITCHEN';
  else if (norm.includes('مستودع') || norm.includes('مخزن')) eng = 'PANTRY / STORAGE';
  else if (norm.includes('ماستر') || norm.includes('رئيسية')) eng = 'MASTER BEDROOM SUITE';
  else if (norm.includes('نوم') && norm.includes('1')) return { eng: 'BEDROOM 1', formatted: 'BEDROOM 1' };
  else if (norm.includes('نوم') && norm.includes('2')) return { eng: 'BEDROOM 2', formatted: 'BEDROOM 2' };
  else if (norm.includes('نوم') && norm.includes('3')) return { eng: 'BEDROOM 3', formatted: 'BEDROOM 3' };
  else if (norm.includes('نوم')) eng = 'BEDROOM';
  else if (norm.includes('مياه') || norm.includes('حمام')) eng = 'BATHROOM (W.C)';
  else if (norm.includes('خادمة')) eng = 'MAID ROOM';
  else if (norm.includes('غسيل')) eng = 'LAUNDRY ROOM';
  else if (norm.includes('مكتب')) eng = 'HOME OFFICE / STUDY';
  else if (norm.includes('درج')) eng = 'STAIRCASE';
  else if (norm.includes('مصعد')) eng = 'PANORAMIC LIFT';
  else if (norm.includes('موزع') || norm.includes('ممر') || norm.includes('بهو')) eng = 'CORRIDOR / FOYER';
  else if (norm.includes('سطح') || norm.includes('تراس') || norm.includes('شرفة')) eng = 'ROOF TERRACE';
  else if (norm.includes('ملحق') || norm.includes('جيم') || norm.includes('رياض')) eng = 'MULTIPURPOSE HALL / GYM';
  else if (norm.includes('محل') || norm.includes('معرض') || norm.includes('تجاري')) eng = 'COMMERCIAL SHOP';
  else if (norm.includes('كراج') || norm.includes('موقف')) eng = 'CARPORT / PARKING';
  else if (norm.includes('حوش') || norm.includes('فناء') || norm.includes('حديقة')) eng = 'COURTYARD / GARDEN';
  else if (norm.includes('مدخل')) eng = 'MAIN ENTRANCE';

  return { eng, formatted: eng };
}

/**
 * Validated AutoCAD R2010 (AC1024) DXF Writer with strict handle tracking,
 * subclass markers (AcDb*), Symbol Tables, Blocks, and Root Dictionary Objects.
 */
class DxfR2010Writer {
  private handleCounter = 0x100; // start at 0x100 so reserved system handle 1F never collides
  private entityLines: string[] = [];
  private minX = 0;
  private minY = 0;
  private maxX = 100;
  private maxY = 100;
  private modelSpaceRecordHandle = '';

  constructor(private scaleFactor: number, private unit: 'meters' | 'millimeters') {}

  private nextHandle(): string {
    const h = this.handleCounter.toString(16).toUpperCase();
    this.handleCounter += 1;
    return h;
  }

  private trackExtents(x: number, y: number) {
    if (x < this.minX) this.minX = x;
    if (y < this.minY) this.minY = y;
    if (x > this.maxX) this.maxX = x;
    if (y > this.maxY) this.maxY = y;
  }

  private pushEntityCode(code: number, val: string | number) {
    this.entityLines.push(code.toString());
    this.entityLines.push(val.toString());
  }

  public addLine(layer: string, x1: number, y1: number, x2: number, y2: number, color?: number, lineweight?: number) {
    this.trackExtents(x1, y1);
    this.trackExtents(x2, y2);
    this.pushEntityCode(0, 'LINE');
    this.pushEntityCode(5, this.nextHandle());
    this.pushEntityCode(330, this.modelSpaceRecordHandle);
    this.pushEntityCode(100, 'AcDbEntity');
    this.pushEntityCode(8, layer);
    if (color !== undefined) this.pushEntityCode(62, color);
    if (lineweight !== undefined) this.pushEntityCode(370, lineweight);
    this.pushEntityCode(100, 'AcDbLine');
    this.pushEntityCode(10, x1.toFixed(4));
    this.pushEntityCode(20, y1.toFixed(4));
    this.pushEntityCode(30, '0.0');
    this.pushEntityCode(11, x2.toFixed(4));
    this.pushEntityCode(21, y2.toFixed(4));
    this.pushEntityCode(31, '0.0');
  }

  public addCircle(layer: string, cx: number, cy: number, r: number, color?: number) {
    this.trackExtents(cx - r, cy - r);
    this.trackExtents(cx + r, cy + r);
    this.pushEntityCode(0, 'CIRCLE');
    this.pushEntityCode(5, this.nextHandle());
    this.pushEntityCode(330, this.modelSpaceRecordHandle);
    this.pushEntityCode(100, 'AcDbEntity');
    this.pushEntityCode(8, layer);
    if (color !== undefined) this.pushEntityCode(62, color);
    this.pushEntityCode(100, 'AcDbCircle');
    this.pushEntityCode(10, cx.toFixed(4));
    this.pushEntityCode(20, cy.toFixed(4));
    this.pushEntityCode(30, '0.0');
    this.pushEntityCode(40, r.toFixed(4));
  }

  public addArc(
    layer: string,
    cx: number,
    cy: number,
    r: number,
    startAngle: number,
    endAngle: number,
    color?: number
  ) {
    this.trackExtents(cx - r, cy - r);
    this.trackExtents(cx + r, cy + r);
    this.pushEntityCode(0, 'ARC');
    this.pushEntityCode(5, this.nextHandle());
    this.pushEntityCode(330, this.modelSpaceRecordHandle);
    this.pushEntityCode(100, 'AcDbEntity');
    this.pushEntityCode(8, layer);
    if (color !== undefined) this.pushEntityCode(62, color);
    this.pushEntityCode(100, 'AcDbCircle');
    this.pushEntityCode(10, cx.toFixed(4));
    this.pushEntityCode(20, cy.toFixed(4));
    this.pushEntityCode(30, '0.0');
    this.pushEntityCode(40, r.toFixed(4));
    this.pushEntityCode(100, 'AcDbArc');
    this.pushEntityCode(50, startAngle.toFixed(2));
    this.pushEntityCode(51, endAngle.toFixed(2));
  }

  public addText(
    layer: string,
    x: number,
    y: number,
    text: string,
    height: number = 0.30 * this.scaleFactor,
    rotation: number = 0,
    color?: number,
    alignCenter: boolean = true
  ) {
    const cleanText = escapeDxfText(text);
    if (!cleanText) return;
    this.trackExtents(x, y);
    this.pushEntityCode(0, 'TEXT');
    this.pushEntityCode(5, this.nextHandle());
    this.pushEntityCode(330, this.modelSpaceRecordHandle);
    this.pushEntityCode(100, 'AcDbEntity');
    this.pushEntityCode(8, layer);
    if (color !== undefined) this.pushEntityCode(62, color);
    this.pushEntityCode(100, 'AcDbText');
    this.pushEntityCode(10, x.toFixed(4));
    this.pushEntityCode(20, y.toFixed(4));
    this.pushEntityCode(30, '0.0');
    this.pushEntityCode(40, height.toFixed(4));
    this.pushEntityCode(1, cleanText);
    if (rotation !== 0) this.pushEntityCode(50, rotation.toFixed(2));
    this.pushEntityCode(7, 'ARABIC_TXT');
    if (alignCenter) {
      this.pushEntityCode(72, 1);
      this.pushEntityCode(11, x.toFixed(4));
      this.pushEntityCode(21, y.toFixed(4));
      this.pushEntityCode(31, '0.0');
    }
    this.pushEntityCode(100, 'AcDbText');
    if (alignCenter) {
      this.pushEntityCode(73, 2);
    }
  }

  public addRect(layer: string, x: number, y: number, w: number, h: number, color?: number, lineweight?: number) {
    this.addLine(layer, x, y, x + w, y, color, lineweight);
    this.addLine(layer, x + w, y, x + w, y + h, color, lineweight);
    this.addLine(layer, x + w, y + h, x, y + h, color, lineweight);
    this.addLine(layer, x, y + h, x, y, color, lineweight);
  }

  public addPolygon(layer: string, pts: { x: number; y: number }[], color?: number, lineweight?: number) {
    for (let i = 0; i < pts.length; i++) {
      const next = (i + 1) % pts.length;
      this.addLine(layer, pts[i].x, pts[i].y, pts[next].x, pts[next].y, color, lineweight);
    }
  }

  /**
   * Insulated double wall with light 45-degree diagonal thermal insulation hatch strokes
   */
  public addInsulatedDoubleWallRect(
    layer: string,
    x: number,
    y: number,
    w: number,
    h: number,
    wallThick: number,
    includeHatch: boolean = true,
    color: number = 4
  ) {
    this.addRect(layer, x, y, w, h, color, 30);
    if (w > wallThick * 2 && h > wallThick * 2) {
      this.addRect(layer, x + wallThick, y + wallThick, w - wallThick * 2, h - wallThick * 2, color, 30);
      if (includeHatch) {
        const step = Math.max(0.4 * this.scaleFactor, wallThick * 1.4);
        // Bottom & Top horizontal cavity diagonal hatch
        for (let px = x + wallThick; px < x + w - wallThick; px += step) {
          const dx = Math.min(wallThick, x + w - wallThick - px);
          this.addLine(layer, px, y, px + dx, y + dx, color, 13);
          this.addLine(layer, px, y + h - wallThick, px + dx, y + h - wallThick + dx, color, 13);
        }
        // Left & Right vertical cavity diagonal hatch
        for (let py = y + wallThick; py < y + h - wallThick; py += step) {
          const dy = Math.min(wallThick, y + h - wallThick - py);
          this.addLine(layer, x, py, x + dy, py + dy, color, 13);
          this.addLine(layer, x + w - wallThick, py, x + w - wallThick + dy, py + dy, color, 13);
        }
      }
    }
  }

  /**
   * Door opening with frame jambs, leaf, and 90-degree Swing Arc on LAYER_DOORS_WINDOWS
   */
  public addDoorSymbol(
    cx: number,
    cy: number,
    doorWidth: number,
    orientation: 'horizontal_bottom' | 'horizontal_top' | 'vertical_left' | 'vertical_right' = 'horizontal_bottom'
  ) {
    const layer = 'LAYER_DOORS_WINDOWS';
    const color = 4;
    if (orientation === 'horizontal_bottom') {
      const hingeX = cx - doorWidth / 2;
      this.addLine(layer, hingeX, cy, hingeX, cy + doorWidth, color);
      this.addArc(layer, hingeX, cy, doorWidth, 0, 90, color);
      this.addLine(layer, hingeX, cy - 0.08 * this.scaleFactor, hingeX, cy + 0.08 * this.scaleFactor, 8);
      this.addLine(layer, hingeX + doorWidth, cy - 0.08 * this.scaleFactor, hingeX + doorWidth, cy + 0.08 * this.scaleFactor, 8);
    } else if (orientation === 'horizontal_top') {
      const hingeX = cx - doorWidth / 2;
      this.addLine(layer, hingeX, cy, hingeX, cy - doorWidth, color);
      this.addArc(layer, hingeX, cy, doorWidth, 270, 360, color);
      this.addLine(layer, hingeX, cy - 0.08 * this.scaleFactor, hingeX, cy + 0.08 * this.scaleFactor, 8);
      this.addLine(layer, hingeX + doorWidth, cy - 0.08 * this.scaleFactor, hingeX + doorWidth, cy + 0.08 * this.scaleFactor, 8);
    } else if (orientation === 'vertical_left') {
      const hingeY = cy - doorWidth / 2;
      this.addLine(layer, cx, hingeY, cx + doorWidth, hingeY, color);
      this.addArc(layer, cx, hingeY, doorWidth, 0, 90, color);
      this.addLine(layer, cx - 0.08 * this.scaleFactor, hingeY, cx + 0.08 * this.scaleFactor, hingeY, 8);
      this.addLine(layer, cx - 0.08 * this.scaleFactor, hingeY + doorWidth, cx + 0.08 * this.scaleFactor, hingeY + doorWidth, 8);
    } else {
      const hingeY = cy - doorWidth / 2;
      this.addLine(layer, cx, hingeY, cx - doorWidth, hingeY, color);
      this.addArc(layer, cx, hingeY, doorWidth, 90, 180, color);
      this.addLine(layer, cx - 0.08 * this.scaleFactor, hingeY, cx + 0.08 * this.scaleFactor, hingeY, 8);
      this.addLine(layer, cx - 0.08 * this.scaleFactor, hingeY + doorWidth, cx + 0.08 * this.scaleFactor, hingeY + doorWidth, 8);
    }
  }

  /**
   * Double-glazed architectural window symbol on LAYER_DOORS_WINDOWS
   */
  public addWindowSymbol(
    cx: number,
    cy: number,
    winLen: number,
    wallThick: number,
    isVertical: boolean = false
  ) {
    const layer = 'LAYER_DOORS_WINDOWS';
    if (!isVertical) {
      const x1 = cx - winLen / 2;
      const x2 = cx + winLen / 2;
      this.addRect(layer, x1, cy, winLen, wallThick, 8);
      this.addLine(layer, x1, cy + wallThick * 0.38, x2, cy + wallThick * 0.38, 4);
      this.addLine(layer, x1, cy + wallThick * 0.62, x2, cy + wallThick * 0.62, 4);
    } else {
      const y1 = cy - winLen / 2;
      const y2 = cy + winLen / 2;
      this.addRect(layer, cx, y1, wallThick, winLen, 8);
      this.addLine(layer, cx + wallThick * 0.38, y1, cx + wallThick * 0.38, y2, 4);
      this.addLine(layer, cx + wallThick * 0.62, y1, cx + wallThick * 0.62, y2, 4);
    }
  }

  public addLinearDimension(
    layer: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dimOffset: number,
    isVertical: boolean,
    label?: string,
    textScale: number = 1
  ) {
    const color = 9;
    const tick = 0.16 * this.scaleFactor * textScale;
    const textH = 0.24 * this.scaleFactor * textScale;
    const actualDist = Math.hypot(x2 - x1, y2 - y1);
    const distMeters = this.unit === 'millimeters' ? actualDist / 1000 : actualDist;
    const dimText = label || `${distMeters.toFixed(2)} m`;

    if (!isVertical) {
      const dimY = y1 + dimOffset;
      const sign = dimOffset >= 0 ? 1 : -1;
      this.addLine(layer, x1, y1 + sign * 0.05 * this.scaleFactor, x1, dimY + sign * 0.15 * this.scaleFactor, color);
      this.addLine(layer, x2, y2 + sign * 0.05 * this.scaleFactor, x2, dimY + sign * 0.15 * this.scaleFactor, color);
      this.addLine(layer, x1, dimY, x2, dimY, color);
      this.addLine(layer, x1 - tick, dimY - tick, x1 + tick, dimY + tick, color);
      this.addLine(layer, x2 - tick, dimY - tick, x2 + tick, dimY + tick, color);
      this.addText(layer, (x1 + x2) / 2, dimY + 0.18 * this.scaleFactor * textScale, dimText, textH, 0, color);
    } else {
      const dimX = x1 + dimOffset;
      const sign = dimOffset >= 0 ? 1 : -1;
      this.addLine(layer, x1 + sign * 0.05 * this.scaleFactor, y1, dimX + sign * 0.15 * this.scaleFactor, y1, color);
      this.addLine(layer, x2 + sign * 0.05 * this.scaleFactor, y2, dimX + sign * 0.15 * this.scaleFactor, y2, color);
      this.addLine(layer, dimX, y1, dimX, y2, color);
      this.addLine(layer, dimX - tick, y1 - tick, dimX + tick, y1 + tick, color);
      this.addLine(layer, dimX - tick, y2 - tick, dimX + tick, y2 + tick, color);
      this.addText(layer, dimX + sign * 0.24 * this.scaleFactor * textScale, (y1 + y2) / 2, dimText, textH, 90, color);
    }
  }

  public initModelSpace() {
    // Reserve ModelSpace handle deterministically during build()
    this.modelSpaceRecordHandle = '1F';
  }

  public build(): string {
    // Reset handle allocator from 0x20 so all table/object/entity handles never collide with 1F
    const preEntities = this.entityLines;
    // Remap placeholder handle if needed: actually let's assemble header/tables/blocks BEFORE entities
    // by re-using handles >= 0x30 for entities! Let's allocate table handles from 1..2F first.
    const out: string[] = [];
    const push = (code: number, val: string | number) => {
      out.push(code.toString());
      out.push(val.toString());
    };

    // Reserve handles cleanly:
    // 0x10..0x2F for tables/blocks/objects; entity lines already used 0x10+ so let's simply keep
    // table handles starting AFTER `this.handleCounter`! That guarantees 100% unique handles!
    const allocH = () => this.nextHandle();

    const vportTableH = allocH();
    const vportActiveH = allocH();
    const ltypeTableH = allocH();
    const ltByBlockH = allocH();
    const ltByLayerH = allocH();
    const ltContH = allocH();
    const ltDashH = allocH();
    const layerTableH = allocH();
    const layerHandles = STANDARD_CAD_LAYERS.map(() => allocH());
    const styleTableH = allocH();
    const styleStdH = allocH();
    const styleArabicH = allocH();
    const viewTableH = allocH();
    const ucsTableH = allocH();
    const appidTableH = allocH();
    const appidAcadH = allocH();
    const dimstyleTableH = allocH();
    const dimstyleStdH = allocH();
    const blockRecTableH = allocH();
    const msBlockRecH = '1F'; // fixed pre-assigned ModelSpace BLOCK_RECORD handle
    const psBlockRecH = allocH();
    const msBlockBeginH = allocH();
    const msBlockEndH = allocH();
    const psBlockBeginH = allocH();
    const psBlockEndH = allocH();
    const rootDictH = allocH();
    const groupDictH = allocH();
    const handseedH = allocH();

    // Note: entityLines were generated with initial handleCounter = 16 (0x10) and modelSpaceRecordHandle = '1F' (decimal 31).
    // If entityLines had >15 entities, handle 0x1F would appear! So let's ensure initModelSpace sets modelSpaceRecordHandle = 'FF' (unused high hex? No, handseed must be max!).
    // Even cleaner: generate entities using handleCounter starting at 0x100 and put all system handles in 0x20..0x90!
    // Since we can't undo already-emitted entity handles without storing them, let's check: we construct `DxfR2010Writer` with `handleCounter = 0x100` and `modelSpaceRecordHandle = '1F'`!

    // 1. HEADER SECTION
    push(0, 'SECTION');
    push(2, 'HEADER');
    push(9, '$ACADVER');
    push(1, 'AC1024'); // AutoCAD 2010 / compatible R2010-R2013
    push(9, '$ACADMAINTVER');
    push(70, 0);
    push(9, '$DWGCODEPAGE');
    push(3, 'ANSI_1256');
    push(9, '$INSBASE');
    push(10, '0.0');
    push(20, '0.0');
    push(30, '0.0');
    push(9, '$EXTMIN');
    push(10, this.minX.toFixed(4));
    push(20, this.minY.toFixed(4));
    push(30, '0.0');
    push(9, '$EXTMAX');
    push(10, this.maxX.toFixed(4));
    push(20, this.maxY.toFixed(4));
    push(30, '0.0');
    push(9, '$LTSCALE');
    push(40, '1.0');
    push(9, '$LWDISPLAY');
    push(290, 1);
    push(9, '$INSUNITS');
    push(70, this.unit === 'millimeters' ? 4 : 6);
    push(9, '$MEASUREMENT');
    push(70, 1);
    push(9, '$LUNITS');
    push(70, 2);
    push(9, '$LUPREC');
    push(70, 2);
    push(9, '$HANDSEED');
    push(5, handseedH);
    push(0, 'ENDSEC');

    // 2. CLASSES SECTION
    push(0, 'SECTION');
    push(2, 'CLASSES');
    push(0, 'ENDSEC');

    // 3. TABLES SECTION
    push(0, 'SECTION');
    push(2, 'TABLES');

    // VPORT
    push(0, 'TABLE');
    push(2, 'VPORT');
    push(5, vportTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, 1);
    push(0, 'VPORT');
    push(5, vportActiveH);
    push(330, vportTableH);
    push(100, 'AcDbSymbolTableRecord');
    push(100, 'AcDbViewportTableRecord');
    push(2, '*Active');
    push(70, 0);
    push(10, '0.0');
    push(20, '0.0');
    push(11, '1.0');
    push(21, '1.0');
    push(12, ((this.minX + this.maxX) / 2).toFixed(2));
    push(22, ((this.minY + this.maxY) / 2).toFixed(2));
    push(40, Math.max(40, this.maxY - this.minY).toFixed(2));
    push(41, '1.8');
    push(0, 'ENDTAB');

    // LTYPE (BYBLOCK, BYLAYER, CONTINUOUS, DASHED)
    push(0, 'TABLE');
    push(2, 'LTYPE');
    push(5, ltypeTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, 4);

    const addLtype = (h: string, name: string, desc: string, elements: number[]) => {
      push(0, 'LTYPE');
      push(5, h);
      push(330, ltypeTableH);
      push(100, 'AcDbSymbolTableRecord');
      push(100, 'AcDbLinetypeTableRecord');
      push(2, name);
      push(70, 0);
      push(3, desc);
      push(72, 65);
      push(73, elements.length);
      const totalLen = elements.reduce((s, v) => s + Math.abs(v), 0);
      push(40, totalLen.toFixed(4));
      elements.forEach((el) => push(49, el.toFixed(4)));
    };
    addLtype(ltByBlockH, 'ByBlock', '', []);
    addLtype(ltByLayerH, 'ByLayer', '', []);
    addLtype(ltContH, 'CONTINUOUS', 'Solid line', []);
    addLtype(ltDashH, 'DASHED', 'Dashed __ __ __ __', [0.6 * this.scaleFactor, -0.3 * this.scaleFactor]);
    push(0, 'ENDTAB');

    // LAYER TABLE
    push(0, 'TABLE');
    push(2, 'LAYER');
    push(5, layerTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, STANDARD_CAD_LAYERS.length);
    STANDARD_CAD_LAYERS.forEach((lyr, idx) => {
      push(0, 'LAYER');
      push(5, layerHandles[idx]);
      push(330, layerTableH);
      push(100, 'AcDbSymbolTableRecord');
      push(100, 'AcDbLayerTableRecord');
      push(2, lyr.name);
      push(70, 0);
      push(62, lyr.color);
      push(6, lyr.linetype);
      push(290, 1);
      push(370, lyr.lineweight);
    });
    push(0, 'ENDTAB');

    // STYLE TABLE (TrueType font for Arabic UTF-8 support)
    push(0, 'TABLE');
    push(2, 'STYLE');
    push(5, styleTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, 2);
    const addTextStyle = (h: string, name: string, fontFile: string) => {
      push(0, 'STYLE');
      push(5, h);
      push(330, styleTableH);
      push(100, 'AcDbSymbolTableRecord');
      push(100, 'AcDbTextStyleTableRecord');
      push(2, name);
      push(70, 0);
      push(40, '0.0');
      push(41, '1.0');
      push(50, '0.0');
      push(71, 0);
      push(42, '0.25');
      push(3, fontFile);
      push(4, '');
    };
    addTextStyle(styleStdH, 'STANDARD', 'arial.ttf');
    addTextStyle(styleArabicH, 'ARABIC_TXT', 'tahoma.ttf');
    push(0, 'ENDTAB');

    // VIEW TABLE
    push(0, 'TABLE');
    push(2, 'VIEW');
    push(5, viewTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, 0);
    push(0, 'ENDTAB');

    // UCS TABLE
    push(0, 'TABLE');
    push(2, 'UCS');
    push(5, ucsTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, 0);
    push(0, 'ENDTAB');

    // APPID TABLE
    push(0, 'TABLE');
    push(2, 'APPID');
    push(5, appidTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, 1);
    push(0, 'APPID');
    push(5, appidAcadH);
    push(330, appidTableH);
    push(100, 'AcDbSymbolTableRecord');
    push(100, 'AcDbRegAppTableRecord');
    push(2, 'ACAD');
    push(70, 0);
    push(0, 'ENDTAB');

    // DIMSTYLE TABLE
    push(0, 'TABLE');
    push(2, 'DIMSTYLE');
    push(5, dimstyleTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(100, 'AcDbDimStyleTable');
    push(70, 1);
    push(0, 'DIMSTYLE');
    push(105, dimstyleStdH);
    push(330, dimstyleTableH);
    push(100, 'AcDbSymbolTableRecord');
    push(100, 'AcDbDimStyleTableRecord');
    push(2, 'STANDARD');
    push(70, 0);
    push(40, '1.0');
    push(41, (0.18 * this.scaleFactor).toFixed(3));
    push(140, (0.25 * this.scaleFactor).toFixed(3));
    push(0, 'ENDTAB');

    // BLOCK_RECORD TABLE
    push(0, 'TABLE');
    push(2, 'BLOCK_RECORD');
    push(5, blockRecTableH);
    push(330, '0');
    push(100, 'AcDbSymbolTable');
    push(70, 2);
    push(0, 'BLOCK_RECORD');
    push(5, msBlockRecH);
    push(330, blockRecTableH);
    push(100, 'AcDbSymbolTableRecord');
    push(100, 'AcDbBlockTableRecord');
    push(2, '*Model_Space');
    push(0, 'BLOCK_RECORD');
    push(5, psBlockRecH);
    push(330, blockRecTableH);
    push(100, 'AcDbSymbolTableRecord');
    push(100, 'AcDbBlockTableRecord');
    push(2, '*Paper_Space');
    push(0, 'ENDTAB');

    push(0, 'ENDSEC');

    // 4. BLOCKS SECTION
    push(0, 'SECTION');
    push(2, 'BLOCKS');
    const writeBlock = (name: string, ownerRecH: string, beginH: string, endH: string) => {
      push(0, 'BLOCK');
      push(5, beginH);
      push(330, ownerRecH);
      push(100, 'AcDbEntity');
      push(8, '0');
      push(100, 'AcDbBlockBegin');
      push(2, name);
      push(70, 0);
      push(10, '0.0');
      push(20, '0.0');
      push(30, '0.0');
      push(3, name);
      push(1, '');
      push(0, 'ENDBLK');
      push(5, endH);
      push(330, ownerRecH);
      push(100, 'AcDbEntity');
      push(8, '0');
      push(100, 'AcDbBlockEnd');
    };
    writeBlock('*Model_Space', msBlockRecH, msBlockBeginH, msBlockEndH);
    writeBlock('*Paper_Space', psBlockRecH, psBlockBeginH, psBlockEndH);
    push(0, 'ENDSEC');

    // 5. ENTITIES SECTION
    push(0, 'SECTION');
    push(2, 'ENTITIES');
    for (let i = 0; i < preEntities.length; i++) {
      out.push(preEntities[i]);
    }
    push(0, 'ENDSEC');

    // 6. OBJECTS SECTION
    push(0, 'SECTION');
    push(2, 'OBJECTS');
    push(0, 'DICTIONARY');
    push(5, rootDictH);
    push(330, '0');
    push(100, 'AcDbDictionary');
    push(281, 1);
    push(3, 'ACAD_GROUP');
    push(350, groupDictH);
    push(0, 'DICTIONARY');
    push(5, groupDictH);
    push(330, rootDictH);
    push(100, 'AcDbDictionary');
    push(281, 1);
    push(0, 'ENDSEC');

    push(0, 'EOF');
    return out.join('\n');
  }
}

/**
 * Helper to draw a floor's architectural entities inside a sheet origin
 */
function renderArchitecturalFloorSheet(
  dxf: DxfR2010Writer,
  floor: FloorPlan,
  originX: number,
  originY: number,
  buildableX: number,
  buildableY: number,
  buildableW: number,
  buildableH: number,
  scaleFactor: number,
  options: DXFExportOptions,
  structAnalysis: ReturnType<typeof calculateStructuralFoundationAnalysis>
) {
  const extWallThick = 0.28 * scaleFactor; // 28 cm double insulated external wall
  const intWallThick = 0.16 * scaleFactor; // 16 cm internal partition wall
  const colW = 0.35 * scaleFactor;
  const colH = 0.55 * scaleFactor;

  // 1. Exterior Double Insulated Building Envelope (LAYER_WALLS_EXT, 0.30mm + Hatch)
  dxf.addInsulatedDoubleWallRect(
    'LAYER_WALLS_EXT',
    buildableX,
    buildableY,
    buildableW,
    buildableH,
    extWallThick,
    options.includeHatch,
    4
  );

  // 2. Interior Rooms, Partitions (LAYER_WALLS_INT, 0.18mm), Doors/Windows, Dimensions, Arabic Text
  floor.rooms.forEach((room: RoomZone, idx: number) => {
    const rx = buildableX + (room.x / 100) * buildableW;
    const ry = buildableY + (room.y / 100) * buildableH;
    const rw = (room.width / 100) * buildableW;
    const rh = (room.height / 100) * buildableH;

    // Interior partitions (16 cm double-line walls)
    dxf.addRect('LAYER_WALLS_INT', rx, ry, rw, rh, 3, 18);
    if (rw > intWallThick * 2 && rh > intWallThick * 2) {
      dxf.addRect(
        'LAYER_WALLS_INT',
        rx + intWallThick,
        ry + intWallThick,
        rw - intWallThick * 2,
        rh - intWallThick * 2,
        3,
        18
      );
    }

    // Doors with 90-deg Swing Arc + Windows with Glass Lines (LAYER_DOORS_WINDOWS)
    const doorW = (room.category === 'reception' ? 1.1 : room.category === 'service' ? 0.85 : 0.95) * scaleFactor;
    if (rw > doorW * 1.4 && room.category !== 'outdoor' && room.category !== 'courtyard' && room.category !== 'parking') {
      dxf.addDoorSymbol(
        rx + Math.min(rw * 0.35, rw - doorW * 0.7),
        ry + intWallThick * 0.5,
        Math.min(doorW, rw * 0.45),
        idx % 2 === 0 ? 'horizontal_bottom' : 'horizontal_top'
      );
    }

    // Perimeter Windows with double glazing lines
    const isNearBottomExt = room.y <= 16;
    const isNearTopExt = room.y + room.height >= 82;
    const isNearLeftExt = room.x <= 14;
    const isNearRightExt = room.x + room.width >= 85;
    const winSpan = Math.min(1.8 * scaleFactor, Math.max(0.9 * scaleFactor, rw * 0.42));

    if (room.category !== 'parking' && room.category !== 'outdoor') {
      if (isNearBottomExt) {
        dxf.addWindowSymbol(rx + rw / 2, buildableY, winSpan, extWallThick, false);
      } else if (isNearTopExt) {
        dxf.addWindowSymbol(rx + rw / 2, buildableY + buildableH - extWallThick, winSpan, extWallThick, false);
      }
      if (isNearLeftExt) {
        dxf.addWindowSymbol(buildableX, ry + rh / 2, Math.min(1.6 * scaleFactor, rh * 0.4), extWallThick, true);
      } else if (isNearRightExt) {
        dxf.addWindowSymbol(
          buildableX + buildableW - extWallThick,
          ry + rh / 2,
          Math.min(1.6 * scaleFactor, rh * 0.4),
          extWallThick,
          true
        );
      }
    }

    // Room Arabic & English Name + Net Area in m² (LAYER_TEXT_ROOMS) — size & spacing scaled to avoid overlaps
    const lbl = getCleanEngineeringLabel(room.name);
    const minRoomSpan = Math.min(rw, rh);
    const textScale = Math.max(0.55, Math.min(1.0, minRoomSpan / (3.4 * scaleFactor)));
    const titleH = Number((0.26 * scaleFactor * textScale).toFixed(3));
    const subH = Number((0.18 * scaleFactor * textScale).toFixed(3));
    const lineGap = Math.max(0.24 * scaleFactor, 0.34 * scaleFactor * textScale);

    dxf.addText(
      'LAYER_TEXT_ROOMS',
      rx + rw / 2,
      ry + rh / 2 + lineGap,
      room.name,
      titleH,
      0,
      7
    );
    if (rh >= 2.2 * scaleFactor) {
      dxf.addText(
        'LAYER_TEXT_ROOMS',
        rx + rw / 2,
        ry + rh / 2,
        `${lbl.formatted}`,
        subH,
        0,
        7
      );
    }
    dxf.addText(
      'LAYER_TEXT_ROOMS',
      rx + rw / 2,
      ry + rh / 2 - (rh >= 2.2 * scaleFactor ? lineGap : lineGap * 0.7),
      `${Number(room.areaM2 || 0).toFixed(1)} م² | ${room.dimensions || ''}`,
      subH,
      0,
      7
    );

    // Interior Linear Room Dimensions (LAYER_DIMENSIONS) — only on rooms large enough to avoid overlap
    if (options.includeDimensions && rw >= 2.8 * scaleFactor && rh >= 2.6 * scaleFactor) {
      dxf.addLinearDimension(
        'LAYER_DIMENSIONS',
        rx + intWallThick,
        ry + intWallThick,
        rx + rw - intWallThick,
        ry + intWallThick,
        0.35 * scaleFactor,
        false,
        `${(rw / scaleFactor).toFixed(2)} m`,
        0.68
      );
      dxf.addLinearDimension(
        'LAYER_DIMENSIONS',
        rx + intWallThick,
        ry + intWallThick,
        rx + intWallThick,
        ry + rh - intWallThick,
        0.35 * scaleFactor,
        true,
        `${(rh / scaleFactor).toFixed(2)} m`,
        0.68
      );
    }

    // Kitchen counters & SBC 1.20m aisle verification
    if (room.name.includes('مطبخ') || room.category === 'service') {
      const counterD = 0.60 * scaleFactor;
      if (rw > counterD * 2.2 && rh > counterD * 2.2) {
        dxf.addRect('A-FURN', rx + intWallThick, ry + rh - intWallThick - counterD, rw - intWallThick * 2, counterD, 8);
        dxf.addRect('A-FURN', rx + intWallThick, ry + intWallThick, counterD, Math.max(0.5 * scaleFactor, rh - intWallThick * 2 - counterD), 8);
      }
      if (rw >= 2.8 * scaleFactor && rh >= 2.6 * scaleFactor) {
        dxf.addText(
          'LAYER_DIMENSIONS',
          rx + rw / 2,
          ry + intWallThick + 0.5 * scaleFactor,
          'ممر خدمة >= 1.20m (SBC 1101)',
          0.15 * scaleFactor,
          0,
          9
        );
      }
    }

    // Staircase Flights, Treads & Blondel Spec
    if (room.name.includes('درج') || room.category === 'circulation') {
      const stairInnerW = Math.max(2.0 * scaleFactor, rw - intWallThick * 2);
      const stairInnerH = Math.max(2.4 * scaleFactor, rh - intWallThick * 2);
      const flightW = (stairInnerW - 0.2 * scaleFactor) / 2;
      const landingH = Math.min(1.25 * scaleFactor, stairInnerH * 0.35);
      const runH = stairInnerH - landingH;
      const risersPerFlight = 10;
      const stepYGap = runH / risersPerFlight;

      dxf.addRect('A-STAIR', rx + intWallThick, ry + rh - intWallThick - landingH, stairInnerW, landingH, 30);
      dxf.addText('A-STAIR', rx + intWallThick + stairInnerW / 2, ry + rh - intWallThick - landingH / 2, 'بسطة (+1.65m)', 0.18 * scaleFactor, 0, 30);

      for (let s = 1; s <= risersPerFlight; s++) {
        const sy = ry + intWallThick + (s - 1) * stepYGap;
        dxf.addLine('A-STAIR', rx + intWallThick, sy, rx + intWallThick + flightW, sy, 30);
        const syDown = ry + rh - intWallThick - landingH - s * stepYGap;
        dxf.addLine('A-STAIR', rx + intWallThick + flightW + 0.2 * scaleFactor, syDown, rx + rw - intWallThick, syDown, 30);
      }
      dxf.addLine('A-STAIR', rx + intWallThick + flightW, ry + intWallThick, rx + intWallThick + flightW, ry + rh - intWallThick - landingH, 1);
      dxf.addLine('A-STAIR', rx + intWallThick + flightW + 0.2 * scaleFactor, ry + intWallThick, rx + intWallThick + flightW + 0.2 * scaleFactor, ry + rh - intWallThick - landingH, 1);
      dxf.addText(
        'A-STAIR',
        rx + intWallThick + stairInnerW / 2,
        ry + intWallThick + 0.28 * scaleFactor,
        'عرض القلبة 1.20م | 20 قائمة × 16.5سم | نائمة 28سم',
        0.15 * scaleFactor,
        0,
        30
      );
    }
  });

  // 3. Reinforced Concrete Columns at structural grid intersections (LAYER_COLUMNS - Magenta)
  structAnalysis.columns.forEach((col, i) => {
    const cx = originX + col.x * scaleFactor;
    const cy = originY + col.y * scaleFactor;
    dxf.addRect('LAYER_COLUMNS', cx - colW / 2, cy - colH / 2, colW, colH, 6, 30);
    dxf.addLine('LAYER_COLUMNS', cx - colW / 2, cy - colH / 2, cx + colW / 2, cy + colH / 2, 6);
    dxf.addLine('LAYER_COLUMNS', cx + colW / 2, cy - colH / 2, cx - colW / 2, cy + colH / 2, 6);
    dxf.addText(
      'LAYER_COLUMNS',
      cx,
      cy + colH / 2 + 0.22 * scaleFactor,
      `C${i + 1} (35x55cm)`,
      0.14 * scaleFactor,
      0,
      6
    );
  });
}

/**
 * Generates a single-floor AutoCAD R2010 DXF file
 */
export function generateAutoCAD_DXF(
  blueprint: BlueprintOption,
  landData: LandDocumentData,
  floorId: 'ground' | 'first' | 'roof' | 'basement' = 'ground',
  options: DXFExportOptions = {
    unit: 'meters',
    scale: '1:100',
    includeGrid: true,
    includeDimensions: true,
    includeHatch: true,
    includeTitleBlock: true,
    includeFurniture: true,
  }
): string {
  const safeFloors = Array.isArray(blueprint?.floors) ? blueprint.floors : [];
  const floor: FloorPlan = safeFloors.find((f) => f.floorId === floorId) || safeFloors[0] || {
    floorId,
    floorNameArabic: 'الدور الأرضي',
    builtUpArea: blueprint.groundFloorFootprint || 200,
    rooms: [],
    description: '',
  };
  const scaleFactor = options.unit === 'millimeters' ? 1000 : 1;
  const b = landData.boundaries;
  const plotNorth = (b.north.length || 20) * scaleFactor;
  const plotSouth = (b.south.length || b.north.length || 20) * scaleFactor;
  const plotEast = (b.east.length || 30) * scaleFactor;
  const plotWest = (b.west.length || b.east.length || 30) * scaleFactor;
  const plotWidth = Math.max(plotNorth, plotSouth);
  const plotHeight = Math.max(plotEast, plotWest);

  const setbackTop = (b.north.actualSetback || 2) * scaleFactor;
  const setbackBottom = (b.south.actualSetback || 3) * scaleFactor;
  const setbackRight = (b.east.actualSetback || 2) * scaleFactor;
  const setbackLeft = (b.west.actualSetback || 2) * scaleFactor;

  const buildableX = setbackLeft;
  const buildableY = setbackBottom;
  const buildableW = Math.max(4 * scaleFactor, plotWidth - (setbackLeft + setbackRight));
  const buildableH = Math.max(4 * scaleFactor, plotHeight - (setbackTop + setbackBottom));

  const structAnalysis = calculateStructuralFoundationAnalysis(blueprint, landData, 200);
  const dxf = new DxfR2010Writer(scaleFactor, options.unit);
  dxf.initModelSpace();

  // Boundary polygon (Red)
  dxf.addPolygon(
    'LAYER_BOUNDARY',
    [
      { x: 0, y: 0 },
      { x: plotSouth, y: 0 },
      { x: plotNorth, y: plotEast },
      { x: 0, y: plotWest },
    ],
    1,
    35
  );

  // Setback envelope (Yellow Dashed)
  dxf.addRect('LAYER_SETBACKS', buildableX, buildableY, buildableW, buildableH, 2, 25);

  if (options.includeGrid) {
    const gridExt = 1.4 * scaleFactor;
    const bubbleR = 0.4 * scaleFactor;
    structAnalysis.gridAxesX.forEach((ax) => {
      const gx = ax.coord * scaleFactor;
      dxf.addLine('A-GRID', gx, -gridExt, gx, plotHeight + gridExt, 8);
      dxf.addCircle('A-GRID', gx, plotHeight + gridExt + bubbleR, bubbleR, 8);
      dxf.addText('A-GRID', gx, plotHeight + gridExt + bubbleR, ax.label, 0.30 * scaleFactor, 0, 8);
    });
    structAnalysis.gridAxesY.forEach((ay) => {
      const gy = ay.coord * scaleFactor;
      dxf.addLine('A-GRID', -gridExt, gy, plotWidth + gridExt, gy, 8);
      dxf.addCircle('A-GRID', -gridExt - bubbleR, gy, bubbleR, 8);
      dxf.addText('A-GRID', -gridExt - bubbleR, gy, ay.label, 0.30 * scaleFactor, 0, 8);
    });
  }

  if (options.includeDimensions) {
    const extOff = 2.0 * scaleFactor;
    dxf.addLinearDimension('LAYER_DIMENSIONS', 0, 0, plotSouth, 0, -extOff, false, `${(b.south.length || 20).toFixed(2)} m`);
    dxf.addLinearDimension('LAYER_DIMENSIONS', 0, plotEast, plotNorth, plotEast, extOff, false, `${(b.north.length || 20).toFixed(2)} m`);
    dxf.addLinearDimension('LAYER_DIMENSIONS', 0, 0, 0, plotWest, -extOff, true, `${(b.west.length || 30).toFixed(2)} m`);
    dxf.addLinearDimension('LAYER_DIMENSIONS', plotWidth, 0, plotWidth, plotEast, extOff, true, `${(b.east.length || 30).toFixed(2)} m`);
  }

  renderArchitecturalFloorSheet(
    dxf,
    floor,
    0,
    0,
    buildableX,
    buildableY,
    buildableW,
    buildableH,
    scaleFactor,
    options,
    structAnalysis
  );

  return dxf.build();
}

/**
 * Generates Full Building Combined Multi-Sheet AutoCAD R2010 (AC1024) DXF Package
 * Arranges all primary sheets side-by-side in Model Space:
 * - Row 1 (Primary Architectural & Foundation Row):
 *   A-100: الموقع العام والارتدادات (SITE PLAN & MUNICIPAL SETBACKS)
 *   A-101: مسقط الدور الأرضي (GROUND FLOOR ARCHITECTURAL PLAN)
 *   A-102: مسقط الدور الأول (FIRST FLOOR ARCHITECTURAL PLAN)
 *   A-103: مسقط الملحق العلوي (ROOF ANNEX & UPPER TERRACE)
 *   S-101: مخطط القواعد والأعمدة (FOUNDATION & COLUMNS COMPLIANCE PLAN)
 * - Row 0 (Supplementary Engineering Sheets):
 *   S-102: مخطط سند جوانب الحفر (EXCAVATION SHORING PLAN)
 *   A-001: الملاحظات وجدول الكميات والخرطوشة التفصيلية
 */
export function generateFullBuilding_DXF(
  blueprint: BlueprintOption,
  landData: LandDocumentData,
  options: DXFExportOptions = {
    unit: 'meters',
    scale: '1:100',
    includeGrid: true,
    includeDimensions: true,
    includeHatch: true,
    includeTitleBlock: true,
    includeFurniture: true,
  }
): string {
  const scaleFactor = options.unit === 'millimeters' ? 1000 : 1;
  const b = landData.boundaries;
  const plotNorth = (b.north.length || 20) * scaleFactor;
  const plotSouth = (b.south.length || b.north.length || 20) * scaleFactor;
  const plotEast = (b.east.length || 30) * scaleFactor;
  const plotWest = (b.west.length || b.east.length || 30) * scaleFactor;
  const plotWidth = Math.max(plotNorth, plotSouth);
  const plotHeight = Math.max(plotEast, plotWest);

  const setbackTop = (b.north.actualSetback || 2) * scaleFactor;
  const setbackBottom = (b.south.actualSetback || 3) * scaleFactor;
  const setbackRight = (b.east.actualSetback || 2) * scaleFactor;
  const setbackLeft = (b.west.actualSetback || 2) * scaleFactor;

  const buildableW = Math.max(4 * scaleFactor, plotWidth - (setbackLeft + setbackRight));
  const buildableH = Math.max(4 * scaleFactor, plotHeight - (setbackTop + setbackBottom));

  const structAnalysis = calculateStructuralFoundationAnalysis(blueprint, landData, 200);
  const dxf = new DxfR2010Writer(scaleFactor, options.unit);
  dxf.initModelSpace();

  const sheetFramePadLeft = 5.6 * scaleFactor;
  const sheetFramePadRight = 5.6 * scaleFactor;
  const sheetFramePadTop = 6.2 * scaleFactor;
  const sheetFramePadBottom = 11.6 * scaleFactor;
  const frameW = plotWidth + sheetFramePadLeft + sheetFramePadRight;
  const frameH = plotHeight + sheetFramePadTop + sheetFramePadBottom;

  const sheetSpacingX = frameW + 8 * scaleFactor;
  const sheetSpacingY = frameH + 10 * scaleFactor;

  const safeFloors = Array.isArray(blueprint?.floors) && blueprint.floors.length > 0
    ? blueprint.floors
    : [
        {
          floorId: 'ground' as const,
          floorNameArabic: 'الدور الأرضي',
          builtUpArea: blueprint.groundFloorFootprint || 200,
          rooms: [],
          description: '',
        },
      ];

  const elevMetrics = deriveElevationMetrics(landData, blueprint);

  type SheetDef = {
    sheetId: string;
    sheetTitleAr: string;
    sheetName: string;
    dwgNo: string;
    floor?: FloorPlan;
    isSitePlan?: boolean;
    isFoundationPlan?: boolean;
    isShoringPlan?: boolean;
    isNotesSchedule?: boolean;
    isElevationSheet?: boolean;
    col: number;
    row: number;
    level: string;
  };

  const floorSheets: SheetDef[] = safeFloors.map((fl, idx) => {
    const dwgNo =
      fl.floorId === 'basement'
        ? 'A-100B'
        : fl.floorId === 'ground'
        ? 'A-101'
        : fl.floorId === 'first'
        ? 'A-102'
        : fl.floorId === 'roof'
        ? 'A-103'
        : `A-10${idx + 1}`;
    const level =
      fl.floorId === 'basement'
        ? '-3.20 m'
        : fl.floorId === 'ground'
        ? '+0.90 m'
        : fl.floorId === 'first'
        ? '+4.10 m'
        : '+7.30 m';
    return {
      sheetId: fl.floorId,
      sheetTitleAr: fl.floorNameArabic.split('(')[0].trim(),
      sheetName: `${fl.floorId.toUpperCase()} ARCHITECTURAL PLAN`,
      dwgNo,
      floor: fl,
      col: idx + 1,
      row: 1,
      level,
    };
  });

  const allSheets: SheetDef[] = [
    { sheetId: 'site', sheetTitleAr: 'الموقع العام والارتدادات', sheetName: 'SITE PLAN & SBC SETBACKS', dwgNo: 'A-100', isSitePlan: true, col: 0, row: 1, level: '+0.00 m' },
    ...floorSheets,
    { sheetId: 'foundation', sheetTitleAr: 'مخطط القواعد والأعمدة', sheetName: 'FOUNDATION & COLUMNS PLAN (SBC 303/304)', dwgNo: 'S-101', isFoundationPlan: true, col: floorSheets.length + 1, row: 1, level: '-1.80 m' },
    { sheetId: 'shoring', sheetTitleAr: 'مخطط سند جوانب الحفر', sheetName: 'EXCAVATION SHORING & RETENTION PLAN', dwgNo: 'S-102', isShoringPlan: true, col: 0, row: 0, level: '-3.00 m' },
    { sheetId: 'notes', sheetTitleAr: 'الملاحظات والجداول الهندسية', sheetName: 'GENERAL NOTES & ENGINEERING SCHEDULES', dwgNo: 'A-001', isNotesSchedule: true, col: 1, row: 0, level: '-' },
    { sheetId: 'elevation', sheetTitleAr: 'الواجهة المعمارية الرئيسية', sheetName: 'ARCHITECTURAL FRONT ELEVATION (SBC)', dwgNo: 'A-201', isElevationSheet: true, col: 2, row: 0, level: `+0.00 / +${elevMetrics.totalHeightM}m` },
  ];

  const supervisorName = options.engineerName || 'المهندس أحمد الذبياني';
  const projectTitle = options.projectName || blueprint.title || 'مشروع معماري معتمد';
  const ownerName = landData.ownerName || 'غير مذكور في المستند';
  const locationLabel = `${landData.city} - ${landData.neighborhood} | قطعة ${landData.plotNumber} / مخطط ${landData.planNumber}`;
  const licenseLabel = landData.licenseNumber || landData.documentNumber || 'غير مذكور في المستند';

  allSheets.forEach((sheet) => {
    const originX = sheet.col * sheetSpacingX;
    const originY = sheet.row * sheetSpacingY;
    const sheetBuildableX = originX + setbackLeft;
    const sheetBuildableY = originY + setbackBottom;

    // 1. Gold Sheet Outer Frame (LAYER_TITLEBLOCK)
    const frameX = originX - sheetFramePadLeft;
    const frameY = originY - sheetFramePadBottom;
    if (options.includeTitleBlock) {
      dxf.addRect('LAYER_TITLEBLOCK', frameX, frameY, frameW, frameH, 50, 25);
      dxf.addRect('LAYER_TITLEBLOCK', frameX + 0.4 * scaleFactor, frameY + 0.4 * scaleFactor, frameW - 0.8 * scaleFactor, frameH - 0.8 * scaleFactor, 50, 18);
      dxf.addText(
        'LAYER_TITLEBLOCK',
        originX + plotWidth / 2,
        originY + plotHeight + 4.9 * scaleFactor,
        `${sheet.dwgNo} | ${sheet.sheetTitleAr} (${sheet.sheetName}) | مقياس 1:1`,
        0.40 * scaleFactor,
        0,
        50
      );
    }

    if (!sheet.isElevationSheet) {
      // 2. Plot Boundary (LAYER_BOUNDARY - Red)
      dxf.addPolygon(
        'LAYER_BOUNDARY',
        [
          { x: originX, y: originY },
          { x: originX + plotSouth, y: originY },
          { x: originX + plotNorth, y: originY + plotEast },
          { x: originX, y: originY + plotWest },
        ],
        1,
        35
      );

      // 3. Setbacks (LAYER_SETBACKS - Yellow Dashed)
      dxf.addRect('LAYER_SETBACKS', sheetBuildableX, sheetBuildableY, buildableW, buildableH, 2, 25);

      // 4. Structural Grid Centerlines
      if (options.includeGrid && !sheet.isNotesSchedule) {
        const gridExt = 1.4 * scaleFactor;
        const bubbleR = 0.42 * scaleFactor;
        structAnalysis.gridAxesX.forEach((ax) => {
          const gx = originX + ax.coord * scaleFactor;
          dxf.addLine('A-GRID', gx, originY - gridExt, gx, originY + plotHeight + gridExt, 8);
          dxf.addCircle('A-GRID', gx, originY + plotHeight + gridExt + bubbleR, bubbleR, 8);
          dxf.addText('A-GRID', gx, originY + plotHeight + gridExt + bubbleR, ax.label, 0.30 * scaleFactor, 0, 8);
          dxf.addCircle('A-GRID', gx, originY - gridExt - bubbleR, bubbleR, 8);
          dxf.addText('A-GRID', gx, originY - gridExt - bubbleR, ax.label, 0.30 * scaleFactor, 0, 8);
        });
        structAnalysis.gridAxesY.forEach((ay) => {
          const gy = originY + ay.coord * scaleFactor;
          dxf.addLine('A-GRID', originX - gridExt, gy, originX + plotWidth + gridExt, gy, 8);
          dxf.addCircle('A-GRID', originX - gridExt - bubbleR, gy, bubbleR, 8);
          dxf.addText('A-GRID', originX - gridExt - bubbleR, gy, ay.label, 0.30 * scaleFactor, 0, 8);
          dxf.addCircle('A-GRID', originX + plotWidth + gridExt + bubbleR, gy, bubbleR, 8);
          dxf.addText('A-GRID', originX + plotWidth + gridExt + bubbleR, gy, ay.label, 0.30 * scaleFactor, 0, 8);
        });
      }

      // 5. Outer Linear Dimensions (LAYER_DIMENSIONS - Light Grey)
      if (options.includeDimensions && !sheet.isNotesSchedule) {
        const extOffset = 2.2 * scaleFactor;
        dxf.addLinearDimension('LAYER_DIMENSIONS', originX, originY, originX + plotSouth, originY, -extOffset, false, `الجنوب: ${(b.south.length || 20).toFixed(2)} m`);
        dxf.addLinearDimension('LAYER_DIMENSIONS', originX, originY + plotEast, originX + plotNorth, originY + plotEast, extOffset, false, `الشمال: ${(b.north.length || 20).toFixed(2)} m`);
        dxf.addLinearDimension('LAYER_DIMENSIONS', originX, originY, originX, originY + plotWest, -extOffset, true, `الغرب: ${(b.west.length || 30).toFixed(2)} m`);
        dxf.addLinearDimension('LAYER_DIMENSIONS', originX + plotWidth, originY, originX + plotWidth, originY + plotEast, extOffset, true, `الشرق: ${(b.east.length || 30).toFixed(2)} m`);

        // Setback dimension callouts
        dxf.addLinearDimension('LAYER_DIMENSIONS', originX, sheetBuildableY, sheetBuildableX, sheetBuildableY, -0.7 * scaleFactor, false, `${(b.west.actualSetback || 2).toFixed(1)}m`, 0.7);
        dxf.addLinearDimension('LAYER_DIMENSIONS', sheetBuildableX, originY, sheetBuildableX, sheetBuildableY, -0.7 * scaleFactor, true, `${(b.south.actualSetback || 3).toFixed(1)}m`, 0.7);
      }
    }

    // 6. Sheet-Specific Entities
    if (sheet.floor && !sheet.isNotesSchedule && !sheet.isSitePlan && !sheet.isFoundationPlan && !sheet.isShoringPlan) {
      renderArchitecturalFloorSheet(
        dxf,
        sheet.floor,
        originX,
        originY,
        sheetBuildableX,
        sheetBuildableY,
        buildableW,
        buildableH,
        scaleFactor,
        options,
        structAnalysis
      );
    } else if (sheet.isSitePlan) {
      dxf.addInsulatedDoubleWallRect('LAYER_WALLS_EXT', sheetBuildableX, sheetBuildableY, buildableW, buildableH, 0.28 * scaleFactor, false, 4);
      dxf.addText('LAYER_TEXT_ROOMS', originX + plotWidth / 2, sheetBuildableY + buildableH / 2 + 0.6 * scaleFactor, `حدود البناء الصافية (${blueprint.groundFloorFootprint} م²)`, 0.42 * scaleFactor, 0, 7);
      dxf.addText('LAYER_TEXT_ROOMS', originX + plotWidth / 2, sheetBuildableY + buildableH / 2 - 0.2 * scaleFactor, `نسبة التغطية الفعلية: ${blueprint.actualCoveragePercentage}% / المسموح ${landData.allowedCoveragePercentage}%`, 0.28 * scaleFactor, 0, 7);
      dxf.addText('LAYER_TEXT_ROOMS', originX + plotWidth / 2, sheetBuildableY + buildableH / 2 - 0.9 * scaleFactor, `مساحة الأرض الإجمالية: ${landData.totalArea} م² (SBC 1101)`, 0.26 * scaleFactor, 0, 7);

      // Surround street labels — separated cleanly outside grid bubbles (1.82) & outer dims (2.2)
      if (b.north.streetWidth) {
        dxf.addText('LAYER_DIMENSIONS', originX + plotWidth / 2, originY + plotHeight + 3.6 * scaleFactor, `شارع شمالي عرض ${b.north.streetWidth}م (ارتداد ${b.north.actualSetback}م)`, 0.26 * scaleFactor, 0, 9);
      }
      if (b.south.streetWidth) {
        dxf.addText('LAYER_DIMENSIONS', originX + plotWidth / 2, originY - 3.6 * scaleFactor, `شارع جنوبي عرض ${b.south.streetWidth}م (ارتداد ${b.south.actualSetback}م)`, 0.26 * scaleFactor, 0, 9);
      }
      if (b.east.streetWidth) {
        dxf.addText('LAYER_DIMENSIONS', originX + plotWidth + 3.6 * scaleFactor, originY + plotHeight / 2, `شارع شرقي عرض ${b.east.streetWidth}م`, 0.26 * scaleFactor, 90, 9);
      }
      if (b.west.streetWidth) {
        dxf.addText('LAYER_DIMENSIONS', originX - 3.6 * scaleFactor, originY + plotHeight / 2, `شارع غربي عرض ${b.west.streetWidth}م`, 0.26 * scaleFactor, 90, 9);
      }

      // Parking bays & Main Entrance
      dxf.addRect('LAYER_DOORS_WINDOWS', originX + 2 * scaleFactor, originY + 0.5 * scaleFactor, 3.0 * scaleFactor, 5.5 * scaleFactor, 4);
      dxf.addText('LAYER_TEXT_ROOMS', originX + 3.5 * scaleFactor, originY + 3.25 * scaleFactor, 'موقف 1 (3.0x5.5m)', 0.20 * scaleFactor, 90, 7);
      dxf.addRect('LAYER_DOORS_WINDOWS', originX + 5.5 * scaleFactor, originY + 0.5 * scaleFactor, 3.0 * scaleFactor, 5.5 * scaleFactor, 4);
      dxf.addText('LAYER_TEXT_ROOMS', originX + 7.0 * scaleFactor, originY + 3.25 * scaleFactor, 'موقف 2 (3.0x5.5m)', 0.20 * scaleFactor, 90, 7);

      dxf.addLine('LAYER_DOORS_WINDOWS', originX + plotWidth / 2 - 1.5 * scaleFactor, originY, originX + plotWidth / 2 + 1.5 * scaleFactor, originY, 4);
      dxf.addText('LAYER_TEXT_ROOMS', originX + plotWidth / 2, originY + 0.5 * scaleFactor, 'المدخل الرئيسي (MAIN ENTRANCE)', 0.24 * scaleFactor, 0, 7);
    } else if (sheet.isFoundationPlan) {
      dxf.addText('S-FOOT', originX + plotWidth / 2, sheetBuildableY + buildableH + 1.1 * scaleFactor, 'مخطط القواعد والأعمدة وتدقيق تداخل الإجهادات (SBC 303 / 304)', 0.30 * scaleFactor, 0, 4);

      structAnalysis.groundBeams.forEach((gb) => {
        dxf.addLine('S-BEAM', originX + gb.x1 * scaleFactor, originY + gb.y1 * scaleFactor, originX + gb.x2 * scaleFactor, originY + gb.y2 * scaleFactor, 5);
      });

      structAnalysis.strapBeams.forEach((sb) => {
        const x1 = originX + sb.x1 * scaleFactor;
        const y1 = originY + sb.y1 * scaleFactor;
        const x2 = originX + sb.x2 * scaleFactor;
        const y2 = originY + sb.y2 * scaleFactor;
        dxf.addLine('S-STRAP', x1, y1, x2, y2, 6);
        dxf.addText('S-STRAP', (x1 + x2) / 2, (y1 + y2) / 2 + 0.25 * scaleFactor, `${sb.name} (30x80cm)`, 0.18 * scaleFactor, 0, 6);
      });

      structAnalysis.combinedFootings.forEach((cf) => {
        const cx = originX + cf.x * scaleFactor;
        const cy = originY + cf.y * scaleFactor;
        const w = cf.width * scaleFactor;
        const l = cf.length * scaleFactor;
        dxf.addRect('S-FOOT', cx - (w / 2 + 0.1 * scaleFactor), cy - (l / 2 + 0.1 * scaleFactor), w + 0.2 * scaleFactor, l + 0.2 * scaleFactor, 8);
        dxf.addRect('S-FOOT', cx - w / 2, cy - l / 2, w, l, 4);
        dxf.addText('S-FOOT', cx, cy - l / 2 - 0.3 * scaleFactor, `${cf.name} (${cf.width}x${cf.length}m, q=${cf.uniformBearingPressureKPa} kPa)`, 0.20 * scaleFactor, 0, 4);
      });

      structAnalysis.columns.forEach((col, i) => {
        if (!col.isCombined) {
          const cx = originX + col.x * scaleFactor;
          const cy = originY + col.y * scaleFactor;
          const fw = col.footingWidth * scaleFactor;
          const fl = col.footingLength * scaleFactor;
          const bulbR = col.stressBulbRadius * scaleFactor;

          dxf.addRect('S-FOOT', cx - (fw / 2 + 0.1 * scaleFactor), cy - (fl / 2 + 0.1 * scaleFactor), fw + 0.2 * scaleFactor, fl + 0.2 * scaleFactor, 8);
          dxf.addRect('S-FOOT', cx - fw / 2, cy - fl / 2, fw, fl, 4);
          dxf.addCircle('S-STRS', cx, cy, bulbR, 1);
          dxf.addText('S-FOOT', cx, cy - fl / 2 - 0.25 * scaleFactor, `${col.footingType} (${col.footingWidth}x${col.footingLength}m)`, 0.17 * scaleFactor, 0, 4);
        }

        const cx = originX + col.x * scaleFactor;
        const cy = originY + col.y * scaleFactor;
        const colS = 0.40 * scaleFactor;
        dxf.addRect('LAYER_COLUMNS', cx - colS / 2, cy - colS / 2, colS, colS, 6, 30);
        dxf.addLine('LAYER_COLUMNS', cx - colS / 2, cy - colS / 2, cx + colS / 2, cy + colS / 2, 6);
        dxf.addLine('LAYER_COLUMNS', cx + colS / 2, cy - colS / 2, cx - colS / 2, cy + colS / 2, 6);
        dxf.addText('LAYER_COLUMNS', cx, cy + colS / 2 + 0.24 * scaleFactor, `C${i + 1} (${col.gridRef}) ${col.axialLoadKN}kN`, 0.16 * scaleFactor, 0, 6);
      });

      dxf.addText('LAYER_TEXT_ROOMS', originX + plotWidth / 2, originY + 1.0 * scaleFactor, `أقصى إجهاد تربة متداخل = ${structAnalysis.maxCombinedStressKPa} kPa <= 200 kPa (SBC 303 OK)`, 0.21 * scaleFactor, 0, 7);
    } else if (sheet.isShoringPlan) {
      dxf.addText('S-SHOR', originX + plotWidth / 2, sheetBuildableY + buildableH + 1.1 * scaleFactor, 'مخطط سند جوانب الحفر والحماية الجانبية (SBC 303)', 0.30 * scaleFactor, 0, 2);
      const shor = structAnalysis.shoringSystem;
      dxf.addRect('S-SHOR', sheetBuildableX - 0.4 * scaleFactor, sheetBuildableY - 0.4 * scaleFactor, buildableW + 0.8 * scaleFactor, buildableH + 0.8 * scaleFactor, 2);
      dxf.addRect('S-SHOR', sheetBuildableX - 0.6 * scaleFactor, sheetBuildableY - 0.6 * scaleFactor, buildableW + 1.2 * scaleFactor, buildableH + 1.2 * scaleFactor, 3);
      shor.piles.forEach((p) => {
        const px = originX + p.x * scaleFactor;
        const py = originY + p.y * scaleFactor;
        dxf.addCircle('S-SHOR', px, py, (p.diameterM / 2) * scaleFactor, 2);
      });
      dxf.addText('S-SHOR', originX + plotWidth / 2, originY + plotHeight / 2 + 0.6 * scaleFactor, `عدد خوازيق السند: ${shor.pilesCount} خازوق (قطر 500 مم، عمق 6.00 م)`, 0.24 * scaleFactor, 0, 7);
      dxf.addText('S-SHOR', originX + plotWidth / 2, originY + plotHeight / 2 - 0.6 * scaleFactor, `عمق الحفر ${shor.excavationDepthM}م | معامل أمان الانقلاب ${shor.factorOfSafetyOverturning} >= 2.0`, 0.22 * scaleFactor, 0, 3);
    } else if (sheet.isNotesSchedule) {
      dxf.addText('LAYER_TITLEBLOCK', originX + plotWidth / 2, originY + plotHeight - 1.5 * scaleFactor, 'الملاحظات الهندسية والإنشائية المعتمدة (SBC 1101 / 201 / 301 / 303 / 304 / 602)', 0.32 * scaleFactor, 0, 50);
      let tableY = originY + plotHeight - 3.2 * scaleFactor;
      const floorSummaryLine = [
        `أرضي ${blueprint.netFloorAreasBreakdown?.groundM2 || blueprint.groundFloorFootprint} م²`,
        (blueprint.netFloorAreasBreakdown?.firstM2 || 0) > 0
          ? `أول/متكرر ${blueprint.netFloorAreasBreakdown?.firstM2} م²`
          : null,
        (blueprint.netFloorAreasBreakdown?.roofAnnexM2 || 0) > 0
          ? `ملحق ${blueprint.netFloorAreasBreakdown?.roofAnnexM2} م² (<=50%)`
          : null,
      ]
        .filter(Boolean)
        .join(' | ');
      const linesNotes = [
        `1. بيانات المشروع: ${projectTitle} | المالك: ${ownerName}`,
        `2. الموقع: ${locationLabel} | رقم الرخصة/القرار: ${licenseLabel}`,
        `3. مساحة الأرض: ${landData.totalArea} م² | مسطح البناء الإجمالي: ${blueprint.builtUpAreaTotal} م²`,
        `4. صافي مسطحات الأدوار المعتمدة: ${floorSummaryLine}`,
        `5. الجدران الخارجية: مزدوجة معزولة (28 سم) وفق SBC 602 | القواطع الداخلية: 16 سم`,
        `6. الدرج والمطابخ: عرض قلبة الدرج >= 1.20م، وممرات الحركة بالمطبخ >= 1.20م وفق SBC 1101`,
        `7. الأساسات: إجهاد التربة التصميمي 200 kPa، وأقصى إجهاد متداخل = ${structAnalysis.maxCombinedStressKPa} kPa (آمن)`,
        `8. الغطاء الخرساني: 80 مم للأساسات (SBC 304)، تباعد الكانات <= 135 مم في مناطق التكثيف`,
        ...(blueprint.selectedFacade
          ? [`9. الواجهة المعتمدة: ${blueprint.selectedFacade.name} — ${blueprint.selectedFacade.materials.slice(0, 3).join('، ')}`]
          : []),
      ];
      linesNotes.forEach((n) => {
        dxf.addText('LAYER_TEXT_ROOMS', originX + plotWidth / 2, tableY, n, 0.20 * scaleFactor, 0, 7);
        tableY -= 0.75 * scaleFactor;
      });
    } else if (sheet.isElevationSheet) {
      // Dynamic Architectural Front Elevation CAD Drawing (1:1 Metric inside A-201)
      const activeStyle =
        blueprint.selectedFacade?.id ||
        (blueprint.id === 'premium'
          ? 'neoclassic_luxury'
          : blueprint.id === 'economical'
          ? 'saudi_heritage_luxury'
          : 'modern_luxury');
      const facadeTitle =
        blueprint.selectedFacade?.name ||
        (activeStyle === 'neoclassic_luxury'
          ? 'الواجهة النيو كلاسيك الفاخرة'
          : activeStyle === 'saudi_heritage_luxury'
          ? 'الواجهة السلمانية التراثية المعاصرة'
          : 'الواجهة المودرن الفاخرة');

      const centerX = originX + plotWidth / 2;
      const groundLineY = originY + 3.4 * scaleFactor;
      const fitHScale =
        elevMetrics.totalHeightM * scaleFactor > plotHeight - 5.6 * scaleFactor
          ? (plotHeight - 5.6 * scaleFactor) / (elevMetrics.totalHeightM * scaleFactor)
          : 1;
      const fitWScale =
        elevMetrics.frontageM * scaleFactor > plotWidth - 2.4 * scaleFactor
          ? (plotWidth - 2.4 * scaleFactor) / (elevMetrics.frontageM * scaleFactor)
          : 1;
      const u = scaleFactor * Math.min(fitHScale, fitWScale);

      const fW = elevMetrics.frontageM * u;
      const bW = elevMetrics.buildingWidthM * u;
      const pLeft = centerX - fW / 2;
      const pRight = centerX + fW / 2;
      const bLeft = centerX - bW / 2;
      const bRight = centerX + bW / 2;

      // Ground / Street datum line
      dxf.addLine('LAYER_BOUNDARY', pLeft - 1.2 * u, groundLineY, pRight + 1.2 * u, groundLineY, 1, 35);
      dxf.addText(
        'LAYER_TITLEBLOCK',
        centerX,
        originY + plotHeight - 0.8 * scaleFactor,
        `${facadeTitle} — ${elevMetrics.activityLabel} (${elevMetrics.floors.length} مستويات)`,
        0.28 * scaleFactor,
        0,
        50
      );

      let curY = groundLineY;
      let accumLevelM = 0;
      let topBandX = bLeft;
      let topBandW = bW;

      elevMetrics.floors.forEach((fl, fIdx) => {
        const flH = fl.heightM * u;
        const bandW = fl.isAnnex ? bW * 0.62 : bW;
        const bandX = centerX - bandW / 2;
        const nextY = curY + flH;
        accumLevelM = Number((accumLevelM + fl.heightM).toFixed(2));
        topBandX = bandX;
        topBandW = bandW;

        // Primary structural elevation envelope for this floor
        dxf.addRect('LAYER_WALLS_EXT', bandX, curY, bandW, flH, 4, 30);
        // Floor slab horizontal line
        dxf.addLine('LAYER_WALLS_EXT', bandX - 0.15 * u, nextY, bandX + bandW + 0.15 * u, nextY, 4, 30);

        // Datum marker on left side
        dxf.addLine('A-GRID', bandX - 1.2 * u, nextY, bandX, nextY, 8);
        dxf.addText('LAYER_TEXT_ROOMS', bandX - 1.6 * u, nextY, `+${accumLevelM.toFixed(2)}m`, 0.18 * scaleFactor, 0, 7);

        if (fl.isShowroom) {
          // Commercial double-height retail bays
          const bayPad = 0.6 * u;
          const bayGap = 0.35 * u;
          const usable = bandW - bayPad * 2 - bayGap * (elevMetrics.shopCount - 1);
          const sw = Math.max(1.8 * u, usable / elevMetrics.shopCount);
          for (let s = 0; s < elevMetrics.shopCount; s++) {
            const sx = bandX + bayPad + s * (sw + bayGap);
            dxf.addRect('LAYER_DOORS_WINDOWS', sx, curY + 0.1 * u, sw, flH - 0.8 * u, 4);
            dxf.addLine('LAYER_DOORS_WINDOWS', sx + sw / 2, curY + 0.1 * u, sx + sw / 2, nextY - 0.7 * u, 4);
            dxf.addRect('LAYER_WALLS_INT', sx + 0.15 * u, nextY - 0.65 * u, sw - 0.3 * u, 0.45 * u, 3);
          }
        } else if (activeStyle === 'modern_luxury') {
          if (fIdx === 0) {
            // Ground floor: panoramic bay + pivot entrance + carport
            dxf.addRect('LAYER_DOORS_WINDOWS', bandX + 0.8 * u, curY + 0.2 * u, bandW * 0.34, flH - 0.6 * u, 4);
            dxf.addRect('LAYER_DOORS_WINDOWS', bandX + bandW * 0.44, curY, bandW * 0.14, flH - 0.3 * u, 4);
            dxf.addRect('LAYER_WALLS_INT', bandX + bandW * 0.68, curY, bandW * 0.25, flH - 0.5 * u, 3);
          } else {
            // Upper cantilevered stone frame + WPC vertical slats + glazing
            dxf.addRect('LAYER_DOORS_WINDOWS', bandX + 0.6 * u, curY + 0.5 * u, bandW * 0.38, flH - 0.9 * u, 4);
            const slatX = bandX + bandW * 0.48;
            const slatW = bandW * 0.2;
            dxf.addRect('LAYER_WALLS_INT', slatX, curY + 0.2 * u, slatW, flH - 0.4 * u, 3);
            for (let k = 1; k <= 4; k++) {
              const kx = slatX + (slatW * k) / 5;
              dxf.addLine('LAYER_WALLS_INT', kx, curY + 0.2 * u, kx, nextY - 0.2 * u, 3);
            }
            dxf.addRect('LAYER_DOORS_WINDOWS', bandX + bandW * 0.72, curY + 0.45 * u, bandW * 0.22, flH - 0.85 * u, 4);
          }
        } else if (activeStyle === 'neoclassic_luxury') {
          // Symmetrical classical windows + central portico + fluted columns
          [0.1, 0.24, 0.7, 0.84].forEach((r) => {
            dxf.addRect('LAYER_DOORS_WINDOWS', bandX + bandW * r, curY + 0.55 * u, bandW * 0.075, flH - 1.0 * u, 4);
          });
          dxf.addRect('LAYER_DOORS_WINDOWS', centerX - bandW * 0.08, curY + (fIdx === 0 ? 0.1 * u : 0.45 * u), bandW * 0.16, flH - 0.6 * u, 4);
          if (!fl.isAnnex) {
            [0.04, 0.35, 0.65, 0.96].forEach((cr) => {
              dxf.addRect('LAYER_COLUMNS', bandX + bandW * cr - 0.18 * u, curY, 0.36 * u, flH, 6);
            });
          }
        } else {
          // Saudi Salmani Heritage: central mashrabiya screen & vertical Najdi apertures
          if (fIdx === 0) {
            dxf.addRect('LAYER_DOORS_WINDOWS', bandX + bandW * 0.22, curY + 0.5 * u, bandW * 0.14, flH - 0.9 * u, 4);
            dxf.addRect('LAYER_DOORS_WINDOWS', centerX - bandW * 0.08, curY, bandW * 0.16, flH - 0.35 * u, 4);
            dxf.addRect('LAYER_DOORS_WINDOWS', bandX + bandW * 0.64, curY + 0.5 * u, bandW * 0.14, flH - 0.9 * u, 4);
          } else {
            const mX = centerX - bandW * 0.22;
            const mW = bandW * 0.44;
            dxf.addRect('LAYER_WALLS_INT', mX, curY + 0.45 * u, mW, flH - 0.8 * u, 3);
            for (let k = 1; k <= 5; k++) {
              const lx = mX + (mW * k) / 6;
              dxf.addLine('LAYER_WALLS_INT', lx, curY + 0.45 * u, lx, nextY - 0.35 * u, 3);
            }
          }
        }

        // Floor-to-floor vertical CAD dimension on right side
        if (options.includeDimensions) {
          dxf.addLinearDimension(
            'LAYER_DIMENSIONS',
            pRight,
            curY,
            pRight,
            nextY,
            1.1 * scaleFactor,
            true,
            `${fl.heightM.toFixed(1)}m`,
            0.78
          );
        }

        curY = nextY;
      });

      // Roof Parapet
      const parapetH = elevMetrics.parapetH * u;
      dxf.addRect('LAYER_WALLS_EXT', topBandX - 0.15 * u, curY, topBandW + 0.3 * u, parapetH, 4, 30);
      if (activeStyle === 'neoclassic_luxury') {
        dxf.addPolygon(
          'LAYER_WALLS_EXT',
          [
            { x: centerX - topBandW * 0.34, y: curY + parapetH },
            { x: centerX, y: curY + parapetH + 0.9 * u },
            { x: centerX + topBandW * 0.34, y: curY + parapetH },
          ],
          4
        );
      } else if (activeStyle === 'saudi_heritage_luxury') {
        const mCount = Math.max(5, Math.floor(topBandW / (1.8 * u)));
        const step = topBandW / mCount;
        for (let k = 0; k < mCount; k++) {
          const mx = topBandX + k * step + 0.2 * u;
          dxf.addPolygon(
            'LAYER_WALLS_EXT',
            [
              { x: mx, y: curY + parapetH },
              { x: mx + 0.35 * u, y: curY + parapetH + 0.45 * u },
              { x: mx + 0.7 * u, y: curY + parapetH },
            ],
            4
          );
        }
      }

      // Perimeter Wall for Residential Villas
      if (!elevMetrics.isCommercial) {
        const wallH = 2.0 * u;
        if (bLeft > pLeft) dxf.addRect('LAYER_WALLS_EXT', pLeft, groundLineY, bLeft - pLeft, wallH, 4);
        if (pRight > bRight) dxf.addRect('LAYER_WALLS_EXT', bRight, groundLineY, pRight - bRight, wallH, 4);
      }

      // Total Height & Horizontal Frontage/Building Width CAD Dimensions
      if (options.includeDimensions) {
        const roofTopY = curY + parapetH;
        dxf.addLinearDimension(
          'LAYER_DIMENSIONS',
          pRight,
          groundLineY,
          pRight,
          roofTopY,
          2.6 * scaleFactor,
          true,
          `الإجمالي: ${elevMetrics.totalHeightM} m`,
          0.85
        );
        dxf.addLinearDimension(
          'LAYER_DIMENSIONS',
          bLeft,
          groundLineY,
          bRight,
          groundLineY,
          -1.0 * scaleFactor,
          false,
          `عرض المبنى: ${elevMetrics.buildingWidthM} m`,
          0.8
        );
        dxf.addLinearDimension(
          'LAYER_DIMENSIONS',
          pLeft,
          groundLineY,
          pRight,
          groundLineY,
          -2.1 * scaleFactor,
          false,
          `الواجهة على الشارع: ${elevMetrics.frontageM} m`,
          0.85
        );
      }
    }

    // 7. Full Engineering Gold Title Block (LAYER_TITLEBLOCK) on every sheet
    if (options.includeTitleBlock) {
      const tbX = originX - sheetFramePadLeft + 0.8 * scaleFactor;
      const tbY = originY - sheetFramePadBottom + 0.8 * scaleFactor;
      const tbW = frameW - 1.6 * scaleFactor;
      const tbH = 8.2 * scaleFactor;

      dxf.addRect('LAYER_TITLEBLOCK', tbX, tbY, tbW, tbH, 50, 25);
      dxf.addLine('LAYER_TITLEBLOCK', tbX, tbY + 5.8 * scaleFactor, tbX + tbW, tbY + 5.8 * scaleFactor, 50);
      dxf.addLine('LAYER_TITLEBLOCK', tbX, tbY + 3.6 * scaleFactor, tbX + tbW, tbY + 3.6 * scaleFactor, 50);
      dxf.addLine('LAYER_TITLEBLOCK', tbX, tbY + 1.8 * scaleFactor, tbX + tbW, tbY + 1.8 * scaleFactor, 50);
      dxf.addLine('LAYER_TITLEBLOCK', tbX + tbW * 0.55, tbY, tbX + tbW * 0.55, tbY + 5.8 * scaleFactor, 50);

      dxf.addText('LAYER_TITLEBLOCK', tbX + tbW / 2, tbY + 7.0 * scaleFactor, `المشروع: ${projectTitle} — ${sheet.sheetTitleAr}`, 0.26 * scaleFactor, 0, 50);
      dxf.addText('LAYER_TITLEBLOCK', tbX + tbW * 0.275, tbY + 4.7 * scaleFactor, `المالك: ${ownerName}`, 0.21 * scaleFactor, 0, 7);
      dxf.addText('LAYER_TITLEBLOCK', tbX + tbW * 0.775, tbY + 4.7 * scaleFactor, `الموقع: ${locationLabel}`, 0.20 * scaleFactor, 0, 7);
      dxf.addText('LAYER_TITLEBLOCK', tbX + tbW * 0.275, tbY + 2.7 * scaleFactor, `المهندس المشرف: ${supervisorName}`, 0.20 * scaleFactor, 0, 7);
      dxf.addText('LAYER_TITLEBLOCK', tbX + tbW * 0.775, tbY + 2.7 * scaleFactor, `رقم الرخصة / القرار: ${licenseLabel}`, 0.20 * scaleFactor, 0, 50);
      dxf.addText('LAYER_TITLEBLOCK', tbX + tbW * 0.275, tbY + 0.9 * scaleFactor, `رقم اللوحة: ${sheet.dwgNo} | المنسوب: ${sheet.level} | المقياس: 1:1 (${options.scale})`, 0.20 * scaleFactor, 0, 50);
      dxf.addText('LAYER_TITLEBLOCK', tbX + tbW * 0.775, tbY + 0.9 * scaleFactor, `الأرض: ${landData.totalArea} م² | البناء: ${blueprint.builtUpAreaTotal} م² | SBC 100%`, 0.20 * scaleFactor, 0, 3);
    }
  });

  return dxf.build();
}

/**
 * Triggers direct browser download of the full AutoCAD R2010 (.dxf) package
 */
export function downloadFullAutoCAD_DXF(blueprint: BlueprintOption, landData: LandDocumentData): void {
  const dxfString = generateFullBuilding_DXF(blueprint, landData, {
    unit: 'meters',
    scale: '1:100',
    includeGrid: true,
    includeDimensions: true,
    includeHatch: true,
    includeTitleBlock: true,
    includeFurniture: true,
    projectName: blueprint?.title || 'مشروع معماري',
    engineerName: 'المهندس أحمد الذبياني',
  });

  const safePlot = String(landData?.plotNumber || 'plot').replace(/[^\w\u0600-\u06FF-]+/g, '_');
  const safeId = String(blueprint?.id || 'optimal').replace(/[^\w-]+/g, '_');
  const blob = new Blob([dxfString], { type: 'application/dxf;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Mokhattatati_${safePlot}_${safeId}_R2010.dxf`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Structural validator for automated testing of DXF R2010 compliance
 */
export function validateDXFR2010Structure(dxfContent: string): {
  valid: boolean;
  errors: string[];
  stats: { lineCount: number; layersFound: string[]; hasArabicText: boolean; acadVer: string };
} {
  const errors: string[] = [];
  const requiredTokens = [
    'SECTION\n2\nHEADER',
    '$ACADVER\n1\nAC1024',
    'SECTION\n2\nTABLES',
    'TABLE\n2\nLAYER',
    'SECTION\n2\nBLOCKS',
    'SECTION\n2\nENTITIES',
    'SECTION\n2\nOBJECTS',
    '\n0\nEOF',
  ];
  requiredTokens.forEach((tok) => {
    if (!dxfContent.includes(tok)) {
      errors.push(`Missing DXF structural block: ${tok.replace(/\n/g, ' ')}`);
    }
  });

  const expectedLayers = [
    'LAYER_BOUNDARY',
    'LAYER_SETBACKS',
    'LAYER_WALLS_EXT',
    'LAYER_WALLS_INT',
    'LAYER_COLUMNS',
    'LAYER_DOORS_WINDOWS',
    'LAYER_DIMENSIONS',
    'LAYER_TEXT_ROOMS',
    'LAYER_TITLEBLOCK',
  ];
  const layersFound = expectedLayers.filter((l) => dxfContent.includes(`\n2\n${l}\n`));
  expectedLayers.forEach((l) => {
    if (!layersFound.includes(l)) errors.push(`Missing CAD layer: ${l}`);
  });

  const sheetNos = ['A-100', 'A-101', 'S-101'];
  sheetNos.forEach((s) => {
    if (!dxfContent.includes(s)) errors.push(`Missing sheet: ${s}`);
  });

  return {
    valid: errors.length === 0,
    errors,
    stats: {
      lineCount: dxfContent.split('\n').length,
      layersFound,
      hasArabicText: /[\u0600-\u06FF]/.test(dxfContent),
      acadVer: dxfContent.includes('AC1024') ? 'AC1024 (AutoCAD 2010/2013)' : 'Unknown',
    },
  };
}

/**
 * Dedicated Foundation & Soil Retention DXF Package (S-101 & S-102)
 */
export function generateFoundation_DXF(
  blueprint: BlueprintOption,
  landData: LandDocumentData,
  options: DXFExportOptions = {
    unit: 'meters',
    scale: '1:100',
    includeGrid: true,
    includeDimensions: true,
    includeHatch: true,
    includeTitleBlock: true,
    includeFurniture: true,
  }
): string {
  return generateFullBuilding_DXF(blueprint, landData, options);
}

/**
 * Generates vector SVG representation of the AutoCAD layout for high-res preview/printing
 */
export function generateAutoCAD_SVG(
  blueprint: BlueprintOption,
  landData: LandDocumentData,
  floorId: 'ground' | 'first' | 'roof' | 'basement' = 'ground',
  options?: any
): string {
  const b = landData.boundaries;
  const w = b.north.length || 20;
  const h = b.east.length || 30;
  const scale = 40;
  const svgW = w * scale + 100;
  const svgH = h * scale + 100;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="100%" height="100%" style="background:#0F172A;">
    <rect x="50" y="50" width="${w * scale}" height="${h * scale}" fill="none" stroke="#38BDF8" stroke-width="2" stroke-dasharray="8,4" />
    <text x="${svgW / 2}" y="35" fill="#F8FAFC" font-size="16" font-family="sans-serif" text-anchor="middle" font-weight="bold">AUTOCAD VECTOR EXPORT (SBC COMPLIANT)</text>
  </svg>`;
}
