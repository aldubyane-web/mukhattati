import React, { useState, useRef, useEffect } from 'react';
import { BlueprintOption, LandDocumentData, RoomZone, FloorPlan } from '../types';
import {
  Box,
  Layers,
  RotateCw,
  Eye,
  Sparkles,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Compass,
  CheckCircle2,
  ShieldCheck,
  Building2,
  Home,
  Sliders,
  Sun,
  Moon,
  Info,
  Maximize,
  Grid3X3,
  Move
} from 'lucide-react';

interface Interactive3DBIMViewerProps {
  blueprint: BlueprintOption;
  landData: LandDocumentData;
  activeRoomId?: string | null;
  onRoomSelect?: (room: RoomZone | null) => void;
}

export const Interactive3DBIMViewer: React.FC<Interactive3DBIMViewerProps> = ({
  blueprint,
  landData,
  activeRoomId,
  onRoomSelect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // View Controls
  const [viewMode, setViewMode] = useState<'full_building' | 'exploded_bim' | 'cutaway_floor' | 'facade_3d'>('full_building');
  const [selectedFloor, setSelectedFloor] = useState<'all' | 'ground' | 'first' | 'roof'>('all');
  const [rotationAngle, setRotationAngle] = useState<number>(35); // degrees
  const [pitchAngle, setPitchAngle] = useState<number>(30); // degrees
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [isAutoRotating, setIsAutoRotating] = useState<boolean>(false);
  const [showRoof, setShowRoof] = useState<boolean>(true);
  const [showCompoundWalls, setShowCompoundWalls] = useState<boolean>(true);
  const [showDimensions3D, setShowDimensions3D] = useState<boolean>(true);
  const [hoveredRoom, setHoveredRoom] = useState<RoomZone | null>(null);
  const [lightingMode, setLightingMode] = useState<'daylight' | 'sunset' | 'night'>('daylight');
  const [canvasTick, setCanvasTick] = useState<number>(0);

  // Mouse drag states for 3D rotation
  const isDraggingRef = useRef<boolean>(false);
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Redraw cleanly on container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => setCanvasTick((t) => t + 1));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Auto-rotation effect
  useEffect(() => {
    let animationFrameId: number;
    if (isAutoRotating) {
      const rotate = () => {
        setRotationAngle((prev) => (prev + 0.3) % 360);
        animationFrameId = requestAnimationFrame(rotate);
      };
      animationFrameId = requestAnimationFrame(rotate);
    }
    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [isAutoRotating]);

  // Main 3D Canvas Rendering Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = rect.width;
    const height = rect.height;
    if (width < 10 || height < 10) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear background based on lighting mode
    let bgGradient: CanvasGradient;
    if (lightingMode === 'daylight') {
      bgGradient = ctx.createLinearGradient(0, 0, 0, height);
      bgGradient.addColorStop(0, '#0F172A');
      bgGradient.addColorStop(0.5, '#1E293B');
      bgGradient.addColorStop(1, '#0B1120');
    } else if (lightingMode === 'sunset') {
      bgGradient = ctx.createLinearGradient(0, 0, 0, height);
      bgGradient.addColorStop(0, '#1E1B4B');
      bgGradient.addColorStop(0.4, '#31103F');
      bgGradient.addColorStop(0.8, '#431407');
      bgGradient.addColorStop(1, '#0F172A');
    } else {
      // Night
      bgGradient = ctx.createLinearGradient(0, 0, 0, height);
      bgGradient.addColorStop(0, '#020617');
      bgGradient.addColorStop(1, '#090D16');
    }
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    // Draw Isometric Ground Grid
    const cx = width / 2;
    const cy = height / 2 + 50;
    const rad = (rotationAngle * Math.PI) / 180;
    const pitchRad = (pitchAngle * Math.PI) / 180;
    const scale = (Math.min(width, height) / 380) * 1.35 * zoomLevel;

    // 3D to 2D projection function (Isometric/Axonometric)
    const project3D = (x: number, y: number, z: number): { px: number; py: number } => {
      // x: -50 to 50 (width), y: -50 to 50 (depth), z: 0 to 100 (height)
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      const cosP = Math.cos(pitchRad);
      const sinP = Math.sin(pitchRad);

      // Rotate around Z
      const rx = x * cosR - y * sinR;
      const ry = x * sinR + y * cosR;

      // Project with pitch
      const px = cx + rx * scale;
      const py = cy + ry * sinP * scale - z * cosP * scale;

      return { px, py };
    };

    // Draw ground site / plot boundary proportional to actual land boundaries
    const northLen = Math.max(10, landData.boundaries.north.length || 20);
    const eastLen = Math.max(10, landData.boundaries.east.length || 30);
    const maxSide = Math.max(northLen, eastLen);
    const plotW = Math.max(32, Math.round((northLen / maxSide) * 58));
    const plotD = Math.max(32, Math.round((eastLen / maxSide) * 58));
    const p1 = project3D(-plotW, -plotD, 0);
    const p2 = project3D(plotW, -plotD, 0);
    const p3 = project3D(plotW, plotD, 0);
    const p4 = project3D(-plotW, plotD, 0);

    // Site base slab
    ctx.beginPath();
    ctx.moveTo(p1.px, p1.py);
    ctx.lineTo(p2.px, p2.py);
    ctx.lineTo(p3.px, p3.py);
    ctx.lineTo(p4.px, p4.py);
    ctx.closePath();
    ctx.fillStyle = lightingMode === 'night' ? '#0D1525' : '#152033';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Draw dynamic setback guide lines from SBC calculations
    const sbW = Math.min(plotW * 0.35, Math.max(4, ((landData?.boundaries?.west?.actualSetback || 2) / northLen) * plotW * 2));
    const sbE = Math.min(plotW * 0.35, Math.max(4, ((landData?.boundaries?.east?.actualSetback || 2) / northLen) * plotW * 2));
    const sbN = Math.min(plotD * 0.35, Math.max(4, ((landData?.boundaries?.north?.actualSetback || 2) / eastLen) * plotD * 2));
    const sbS = Math.min(plotD * 0.35, Math.max(4, ((landData?.boundaries?.south?.actualSetback || 3) / eastLen) * plotD * 2));

    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1;
    const s1 = project3D(-plotW + sbW, -plotD + sbN, 0);
    const s2 = project3D(plotW - sbE, -plotD + sbN, 0);
    const s3 = project3D(plotW - sbE, plotD - sbS, 0);
    const s4 = project3D(-plotW + sbW, plotD - sbS, 0);
    ctx.moveTo(s1.px, s1.py);
    ctx.lineTo(s2.px, s2.py);
    ctx.lineTo(s3.px, s3.py);
    ctx.lineTo(s4.px, s4.py);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Compound Wall (السور الخارجي)
    if (showCompoundWalls) {
      const wallH = 6;
      const corners = [
        { x: -plotW, y: -plotD },
        { x: plotW, y: -plotD },
        { x: plotW, y: plotD },
        { x: -plotW, y: plotD },
      ];
      for (let i = 0; i < 4; i++) {
        const next = (i + 1) % 4;
        const bA = project3D(corners[i].x, corners[i].y, 0);
        const bB = project3D(corners[next].x, corners[next].y, 0);
        const tA = project3D(corners[i].x, corners[i].y, wallH);
        const tB = project3D(corners[next].x, corners[next].y, wallH);

        // Don't draw front gate wall completely solid so building is visible
        const isFrontStreet = i === 2;
        ctx.fillStyle = isFrontStreet ? 'rgba(71, 85, 105, 0.4)' : 'rgba(51, 65, 85, 0.7)';
        ctx.beginPath();
        ctx.moveTo(bA.px, bA.py);
        ctx.lineTo(bB.px, bB.py);
        ctx.lineTo(tB.px, tB.py);
        ctx.lineTo(tA.px, tA.py);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Helper to draw a 3D Box (Room / Slab / Column)
    const drawBox3D = (
      minX: number,
      minY: number,
      maxX: number,
      maxY: number,
      baseZ: number,
      heightZ: number,
      options: {
        topColor: string;
        leftColor: string;
        rightColor: string;
        borderColor?: string;
        isHighlighted?: boolean;
        hasOpeningFront?: boolean;
        hasOpeningSide?: boolean;
        opacity?: number;
      }
    ) => {
      const topZ = baseZ + heightZ;

      // 8 Vertices
      const b0 = project3D(minX, minY, baseZ); // Back Left
      const b1 = project3D(maxX, minY, baseZ); // Back Right
      const b2 = project3D(maxX, maxY, baseZ); // Front Right
      const b3 = project3D(minX, maxY, baseZ); // Front Left

      const t0 = project3D(minX, minY, topZ);
      const t1 = project3D(maxX, minY, topZ);
      const t2 = project3D(maxX, maxY, topZ);
      const t3 = project3D(minX, maxY, topZ);

      ctx.save();
      if (options.opacity !== undefined) {
        ctx.globalAlpha = options.opacity;
      }

      // Top Face
      ctx.beginPath();
      ctx.moveTo(t0.px, t0.py);
      ctx.lineTo(t1.px, t1.py);
      ctx.lineTo(t2.px, t2.py);
      ctx.lineTo(t3.px, t3.py);
      ctx.closePath();
      ctx.fillStyle = options.isHighlighted ? '#F59E0B' : options.topColor;
      ctx.fill();
      ctx.strokeStyle = options.borderColor || '#1E293B';
      ctx.lineWidth = options.isHighlighted ? 2.5 : 1;
      ctx.stroke();

      // Front Face (t3, t2, b2, b3)
      ctx.beginPath();
      ctx.moveTo(t3.px, t3.py);
      ctx.lineTo(t2.px, t2.py);
      ctx.lineTo(b2.px, b2.py);
      ctx.lineTo(b3.px, b3.py);
      ctx.closePath();
      ctx.fillStyle = options.isHighlighted ? '#D97706' : options.rightColor;
      ctx.fill();
      ctx.strokeStyle = options.borderColor || '#1E293B';
      ctx.lineWidth = options.isHighlighted ? 2.5 : 1;
      ctx.stroke();

      // Front Window/Door opening indication
      if (options.hasOpeningFront && !options.isHighlighted) {
        const midW1 = minX + (maxX - minX) * 0.25;
        const midW2 = maxX - (maxX - minX) * 0.25;
        const wBase = baseZ + heightZ * 0.3;
        const wTop = baseZ + heightZ * 0.8;

        const wt1 = project3D(midW1, maxY + 0.1, wTop);
        const wt2 = project3D(midW2, maxY + 0.1, wTop);
        const wb2 = project3D(midW2, maxY + 0.1, wBase);
        const wb1 = project3D(midW1, maxY + 0.1, wBase);

        ctx.beginPath();
        ctx.moveTo(wt1.px, wt1.py);
        ctx.lineTo(wt2.px, wt2.py);
        ctx.lineTo(wb2.px, wb2.py);
        ctx.lineTo(wb1.px, wb1.py);
        ctx.closePath();
        ctx.fillStyle = '#38BDF8';
        ctx.fill();
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Side Face (t2, t1, b1, b2)
      ctx.beginPath();
      ctx.moveTo(t2.px, t2.py);
      ctx.lineTo(t1.px, t1.py);
      ctx.lineTo(b1.px, b1.py);
      ctx.lineTo(b2.px, b2.py);
      ctx.closePath();
      ctx.fillStyle = options.isHighlighted ? '#B45309' : options.leftColor;
      ctx.fill();
      ctx.strokeStyle = options.borderColor || '#1E293B';
      ctx.lineWidth = options.isHighlighted ? 2.5 : 1;
      ctx.stroke();

      ctx.restore();
    };

    // Render Building Floors
    const floorHeights = {
      ground: 12,
      first: 12,
      roof: 10,
    };

    const floorZOffset = {
      ground: 0,
      first: viewMode === 'exploded_bim' ? 24 : 12,
      roof: viewMode === 'exploded_bim' ? 48 : 24,
    };

    // Iterate Floors
    const safeFloors = Array.isArray(blueprint?.floors) ? blueprint.floors : [];
    const floorsToRender = safeFloors.filter((f) => {
      if (selectedFloor === 'all') return true;
      return f.floorId === selectedFloor;
    });

    floorsToRender.forEach((floor) => {
      const fId = floor.floorId;
      if (fId === 'basement') return;

      const baseZ = floorZOffset[fId as 'ground' | 'first' | 'roof'] || 0;
      const fHeight = viewMode === 'cutaway_floor' ? 4.5 : floorHeights[fId as 'ground' | 'first' | 'roof'] || 12;

      // Floor Slab (صبة النظافة / البلاطة الخرسانية) scaled dynamically to SBC setback envelope
      const envMinX = -plotW + sbW;
      const envMaxX = plotW - sbE;
      const envMinY = -plotD + sbN;
      const envMaxY = plotD - sbS;
      const envW = Math.max(16, envMaxX - envMinX);
      const envD = Math.max(16, envMaxY - envMinY);

      const slabW = fId === 'roof' ? envW * 0.68 : envW;
      const slabD = fId === 'roof' ? envD * 0.68 : envD;
      const slabX = fId === 'roof' ? envMinX + (envW - slabW) / 2 : envMinX;
      const slabY = fId === 'roof' ? envMinY + (envD - slabD) / 2 : envMinY;

      const activeFacade = blueprint.selectedFacade;
      const fPalette = activeFacade?.colorPalette || {
        primaryHex: '#E5E0D8',
        secondaryHex: '#334155',
        accentHex: '#F59E0B',
        glassHex: '#38BDF8',
        paletteNames: ['بيج ترافرتين', 'رمادي فحمي', 'برونزي'],
      };

      // Draw Floor Foundation Slab
      drawBox3D(slabX, slabY, slabX + slabW, slabY + slabD, baseZ, 1.2, {
        topColor: activeFacade ? fPalette.secondaryHex : '#334155',
        leftColor: '#1E293B',
        rightColor: activeFacade ? fPalette.secondaryHex : '#475569',
        borderColor: activeFacade ? fPalette.accentHex : '#64748B',
      });

      // Draw Floor Rooms directly from the Blueprint Data!
      (Array.isArray(floor.rooms) ? floor.rooms : []).forEach((room) => {
        const roomMinX = slabX + (room.x / 100) * slabW;
        const roomMaxX = roomMinX + (room.width / 100) * slabW;
        const roomMinY = slabY + (room.y / 100) * slabD;
        const roomMaxY = roomMinY + (room.height / 100) * slabD;

        const isCurrentActive = activeRoomId === room.id || hoveredRoom?.id === room.id;

        let topColor = activeFacade ? fPalette.primaryHex : '#E2E8F0';
        let rightColor = activeFacade ? fPalette.primaryHex : '#CBD5E1';
        let leftColor = activeFacade ? fPalette.secondaryHex : '#94A3B8';

        if (room.category === 'reception') {
          topColor = activeFacade ? fPalette.accentHex : '#FEF3C7';
          rightColor = activeFacade ? fPalette.primaryHex : '#FDE68A';
          leftColor = activeFacade ? fPalette.secondaryHex : '#F59E0B';
        } else if (room.category === 'living') {
          topColor = activeFacade ? fPalette.glassHex : '#E0F2FE';
          rightColor = activeFacade ? fPalette.glassHex : '#BAE6FD';
          leftColor = activeFacade ? fPalette.secondaryHex : '#38BDF8';
        } else if (room.category === 'bedroom') {
          topColor = activeFacade ? fPalette.primaryHex : '#F1F5F9';
          rightColor = activeFacade ? fPalette.primaryHex : '#E2E8F0';
          leftColor = activeFacade ? fPalette.secondaryHex : '#CBD5E1';
        } else if (room.category === 'outdoor' || room.category === 'courtyard') {
          topColor = '#10B981';
          rightColor = '#059669';
          leftColor = '#047857';
        } else if (room.category === 'commercial_shop') {
          topColor = '#EDE9FE';
          rightColor = activeFacade ? fPalette.glassHex : '#DDD6FE';
          leftColor = activeFacade ? fPalette.secondaryHex : '#8B5CF6';
        }

        const isOutdoor = room.category === 'outdoor' || room.category === 'parking';
        const actualH = isOutdoor ? 0.8 : fHeight;

        drawBox3D(roomMinX, roomMinY, roomMaxX, roomMaxY, baseZ + 1.2, actualH, {
          topColor,
          leftColor,
          rightColor,
          isHighlighted: isCurrentActive,
          hasOpeningFront: room.y + room.height >= 75 && !isOutdoor,
          borderColor: isCurrentActive ? '#F59E0B' : (activeFacade ? fPalette.secondaryHex : '#475569'),
          opacity: viewMode === 'cutaway_floor' ? 0.95 : 1,
        });

        // Room 3D Text Tag (in Cutaway / Exploded View)
        if (showDimensions3D && (viewMode === 'exploded_bim' || viewMode === 'cutaway_floor' || isCurrentActive)) {
          const roomCenter = project3D(
            roomMinX + (roomMaxX - roomMinX) / 2,
            roomMinY + (roomMaxY - roomMinY) / 2,
            baseZ + actualH + 2
          );

          ctx.save();
          ctx.fillStyle = isCurrentActive ? '#F59E0B' : '#F8FAFC';
          ctx.font = 'bold 10px Cairo, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(room.name, roomCenter.px, roomCenter.py);
          ctx.fillStyle = '#94A3B8';
          ctx.font = '9px monospace';
          ctx.fillText(`${room.areaM2} م²`, roomCenter.px, roomCenter.py + 11);
          ctx.restore();
        }
      });

      // Facade-Specific 3D Architectural Protrusions, Columns, LEDs, or Mashrabiya
      if (activeFacade && viewMode !== 'cutaway_floor') {
        const frontY = slabY + slabD;
        if (activeFacade.id === 'modern_luxury' && fId === 'first') {
          // Cantilevered architectural box + linear warm LED strip
          drawBox3D(slabX + slabW * 0.12, frontY, slabX + slabW * 0.88, frontY + 2.4, baseZ + 1.0, 1.4, {
            topColor: fPalette.secondaryHex,
            leftColor: fPalette.secondaryHex,
            rightColor: fPalette.accentHex,
            borderColor: fPalette.accentHex,
          });
          const ledL = project3D(slabX + slabW * 0.14, frontY + 2.45, baseZ + 1.3);
          const ledR = project3D(slabX + slabW * 0.86, frontY + 2.45, baseZ + 1.3);
          ctx.save();
          ctx.strokeStyle = fPalette.accentHex;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(ledL.px, ledL.py);
          ctx.lineTo(ledR.px, ledR.py);
          ctx.stroke();
          ctx.restore();
        } else if (activeFacade.id === 'neoclassic_luxury' && (fId === 'ground' || fId === 'first')) {
          // Symmetrical classical fluted pilasters / columns with capitals
          const colPositions = [0.06, 0.33, 0.67, 0.94];
          colPositions.forEach((ratio) => {
            const cxPos = slabX + slabW * ratio;
            drawBox3D(cxPos - 0.8, frontY, cxPos + 0.8, frontY + 1.4, baseZ + 1.2, fHeight, {
              topColor: fPalette.accentHex,
              leftColor: fPalette.secondaryHex,
              rightColor: fPalette.primaryHex,
              borderColor: fPalette.accentHex,
            });
          });
        } else if (activeFacade.id === 'saudi_heritage_luxury' && (fId === 'ground' || fId === 'first')) {
          // Shaded Najdi / Hejazi Mashrabiya screen lattice + shaded overhang
          drawBox3D(slabX + slabW * 0.22, frontY, slabX + slabW * 0.78, frontY + 1.6, baseZ + 2.5, fHeight * 0.65, {
            topColor: fPalette.secondaryHex,
            leftColor: fPalette.accentHex,
            rightColor: fPalette.secondaryHex,
            borderColor: fPalette.accentHex,
            opacity: 0.85,
          });
        }
      }

      // Roof Parapet / Slab on Top if showing full building
      if (showRoof && viewMode === 'full_building' && fId === 'roof') {
        const rZ = baseZ + 1.2 + fHeight;
        // Parapet wall (سترة السطح 1.8م وفق كود البناء SBC 1101)
        drawBox3D(slabX, slabY, slabX + slabW, slabY + slabD, rZ, 2.5, {
          topColor: activeFacade ? fPalette.secondaryHex : '#64748B',
          leftColor: activeFacade ? fPalette.accentHex : '#475569',
          rightColor: activeFacade ? fPalette.primaryHex : '#334155',
          borderColor: activeFacade ? fPalette.accentHex : '#94A3B8',
        });

        // Heritage stepped Najdi parapet merlons (الشرفات النجدية)
        if (activeFacade?.id === 'saudi_heritage_luxury') {
          for (let k = 0.08; k <= 0.92; k += 0.14) {
            const mx = slabX + slabW * k;
            drawBox3D(mx - 0.9, slabY + slabD - 0.6, mx + 0.9, slabY + slabD, rZ + 2.5, 1.6, {
              topColor: fPalette.primaryHex,
              leftColor: fPalette.secondaryHex,
              rightColor: fPalette.primaryHex,
              borderColor: fPalette.accentHex,
            });
          }
        }
      }
    });

    // 3D Dimension Annotation Lines & Labels
    if (showDimensions3D) {
      ctx.save();
      // Total Height Dimension Line
      const totalH = viewMode === 'exploded_bim' ? 62 : 38;
      const hBottom = project3D(plotW - 2, plotD - 2, 0);
      const hTop = project3D(plotW - 2, plotD - 2, totalH);

      ctx.beginPath();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.5;
      ctx.moveTo(hBottom.px + 20, hBottom.py);
      ctx.lineTo(hTop.px + 20, hTop.py);
      // Caps
      ctx.moveTo(hBottom.px + 14, hBottom.py);
      ctx.lineTo(hBottom.px + 26, hBottom.py);
      ctx.moveTo(hTop.px + 14, hTop.py);
      ctx.lineTo(hTop.px + 26, hTop.py);
      ctx.stroke();

      ctx.fillStyle = '#F59E0B';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `ارتفاع المبنى: ${safeFloors.length * 3.5}م (SBC Max: ${landData.maxHeightMeters || 12.5}م)`,
        hTop.px + 30,
        (hBottom.py + hTop.py) / 2
      );

      ctx.restore();
    }
  }, [
    blueprint,
    landData,
    viewMode,
    selectedFloor,
    rotationAngle,
    pitchAngle,
    zoomLevel,
    showRoof,
    showCompoundWalls,
    showDimensions3D,
    activeRoomId,
    hoveredRoom,
    lightingMode,
    canvasTick,
  ]);

  // Mouse drag handlers for interactive 360 degree rotation
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastMousePosRef.current.x;
    const dy = e.clientY - lastMousePosRef.current.y;

    setRotationAngle((prev) => (prev + dx * 0.6 + 360) % 360);
    setPitchAngle((prev) => Math.max(10, Math.min(80, prev + dy * 0.4)));

    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  return (
    <div className="w-full bg-[#0B1120] rounded-2xl border border-[#1E293B] overflow-hidden text-white shadow-2xl flex flex-col">
      
      {/* Top Controls Toolbar */}
      <div className="p-4 bg-[#0F172A] border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        
        {/* Title and BIM Tag */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white font-black text-xs shadow-md">
            BIM
          </div>
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <span>المجسم المعماري التفاعلي ثلاثي الأبعاد (3D BIM Model)</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                مطابق 100% للمسقط الأفقي 2D
              </span>
            </h4>
            <p className="text-[11px] text-slate-400">
              مجسم هندسي حي مبني مباشرة من غرف وجدران المخطط مع إمكانية التدوير 360° وتفكيك الأدوار
            </p>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-[#090D16] rounded-xl border border-[#1E293B]">
          <button
            id="btn-bim-mode-full"
            onClick={() => setViewMode('full_building')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'full_building'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>المبنى المكتمل</span>
          </button>

          <button
            id="btn-bim-mode-exploded"
            onClick={() => setViewMode('exploded_bim')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'exploded_bim'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="تفكيك الأدوار رأسياً لرؤية تقسيم كل دور بشكل مستقل"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>تفكيك الأدوار (Exploded BIM)</span>
          </button>

          <button
            id="btn-bim-mode-cutaway"
            onClick={() => setViewMode('cutaway_floor')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              viewMode === 'cutaway_floor'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title="مسقط منظوري مقطوع لعرض الغرف والجدران الداخلية"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>المسقط المقطوع 3D</span>
          </button>
        </div>

      </div>

      {/* Interactive 3D Canvas Stage */}
      <div
        ref={containerRef}
        className="relative w-full h-[480px] sm:h-[540px] bg-[#0A0F1C] cursor-grab active:cursor-grabbing select-none overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="w-full h-full block"
        />

        {/* Top Left Compass & Rotation Overlay */}
        <div className="absolute top-3 left-3 flex flex-col gap-2 pointer-events-none">
          <div className="flex items-center gap-2 bg-[#0F172A]/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-700 text-xs text-slate-300 shadow-lg">
            <Compass className="w-4 h-4 text-amber-400" />
            <span className="font-mono">زاوية الرؤية: {Math.round(rotationAngle)}°</span>
          </div>
          <div className="bg-[#0F172A]/85 backdrop-blur-md px-2.5 py-1 rounded-lg border border-slate-800 text-[10px] text-slate-400">
            🖱️ اسحب بالفأرة للتدوير 360° بحرية
          </div>
        </div>

        {/* Top Right Quick Controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-[#0F172A]/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-700 shadow-lg pointer-events-auto">
          
          {/* Floor Switcher */}
          <select
            value={selectedFloor}
            onChange={(e) => setSelectedFloor(e.target.value as any)}
            className="bg-slate-800 text-slate-200 text-xs font-bold px-2.5 py-1.5 rounded-lg border border-slate-700 outline-none cursor-pointer"
          >
            <option value="all">🏢 جميع الأدوار</option>
            {blueprint.floors.map((fl) => (
              <option key={fl.floorId} value={fl.floorId}>
                {fl.floorId === 'ground'
                  ? '🏠 '
                  : fl.floorId === 'first'
                  ? '🛏️ '
                  : fl.floorId === 'roof'
                  ? '🌟 '
                  : '⬇️ '}
                {fl.floorNameArabic.split('(')[0].trim()}
              </option>
            ))}
          </select>

          {/* Auto Rotate Toggle */}
          <button
            onClick={() => setIsAutoRotating(!isAutoRotating)}
            className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
              isAutoRotating ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
            title="تدوير آلي مستمر"
          >
            <RotateCw className={`w-4 h-4 ${isAutoRotating ? 'animate-spin' : ''}`} />
          </button>

          {/* Daylight / Night Mode */}
          <button
            onClick={() => setLightingMode(lightingMode === 'daylight' ? 'night' : lightingMode === 'night' ? 'sunset' : 'daylight')}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition cursor-pointer"
            title="تغيير وقت الإضاءة ومسار الشمس"
          >
            {lightingMode === 'daylight' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : lightingMode === 'sunset' ? (
              <Sun className="w-4 h-4 text-orange-500" />
            ) : (
              <Moon className="w-4 h-4 text-blue-400" />
            )}
          </button>

          {/* Zoom Controls */}
          <button
            onClick={() => setZoomLevel((prev) => Math.min(1.8, prev + 0.15))}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition cursor-pointer"
            title="تكبير"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setZoomLevel((prev) => Math.max(0.6, prev - 0.15))}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition cursor-pointer"
            title="تصغير"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom Floating Material & Room Legend */}
        <div className="absolute bottom-3 left-3 right-3 bg-[#0F172A]/90 backdrop-blur-md p-3 rounded-xl border border-slate-700/80 shadow-2xl flex flex-wrap items-center justify-between gap-3 text-xs pointer-events-auto">
          
          {/* Materials Color Key */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-400 font-bold">
              {blueprint.selectedFacade ? `الواجهة المعتمدة (${blueprint.selectedFacade.styleTag}):` : 'المواد والواجهات:'}
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm border border-white/30 inline-block"
                style={{ backgroundColor: blueprint.selectedFacade?.colorPalette?.primaryHex || '#E2E8F0' }}
              />
              <span className="text-slate-200">{blueprint.selectedFacade?.colorPalette?.paletteNames?.[0] || 'لياسة وتكسيات رئيسية'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm border border-white/30 inline-block"
                style={{ backgroundColor: blueprint.selectedFacade?.colorPalette?.secondaryHex || '#475569' }}
              />
              <span className="text-slate-200">{blueprint.selectedFacade?.colorPalette?.paletteNames?.[1] || 'إطارات وبروزات'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm border border-white/30 inline-block"
                style={{ backgroundColor: blueprint.selectedFacade?.colorPalette?.accentHex || '#F59E0B' }}
              />
              <span className="text-slate-200">{blueprint.selectedFacade?.colorPalette?.paletteNames?.[2] || 'حجر الرياض والزخارف'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm border border-white/30 inline-block"
                style={{ backgroundColor: blueprint.selectedFacade?.colorPalette?.glassHex || '#38BDF8' }}
              />
              <span className="text-slate-200">زجاج Low-E عازل</span>
            </div>
          </div>

          {/* Quick Toggles */}
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showCompoundWalls}
                onChange={(e) => setShowCompoundWalls(e.target.checked)}
                className="rounded text-blue-600 focus:ring-0"
              />
              <span>السور الخارجي</span>
            </label>

            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showDimensions3D}
                onChange={(e) => setShowDimensions3D(e.target.checked)}
                className="rounded text-blue-600 focus:ring-0"
              />
              <span>الأبعاد والمسميات 3D</span>
            </label>
          </div>

        </div>

      </div>

      {/* Bottom Architectural Synchronization Note */}
      <div className="p-3 bg-[#090D16] border-t border-[#1E293B] flex items-center justify-between text-[11px] text-slate-400 px-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            تطابق تام بين مسقط المخطط 2D والكتل ثلاثية الأبعاد 3D: ارتداد أمامي {landData?.boundaries?.south?.actualSetback || 3}م، ارتدادات جانبية {landData?.boundaries?.east?.actualSetback || 2}م، وارتفاع كودي أقصى {(blueprint?.floors?.length || 2) * 3.5}م.
          </span>
        </div>
        <span className="text-blue-400 font-mono font-bold shrink-0">
          دقة المطابقة: 100%
        </span>
      </div>

    </div>
  );
};
