
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleHelp, Flag, Footprints, Hand, Lock, MessageSquareText, MousePointer2, Move, PanelLeft, PanelRight, Pentagon, Play, Redo2, RefreshCcw, ScanSearch, Square, Undo2, Wand } from "lucide-react";
import BootSplash from "./BootSplash";

// --- text width measurement (handles full/half width) ---
function measureLineWidth(text: string, font: string): number {
  const canvas = measureLineWidth._canvas || (measureLineWidth._canvas = document.createElement('canvas'));
  const ctx = canvas.getContext('2d');
  if (!ctx) return text.length * 10;
  ctx.font = font;
  return ctx.measureText(text).width;
}


const DEFAULT_STAGE_W = 1400;
const DEFAULT_STAGE_H = 900;
const PRACTICE_STAGE_W = 1200;
const PRACTICE_STAGE_H = 900;
const EDITOR_IMAGE_MAX_DIMENSION = 1500;
const INTERACTION_IMAGE_MAX_DIMENSION = 600;
const STORAGE_KEY = "climbing-problem-maker-stage-v1";
const ROUTE_INFO_STORAGE_KEY = "climbing-problem-maker-route-info-config-v1";
const FONT_HEAD = '"Orbitron", "Noto Sans JP", system-ui, sans-serif';
const FONT_BODY = '"Noto Sans JP", system-ui, sans-serif';
const APP_VERSION = "1.1";

const UNR_BLUE = "#41b4bb";
const UNR_PINK = "#eac8bd";
const INK_MAIN = "#2f3b40";
const INK_HEAD = "#2e6670";
const INK_SUB = "#6b7e84";

const FEEDBACK_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSd0ryVnrdzthilyzlPg59OTfuq-7bTfsMF-dH1BuSoEf79Zxw/viewform?usp=publish-editor";
const BUG_REPORT_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSc4c82WLyQTJvxhkZnpaSD7PI-UHzy4bL15Lj0wRab4eNwiEA/viewform?usp=dialog";
const PREVIEW_UNLOCK_STORAGE_KEY = "urpe-preview-unlock-auth-v1";
const PREVIEW_UNLOCK_PASSWORD = "unr0ch3r";
const PREVIEW_ROUTE_LIMIT = 2;

function loadPreviewUnlockAuth() {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(PREVIEW_UNLOCK_STORAGE_KEY) === "ok";
  } catch {
    return false;
  }
}

function savePreviewUnlockAuth(value: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (value) {
      window.sessionStorage.setItem(PREVIEW_UNLOCK_STORAGE_KEY, "ok");
    } else {
      window.sessionStorage.removeItem(PREVIEW_UNLOCK_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}


type Tool = "select" | "pan" | "zoom" | "circle" | "rect" | "polygon" | "detect" | "marker";
type ShapeType = "circle" | "rect" | "polygon";
type FootRule = "自由" | "限定";
type ViewMode = "editor" | "sheet";
type RightPanelMode = "edit" | "routeInfoSettings";

type Point = { x: number; y: number };
type MarkerKind = "start" | "goal" | "foot" | "left" | "right" | "hand" | "text";
type Bounds = { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };

type ShapeTags = {
  start: boolean;
  goal: boolean;
  foot: boolean;
  memo: string;
};

type ShapeItem = {
  id: string;
  routeId: string;
  index: number;
  shapeType: ShapeType;
  color: string;
  points?: Point[];
  center?: Point;
  radius?: number;
  rect?: { x: number; y: number; width: number; height: number };
  rotation?: number;
  bounds: Bounds;
  seed?: Point;
  threshold?: number;
  lineOffset?: number;
  tags: ShapeTags;
};

type MarkerItem = {
  id: string;
  routeId: string;
  kind: MarkerKind;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  text?: string;
};

type DraftShape =
  | { type: "circle"; center: Point; radius: number }
  | { type: "rect"; x: number; y: number; width: number; height: number }
  | null;

type RouteMeta = {
  title: string;
  grade: string;
  area: string;
  setter: string;
  comment: string;
  colorName: string;
  footRule: FootRule;
  createdAt: string;
};

type RouteItem = RouteMeta & {
  id: string;
  color: string;
  isVisible: boolean;
  useCustomColor?: boolean;
};

type GradeOption = {
  id: string;
  label: string;
  color: string;
};

type RouteInfoConfig = {
  gradeOptions: GradeOption[];
  areaOptions: string[];
};

type ImageState = { src: string; displaySrc?: string; interactionDisplaySrc?: string; lowResDisplaySrc?: string; width: number; height: number; name: string; originalWidth?: number; originalHeight?: number };
type ViewState = { zoom: number; offsetX: number; offsetY: number };
type Selection = { kind: "shape"; id: string } | { kind: "marker"; id: string } | null;
type MultiSelection = { shapeIds: string[]; markerIds: string[] };

type HistorySnapshot = {
  routes: RouteItem[];
  activeRouteId: string;
  shapes: ShapeItem[];
  markers: MarkerItem[];
  selection: Selection;
  multiSelection: MultiSelection;
};

type TransformTarget = {
  kind: "shape" | "marker";
  id: string;
  center: Point;
  rotation: number; // radians
  boundaryPoints: Point[];
};

type DetectDraft = {
  polygon: Point[];
  bounds: Bounds;
  center: Point;
  count: number;
  threshold: number;
  seed: Point;
  label?: string;
};

type MarqueeRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};


const SHAPE_COLORS = [
  "#ec4899",
  "#f59e0b",
  "#22c55e",
  "#3b82f6",
  "#0f172a",
];

const DEFAULT_GRADE_OPTIONS: GradeOption[] = [
  { id: "grade_8q", label: "8Q", color: "#fdbfcb" },
  { id: "grade_7q", label: "7Q", color: "#6db7e6" },
  { id: "grade_6q", label: "6Q", color: "#e0aa2f" },
  { id: "grade_5q", label: "5Q", color: "#db4b2f" },
  { id: "grade_4q", label: "4Q", color: "#4c63e6" },
  { id: "grade_3q", label: "3Q", color: "#67a82f" },
  { id: "grade_2q", label: "2Q", color: "#e6e126" },
  { id: "grade_1q", label: "1Q", color: "#8a5a2b" },
  { id: "grade_1d", label: "1D", color: "#4a4a4a" },
  { id: "grade_2d", label: "2D->", color: "#bdbdbd" },
];
const DEFAULT_AREA_OPTIONS = ["KINK SLAB", "STAR FACE", "FANG KANTE", "MONSTER MOUTH", "PENTAGON FACE", "GIGANTIC BLUGE"];

function defaultRouteInfoConfig(): RouteInfoConfig {
  return {
    gradeOptions: DEFAULT_GRADE_OPTIONS.map((item) => ({ ...item })),
    areaOptions: [...DEFAULT_AREA_OPTIONS],
  };
}

function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function uniqueNonEmptyOptions(values: string[]) {
  return values.map((value) => value.trim()).filter((value, index, arr) => value.length > 0 && arr.indexOf(value) === index);
}
function normalizeGradeOptions(values: any[] | undefined): GradeOption[] {
  const seen = new Set<string>();
  const normalized = (Array.isArray(values) ? values : [])
    .map((item, index) => {
      if (typeof item === "string") {
        const label = item.trim();
        if (!label) return null;
        return { id: uid(`grade_${index + 1}`), label, color: "#94a3b8" } as GradeOption;
      }
      if (item && typeof item === "object") {
        const label = String((item as any).label ?? "").trim();
        if (!label) return null;
        return {
          id: String((item as any).id ?? uid(`grade_${index + 1}`)),
          label,
          color: String((item as any).color ?? "#94a3b8"),
        } as GradeOption;
      }
      return null;
    })
    .filter((item): item is GradeOption => Boolean(item))
    .filter((item) => {
      const key = item.label.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return normalized.length ? normalized : DEFAULT_GRADE_OPTIONS.map((item) => ({ ...item }));
}
function gradeLabels(options: GradeOption[]) {
  return options.map((item) => item.label);
}
function ensureOptionIncludesCurrent(options: string[], current: string) {
  if (!current) return options.length ? options : [""];
  return options.includes(current) ? options : [current, ...options];
}
function getGradeColor(options: GradeOption[], grade: string) {
  return options.find((item) => item.label === grade)?.color ?? "#94a3b8";
}
function routeMetaPrimary(route: RouteItem) {
  return [route.grade, route.area, route.footRule].filter(Boolean).join(" / ");
}
function routeMetaSecondary(route: RouteItem) {
  return [route.setter, route.createdAt].filter(Boolean).join(" / ");
}
function defaultRouteMeta(): RouteMeta {
  return {
    title: "LD 1",
    grade: DEFAULT_GRADE_OPTIONS[3]?.label ?? DEFAULT_GRADE_OPTIONS[0]?.label ?? "",
    area: DEFAULT_AREA_OPTIONS[0] ?? "",
    setter: "",
    comment: "",
    colorName: "ピンク",
    footRule: "限定",
    createdAt: new Date().toISOString().slice(0, 10),
  };
}

function defaultRouteItem(index = 1): RouteItem {
  const base = defaultRouteMeta();
  const gradeColor = getGradeColor(DEFAULT_GRADE_OPTIONS, base.grade);
  return {
    id: uid("route"),
    ...base,
    title: `LD ${index}`,
    color: gradeColor,
    colorName: "",
    isVisible: true,
    useCustomColor: false,
  };
}
function markerLabel(kind: MarkerKind) {
  if (kind === "left") return "L";
  if (kind === "right") return "R";
  if (kind === "text") return "TEXT";
  return "";
}

function markerIconSize(kind: MarkerKind) {
  if (kind === "start" || kind === "goal") return 24;
  if (kind === "foot" || kind === "hand") return 19.2;
  if (kind === "text") return 22;
  return 0;
}

function markerTextSize(kind: MarkerKind) {
  if (kind === "left" || kind === "right") return 13.2;
  if (kind === "text") return 22;
  return 0;
}

function markerRawTextValue(marker: MarkerItem) {
  if (marker.kind === "text") return (marker.text ?? "").replace(/\r\n?/g, "\n");
  return "";
}

function markerTextValue(marker: MarkerItem) {
  if (marker.kind === "left") return "L";
  if (marker.kind === "right") return "R";
  if (marker.kind === "text") return markerRawTextValue(marker);
  return "";
}

function markerTextLines(marker: MarkerItem) {
  const raw = markerTextValue(marker);
  return raw.split("\n").map((line) => line.trimEnd());
}

function markerVisualSize(marker: MarkerItem) {

  const haloPad = 3.5;
  if (marker.kind === "left" || marker.kind === "right") {
    const fontSize = markerTextSize(marker.kind);
    return { width: fontSize + haloPad * 2, height: fontSize + haloPad * 2 };
  }
  if (marker.kind === "text") {
    const fontSize = markerTextSize(marker.kind);
    const lines = markerTextLines(marker);
    const lineHeight = fontSize * 1.12;
    const font = `${fontSize}px ${FONT_HEAD}`;
    const measuredWidth = Math.max(fontSize * 1.6, ...lines.map((line) => measureLineWidth(line || " ", font)));
    const horizontalPad = 10;
    const verticalPad = 4;
    return {
      width: measuredWidth + horizontalPad * 2,
      height: lineHeight * Math.max(1, lines.length) + verticalPad * 2,
    };
  }
  const icon = markerIconSize(marker.kind);
  return { width: icon + haloPad * 2, height: icon + haloPad * 2 };
}

function markerVisualHalfExtent(marker: MarkerItem) {
  const size = markerVisualSize(marker);
  return Math.max(size.width, size.height) * 0.5;
}

function markerBaseRadius(marker: MarkerItem) {
  return markerVisualHalfExtent(marker);
}

function markerHitRadius(marker: MarkerItem) {
  return markerVisualHalfExtent(marker) * (marker.scale || 1) + 10;
}

function markerBodyHitTest(marker: MarkerItem, p: Point) {
  if (marker.kind === "text") {
    const size = markerVisualSize(marker);
    const halfW = (size.width * (marker.scale || 1)) * 0.5;
    const halfH = (size.height * (marker.scale || 1)) * 0.5;
    const corners = [
      { x: marker.x - halfW, y: marker.y - halfH },
      { x: marker.x + halfW, y: marker.y - halfH },
      { x: marker.x + halfW, y: marker.y + halfH },
      { x: marker.x - halfW, y: marker.y + halfH },
    ].map((pt) => rotateAround(pt, { x: marker.x, y: marker.y }, (marker.rotation * Math.PI) / 180));
    return pointInPolygon(p, corners);
  }
  return pointDistance(p, { x: marker.x, y: marker.y }) <= markerHitRadius(marker);
}

function rotateMarkerPoint(point: Point, marker: MarkerItem): Point {
  const angle = (marker.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: marker.x + point.x * cos - point.y * sin,
    y: marker.y + point.x * sin + point.y * cos,
  };
}

function markerHandles(marker: MarkerItem, zoom: number) {
  const r = markerBaseRadius(marker) * (marker.scale || 1);
  const gap = 26 / Math.max(zoom, 0.001);

  if (marker.kind === "text") {
    const size = markerVisualSize(marker);
    const halfW = (size.width * (marker.scale || 1)) * 0.5;
    const halfH = (size.height * (marker.scale || 1)) * 0.5;
    const textGap = gap * 0.6;
    return {
      move: { x: marker.x, y: marker.y },
      rotate: rotateMarkerPoint({ x: 0, y: -(halfH + textGap) }, marker),
      scale: rotateMarkerPoint({ x: halfW + textGap * 0.35, y: halfH + textGap * 0.35 }, marker),
    };
  }

  return {
    move: { x: marker.x, y: marker.y },
    rotate: rotateMarkerPoint({ x: 0, y: -(r + gap) }, marker),
    scale: rotateMarkerPoint({ x: r + gap * 0.4, y: r + gap * 0.4 }, marker),
  };
}

function markerBounds(marker: MarkerItem, zoom: number) {
  const selectionScale = 0.7;
  const half = markerVisualHalfExtent(marker) * (marker.scale || 1) * selectionScale;
  const pad = (10 * selectionScale) / Math.max(zoom, 0.001);
  return { x: marker.x - half - pad, y: marker.y - half - pad, size: (half + pad) * 2 };
}

function renderSharedHandles(handles: { move: Point; rotate: Point; scale: Point; delete?: Point; deleteRotation?: number }, viewZoom: number) {
  const invZoom = 1 / Math.max(viewZoom, 0.001);
  const lineWidth = 2.4 * invZoom;
  const dashA = 8 * invZoom;
  const dashB = 6 * invZoom;
  const moveR = 8.5 * invZoom;
  const rotateR = 8 * invZoom;
  const scaleR = 8.5 * invZoom;
  const deleteR = 9.5 * invZoom;
  const handleStroke = 3 * invZoom;
  const deleteIconSize = 15 * invZoom;

  return (
    <>
      <line
        x1={handles.move.x}
        y1={handles.move.y}
        x2={handles.rotate.x}
        y2={handles.rotate.y}
        stroke="rgba(236,72,153,0.72)"
        strokeWidth={lineWidth}
        strokeDasharray={`${dashA} ${dashB}`}
      />
      <circle cx={handles.move.x} cy={handles.move.y} r={moveR} fill="#41b4bb" stroke="#fff" strokeWidth={handleStroke} />
      <circle cx={handles.rotate.x} cy={handles.rotate.y} r={rotateR} fill="#f472b6" stroke="#fff" strokeWidth={handleStroke} />
      <circle cx={handles.scale.x} cy={handles.scale.y} r={scaleR} fill="#ffd84d" stroke="#fff" strokeWidth={handleStroke} />
      {handles.delete ? (
        <g transform={`translate(${handles.delete.x} ${handles.delete.y}) rotate(${((handles.deleteRotation ?? 0) * 180) / Math.PI})`}>
          <circle cx={0} cy={0} r={deleteR} fill="#ef4444" stroke="#ffffff" strokeWidth={3 * invZoom} />
          <line
            x1={-deleteIconSize * 0.32}
            y1={-deleteIconSize * 0.32}
            x2={deleteIconSize * 0.32}
            y2={deleteIconSize * 0.32}
            stroke="#ffffff"
            strokeWidth={3 * invZoom}
            strokeLinecap="round"
          />
          <line
            x1={deleteIconSize * 0.32}
            y1={-deleteIconSize * 0.32}
            x2={-deleteIconSize * 0.32}
            y2={deleteIconSize * 0.32}
            stroke="#ffffff"
            strokeWidth={3 * invZoom}
            strokeLinecap="round"
          />
          <circle cx={0} cy={0} r={deleteR} fill="transparent" />
        </g>
      ) : null}
    </>
  );
}

function shapeBoundaryPoints(shape: ShapeItem, viewZoom: number): Point[] {
  const pad = 8 / Math.max(viewZoom, 0.001);

  if (shape.shapeType === "circle" && shape.center && typeof shape.radius === "number") {
    const r = Math.max(2, shape.radius + (shape.lineOffset ?? 0));
    const angle = shape.rotation ?? 0;
    const base = [
      { x: shape.center.x - r - pad, y: shape.center.y - r - pad },
      { x: shape.center.x + r + pad, y: shape.center.y - r - pad },
      { x: shape.center.x + r + pad, y: shape.center.y + r + pad },
      { x: shape.center.x - r - pad, y: shape.center.y + r + pad },
    ];
    return base.map((p) => rotateAround(p, shape.center!, angle));
  }

  const pts = orientedBoundaryPoints(shape, viewZoom);
  return pts ?? [];
}

function markerBoundaryPoints(marker: MarkerItem, viewZoom: number): Point[] {
  const center = { x: marker.x, y: marker.y };
  const angle = (marker.rotation * Math.PI) / 180;

  if (marker.kind === "text") {
    const size = markerVisualSize(marker);
    const selectionScale = 0.7;
    const pad = (8 * selectionScale) / Math.max(viewZoom, 0.001);
    const halfW = (size.width * (marker.scale || 1)) * 0.5 * selectionScale + pad;
    const halfH = (size.height * (marker.scale || 1)) * 0.5 * selectionScale + pad;
    const base = [
      { x: center.x - halfW, y: center.y - halfH },
      { x: center.x + halfW, y: center.y - halfH },
      { x: center.x + halfW, y: center.y + halfH },
      { x: center.x - halfW, y: center.y + halfH },
    ];
    return base.map((p) => rotateAround(p, center, angle));
  }

  const bounds = markerBounds(marker, viewZoom);
  const base = [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.size, y: bounds.y },
    { x: bounds.x + bounds.size, y: bounds.y + bounds.size },
    { x: bounds.x, y: bounds.y + bounds.size },
  ];
  return base.map((p) => rotateAround(p, center, angle));
}

function targetBoundaryElement(target: TransformTarget, viewZoom: number) {
  const invZoom = 1 / Math.max(viewZoom, 0.001);
  return (
    <path
      d={roundedClosedPath(target.boundaryPoints, 28 * invZoom)}
      fill="none"
      stroke="rgba(65,180,187,0.95)"
      strokeWidth={3.25 * invZoom}
      strokeLinejoin="round"
      strokeDasharray={`${12 * invZoom} ${7 * invZoom}`}
    />
  );
}

function targetHandles(target: TransformTarget, zoom: number) {
  const center = target.center;
  const path = target.boundaryPoints;
  const gap = 26 / Math.max(zoom, 0.001);

  const radius = Math.max(
    8 / Math.max(zoom, 0.001),
    ...path.map((p) => pointDistance(center, p))
  );

  const upDir = { x: Math.sin(target.rotation), y: -Math.cos(target.rotation) };
  const rightDir = { x: Math.cos(target.rotation), y: Math.sin(target.rotation) };
  const diagDir = normalizedDirection({ x: 0, y: 0 }, { x: upDir.x + rightDir.x, y: upDir.y + rightDir.y });
  const leftDir = { x: -rightDir.x, y: -rightDir.y };

  let rotateDistance = radius + gap * 0.1;
  let scaleDistance = radius + gap * 0.45;
  let deleteDistance = radius + gap * 0.65;
  let markerScaleRightBias = 0;
  let markerDeleteRightBias = 0;

  if (target.kind === "marker" && path.length > 0) {
    let upExtent = 0;
    let rightExtent = 0;
    for (const p of path) {
      const dx = p.x - center.x;
      const dy = p.y - center.y;
      upExtent = Math.max(upExtent, dx * upDir.x + dy * upDir.y);
      rightExtent = Math.max(rightExtent, dx * rightDir.x + dy * rightDir.y);
    }
    rotateDistance = upExtent + gap * 1;
    scaleDistance = Math.max(10 / Math.max(zoom, 0.001), Math.max(rightExtent, upExtent) - gap * 0.18);
    deleteDistance = Math.max(10 / Math.max(zoom, 0.001), Math.max(rightExtent, upExtent) - gap * 0.1);
    markerScaleRightBias = gap * 0.54;
    markerDeleteRightBias = gap * 0.54;
  }

  const markerTopRight = target.kind === "marker" && path.length >= 4 ? path[1] : null;
  const markerBottomRight = target.kind === "marker" && path.length >= 4 ? path[2] : null;

  const shapeTopLeft = target.kind === "shape" && path.length >= 4 ? path[0] : null;
  const shapeTopRight = target.kind === "shape" && path.length >= 4 ? path[1] : null;
  const shapeBottomRight = target.kind === "shape" && path.length >= 4 ? path[2] : null;
  const shapeBottomLeft = target.kind === "shape" && path.length >= 4 ? path[3] : null;
  const shapeTopCenter =
    shapeTopLeft && shapeTopRight
      ? { x: (shapeTopLeft.x + shapeTopRight.x) / 2, y: (shapeTopLeft.y + shapeTopRight.y) / 2 }
      : null;
  const shapeLeftCenter =
    shapeTopLeft && shapeBottomLeft
      ? { x: (shapeTopLeft.x + shapeBottomLeft.x) / 2, y: (shapeTopLeft.y + shapeBottomLeft.y) / 2 }
      : null;
  const shapeHandleGap = gap * 1.0;

  const handles: {
    move: Point;
    rotate: Point;
    scale: Point;
    offset?: Point;
    delete?: Point;
    deleteRotation?: number;
  } = {
    move: center,
    rotate:
      shapeTopCenter
        ? {
            x: shapeTopCenter.x + upDir.x * shapeHandleGap,
            y: shapeTopCenter.y + upDir.y * shapeHandleGap,
          }
        : {
            x: center.x + upDir.x * rotateDistance,
            y: center.y + upDir.y * rotateDistance,
          },
    scale:
      markerTopRight
        ? {
            x: markerTopRight.x + diagDir.x * (gap * 0.42) + rightDir.x * (gap * 0.18),
            y: markerTopRight.y + diagDir.y * (gap * 0.42) + rightDir.y * (gap * 0.18),
          }
        : shapeTopRight
          ? {
              x: shapeTopRight.x + diagDir.x * shapeHandleGap,
              y: shapeTopRight.y + diagDir.y * shapeHandleGap,
            }
          : {
              x: center.x + diagDir.x * scaleDistance + rightDir.x * markerScaleRightBias,
              y: center.y + diagDir.y * scaleDistance + rightDir.y * markerScaleRightBias,
            },
  };

  if (target.kind === "shape") {
    handles.offset = shapeLeftCenter
      ? {
          x: shapeLeftCenter.x + leftDir.x * shapeHandleGap,
          y: shapeLeftCenter.y + leftDir.y * shapeHandleGap,
        }
      : {
          x: center.x + leftDir.x * (radius + gap * 0.45),
          y: center.y + leftDir.y * (radius + gap * 0.45),
        };
  }

  const downRightDir = normalizedDirection({ x: 0, y: 0 }, { x: rightDir.x - upDir.x, y: rightDir.y - upDir.y });
  handles.delete = markerBottomRight
    ? {
        x: markerBottomRight.x + downRightDir.x * (gap * 0.5) + rightDir.x * (gap * 0.12),
        y: markerBottomRight.y + downRightDir.y * (gap * 0.5) + rightDir.y * (gap * 0.12),
      }
    : shapeBottomRight
      ? {
          x: shapeBottomRight.x + downRightDir.x * shapeHandleGap,
          y: shapeBottomRight.y + downRightDir.y * shapeHandleGap,
        }
      : {
          x: center.x + downRightDir.x * deleteDistance + rightDir.x * markerDeleteRightBias,
          y: center.y + downRightDir.y * deleteDistance + rightDir.y * markerDeleteRightBias,
        };
  handles.deleteRotation = target.rotation;

  return handles;
}

function shapeToTransformTarget(shape: ShapeItem, zoom: number): TransformTarget {
  const center = shapeCenter(shape);
  return {
    kind: "shape",
    id: shape.id,
    center,
    rotation: shape.rotation ?? shapeOrientationRad(shape),
    boundaryPoints: shapeBoundaryPoints(shape, zoom),
  };
}

function markerToTransformTarget(marker: MarkerItem, zoom: number): TransformTarget {
  return {
    kind: "marker",
    id: marker.id,
    center: { x: marker.x, y: marker.y },
    rotation: (marker.rotation * Math.PI) / 180,
    boundaryPoints: markerBoundaryPoints(marker, zoom),
  };
}

function applyTargetTranslate(
  target: TransformTarget,
  selectionId: string,
  dx: number,
  dy: number,
  setShapes: React.Dispatch<React.SetStateAction<ShapeItem[]>>,
  setMarkers: React.Dispatch<React.SetStateAction<MarkerItem[]>>
) {
  if (target.kind === "shape") {
    setShapes((prev) =>
      prev.map((shape) => (shape.id === selectionId ? translateShape(shape, dx, dy) : shape))
    );
    return;
  }
  setMarkers((prev) =>
    prev.map((marker) => (marker.id === selectionId ? { ...marker, x: marker.x + dx, y: marker.y + dy } : marker))
  );
}

function applyTargetRotate(
  target: TransformTarget,
  selectionId: string,
  baseTarget: any,
  delta: number,
  setShapes: React.Dispatch<React.SetStateAction<ShapeItem[]>>,
  setMarkers: React.Dispatch<React.SetStateAction<MarkerItem[]>>
) {
  if (target.kind === "shape") {
    setShapes((prev) => prev.map((shape) => (shape.id === selectionId ? rotateShape(baseTarget as ShapeItem, delta) : shape)));
    return;
  }
  const base = baseTarget as MarkerItem;
  setMarkers((prev) =>
    prev.map((marker) => (marker.id === selectionId ? { ...base, rotation: base.rotation + (delta * 180) / Math.PI } : marker))
  );
}

function applyTargetScale(
  target: TransformTarget,
  selectionId: string,
  baseTarget: any,
  ratio: number,
  setShapes: React.Dispatch<React.SetStateAction<ShapeItem[]>>,
  setMarkers: React.Dispatch<React.SetStateAction<MarkerItem[]>>
) {
  if (target.kind === "shape") {
    setShapes((prev) => prev.map((shape) => (shape.id === selectionId ? scaleShape(baseTarget as ShapeItem, ratio) : shape)));
    return;
  }
  const base = baseTarget as MarkerItem;
  const nextScale = Math.max(0.45, base.scale * ratio);
  setMarkers((prev) => prev.map((marker) => (marker.id === selectionId ? { ...base, scale: nextScale } : marker)));
}

function calcBounds(points: Point[]): Bounds {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}
function pointDistance(a: Point, b: Point) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
function rotateAround(point: Point, center: Point, angleRad: number): Point {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

function centroid(points: Point[]): Point {
  let x = 0, y = 0;
  for (const p of points) { x += p.x; y += p.y; }
  return { x: x / points.length, y: y / points.length };
}
function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
function normalizeRect(a: Point, b: Point): MarqueeRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}
function rectContainsPoint(rect: MarqueeRect, point: Point) {
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
}
function rectsIntersect(a: MarqueeRect, b: MarqueeRect) {
  return a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y;
}
function fitView(imageW: number, imageH: number, stageW: number, stageH: number): ViewState {
  if (!imageW || !imageH || !stageW || !stageH) return { zoom: 1, offsetX: 0, offsetY: 0 };
  const zoom = Math.min(stageW / imageW, stageH / imageH);
  return {
    zoom,
    offsetX: (stageW - imageW * zoom) / 2,
    offsetY: (stageH - imageH * zoom) / 2,
  };
}

async function createStagePreviewUrl(img: HTMLImageElement, maxDimension = 1600, quality = 0.82): Promise<string | null> {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  const longest = Math.max(w, h);
  if (longest <= maxDimension) return null;

  const scale = maxDimension / longest;
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
  );
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

async function loadImageElement(src: string) {
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`image load failed: ${src}`));
    img.src = src;
  });
  return img;
}

function scalePointBy(point: Point, sx: number, sy: number): Point {
  return { x: point.x * sx, y: point.y * sy };
}

function scaleBoundsBy(bounds: Bounds, sx: number, sy: number): Bounds {
  return {
    minX: bounds.minX * sx,
    minY: bounds.minY * sy,
    maxX: bounds.maxX * sx,
    maxY: bounds.maxY * sy,
    width: bounds.width * sx,
    height: bounds.height * sy,
  };
}

function scaleShapeBy(shape: ShapeItem, sx: number, sy: number): ShapeItem {
  const next: ShapeItem = {
    ...shape,
    bounds: scaleBoundsBy(shape.bounds, sx, sy),
    center: shape.center ? scalePointBy(shape.center, sx, sy) : shape.center,
    radius: typeof shape.radius === "number" ? shape.radius * Math.max(sx, sy) : shape.radius,
    rect: shape.rect ? { x: shape.rect.x * sx, y: shape.rect.y * sy, width: shape.rect.width * sx, height: shape.rect.height * sy } : shape.rect,
    points: shape.points?.map((pt) => scalePointBy(pt, sx, sy)),
    seed: shape.seed ? scalePointBy(shape.seed, sx, sy) : shape.seed,
  };
  return next;
}

function getImageDataFromImage(img: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}
function rgbaAt(imageData: ImageData, x: number, y: number) {
  const { width, data } = imageData;
  const i = (y * width + x) * 4;
  return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
}
function colorDistance(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) {
  const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}
function convexHull(points: Point[]): Point[] {
  if (points.length <= 3) return points.slice();
  const pts = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}
function simplifyPolygon(points: Point[], step = 3): Point[] {
  if (points.length <= 16) return points;
  const out: Point[] = [];
  for (let i = 0; i < points.length; i += step) out.push(points[i]);
  return out.length >= 3 ? out : points;
}
function smoothPolygon(points: Point[]): Point[] {
  if (points.length < 4) return points;
  return points.map((p, i) => {
    const prev = points[(i - 1 + points.length) % points.length];
    const next = points[(i + 1) % points.length];
    return { x: (prev.x + p.x * 2 + next.x) / 4, y: (prev.y + p.y * 2 + next.y) / 4 };
  });
}

function averageSeedPoint(imageData: ImageData, sx: number, sy: number, radius = 3): Point {
  const width = imageData.width;
  const height = imageData.height;
  let totalWeight = 0;
  let sumX = 0;
  let sumY = 0;
  let base = rgbaAt(imageData, clamp(Math.round(sx), 0, width - 1), clamp(Math.round(sy), 0, height - 1));

  for (let yy = -radius; yy <= radius; yy += 1) {
    for (let xx = -radius; xx <= radius; xx += 1) {
      const x = clamp(Math.round(sx + xx), 0, width - 1);
      const y = clamp(Math.round(sy + yy), 0, height - 1);
      const c = rgbaAt(imageData, x, y);
      const dist = Math.sqrt(xx * xx + yy * yy);
      const spatial = Math.max(0.15, 1 - dist / Math.max(1, radius + 0.5));
      const colorSim = 1 / (1 + colorDistance(base, c) * 0.06);
      const weight = spatial * colorSim;
      totalWeight += weight;
      sumX += x * weight;
      sumY += y * weight;
    }
  }
  if (totalWeight <= 0) return { x: sx, y: sy };
  return { x: sumX / totalWeight, y: sumY / totalWeight };
}


function buildDetectCandidates(
  imageData: ImageData,
  seedPoint: Point,
  threshold: number
): DetectDraft[] {
  const presets: DetectPreset[] = [
    { id: "tight", label: "小さめ", threshold: Math.max(8, threshold - 10) },
    { id: "base", label: "標準", threshold },
    { id: "wide", label: "広め", threshold: Math.min(110, threshold + 12) },
  ];

  return uniqueDetectDrafts(
    presets
      .map((preset) => {
        const res = detectRegionPolygon(imageData, seedPoint.x, seedPoint.y, preset.threshold, 50000);
        return res ? { ...res, label: preset.label, threshold: preset.threshold } : null;
      })
      .filter(Boolean) as DetectDraft[]
  );
}


function polygonToSparsePoints(poly: Point[], step = 6): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i += Math.max(1, step)) out.push(poly[i]);
  return out.length ? out : poly;
}

function mergeDetectFromSamples(
  imageData: ImageData,
  samples: Point[],
  threshold: number
): DetectDraft | null {
  const merged: Point[] = [];
  const usedSeeds: Point[] = [];

  for (const sample of samples) {
    const seed = averageSeedPoint(imageData, sample.x, sample.y, 3);
    const tooClose = usedSeeds.some((s) => pointDistance(s, seed) < 10);
    if (tooClose) continue;
    usedSeeds.push(seed);

    const res = detectRegionPolygon(imageData, seed.x, seed.y, threshold, 50000);
    if (!res) continue;
    merged.push(...polygonToSparsePoints(res.polygon, Math.max(1, Math.floor(res.polygon.length / 24))));
  }

  if (merged.length < 12) return null;

  let poly = convexHull(merged);
  poly = smoothPolygon(simplifyPolygon(poly, Math.max(1, Math.floor(poly.length / 24))));
  if (poly.length < 3) return null;

  const bounds = calcBounds(poly);
  return {
    polygon: poly,
    bounds,
    center: centroid(poly),
    count: merged.length,
    threshold,
    seed: usedSeeds[0] ?? samples[0],
  };
}

function uniqueDetectDrafts(candidates: DetectDraft[]): DetectDraft[] {
  const out: DetectDraft[] = [];
  for (const cand of candidates) {
    const dupe = out.some((existing) => {
      const dx = existing.center.x - cand.center.x;
      const dy = existing.center.y - cand.center.y;
      const centerDist = Math.sqrt(dx * dx + dy * dy);
      const areaA = Math.max(1, existing.bounds.width * existing.bounds.height);
      const areaB = Math.max(1, cand.bounds.width * cand.bounds.height);
      const areaRatio = Math.max(areaA, areaB) / Math.min(areaA, areaB);
      return centerDist < 18 && areaRatio < 1.35;
    });
    if (!dupe) out.push(cand);
  }
  return out;
}
function detectRegionPolygon(imageData: ImageData, sx: number, sy: number, threshold = 40, maxPixels = 50000): DetectDraft | null {
  const width = imageData.width, height = imageData.height;
  const startX = clamp(Math.round(sx), 0, width - 1);
  const startY = clamp(Math.round(sy), 0, height - 1);
  const seedColor = rgbaAt(imageData, startX, startY);
  const visited = new Uint8Array(width * height);
  const qx = new Int32Array(maxPixels);
  const qy = new Int32Array(maxPixels);
  let head = 0, tail = 0;
  const maskPoints: Point[] = [];
  let sumX = 0, sumY = 0;

  const push = (x: number, y: number) => {
    if (tail >= maxPixels) return;
    qx[tail] = x; qy[tail] = y; tail += 1;
  };

  push(startX, startY);
  visited[startY * width + startX] = 1;

  while (head < tail) {
    const x = qx[head], y = qy[head];
    head += 1;
    const c = rgbaAt(imageData, x, y);
    if (c.a === 0 || colorDistance(seedColor, c) > threshold) continue;
    maskPoints.push({ x, y });
    sumX += x; sumY += y;

    const neighbors = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const idx = ny * width + nx;
      if (visited[idx]) continue;
      visited[idx] = 1;
      if (tail < maxPixels) push(nx, ny);
    }
  }

  if (maskPoints.length < 24) return null;
  let poly = convexHull(maskPoints.filter((_, i) => i % Math.max(1, Math.floor(maskPoints.length / 250)) === 0));
  poly = smoothPolygon(simplifyPolygon(poly, Math.max(1, Math.floor(poly.length / 20))));
  if (poly.length < 3) return null;

  return {
    polygon: poly,
    bounds: calcBounds(poly),
    center: { x: sumX / maskPoints.length, y: sumY / maskPoints.length },
    count: maskPoints.length,
    threshold,
    seed: { x: startX, y: startY },
  };
}
function shapeBoundsFromItem(item: ShapeItem): Bounds {
  if (item.shapeType === "circle" && item.center && typeof item.radius === "number") {
    return {
      minX: item.center.x - item.radius,
      minY: item.center.y - item.radius,
      maxX: item.center.x + item.radius,
      maxY: item.center.y + item.radius,
      width: item.radius * 2,
      height: item.radius * 2,
    };
  }
  if (item.shapeType === "rect" && item.rect) {
    return {
      minX: item.rect.x,
      minY: item.rect.y,
      maxX: item.rect.x + item.rect.width,
      maxY: item.rect.y + item.rect.height,
      width: item.rect.width,
      height: item.rect.height,
    };
  }
  return calcBounds(item.points || []);
}

function rotatePoint(point: Point, center: Point, angleRad: number): Point {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

function scalePoint(point: Point, center: Point, scale: number): Point {
  return {
    x: center.x + (point.x - center.x) * scale,
    y: center.y + (point.y - center.y) * scale,
  };
}

function shapeCenter(shape: ShapeItem): Point {
  if (shape.center) return shape.center;
  if (shape.shapeType === "rect" && shape.rect) {
    return { x: shape.rect.x + shape.rect.width / 2, y: shape.rect.y + shape.rect.height / 2 };
  }
  if (shape.points?.length) return centroid(shape.points);
  return { x: (shape.bounds.minX + shape.bounds.maxX) / 2, y: (shape.bounds.minY + shape.bounds.maxY) / 2 };
}

function translateShape(shape: ShapeItem, dx: number, dy: number): ShapeItem {
  if (shape.shapeType === "circle" && shape.center) {
    const next = { ...shape, center: { x: shape.center.x + dx, y: shape.center.y + dy } };
    return { ...next, bounds: shapeBoundsFromItem(next) };
  }
  if (shape.shapeType === "rect" && shape.rect) {
    const next = { ...shape, rect: { ...shape.rect, x: shape.rect.x + dx, y: shape.rect.y + dy } };
    return { ...next, bounds: shapeBoundsFromItem(next) };
  }
  if (shape.points?.length) {
    const points = shape.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy }));
    const center = shape.center ? { x: shape.center.x + dx, y: shape.center.y + dy } : centroid(points);
    const seed = shape.seed ? { x: shape.seed.x + dx, y: shape.seed.y + dy } : undefined;
    return { ...shape, points, center, seed, bounds: calcBounds(points) };
  }
  return shape;
}

function rotateShape(shape: ShapeItem, angleRad: number): ShapeItem {
  const center = shapeCenter(shape);
  const nextRotation = (shape.rotation ?? shapeOrientationRad(shape)) + angleRad;
  if (shape.shapeType === "circle" && shape.center) return { ...shape, rotation: nextRotation };
  if (shape.shapeType === "rect" && shape.rect) {
    const pts = [
      { x: shape.rect.x, y: shape.rect.y },
      { x: shape.rect.x + shape.rect.width, y: shape.rect.y },
      { x: shape.rect.x + shape.rect.width, y: shape.rect.y + shape.rect.height },
      { x: shape.rect.x, y: shape.rect.y + shape.rect.height },
    ].map((pt) => rotatePoint(pt, center, angleRad));
    return { ...shape, shapeType: "polygon", points: pts, rect: undefined, center, bounds: calcBounds(pts), rotation: nextRotation };
  }
  if (shape.points?.length) {
    const points = shape.points.map((pt) => rotatePoint(pt, center, angleRad));
    return { ...shape, points, center, bounds: calcBounds(points), rotation: nextRotation };
  }
  return { ...shape, rotation: nextRotation };
}

function scaleShape(shape: ShapeItem, scale: number): ShapeItem {
  const safeScale = Math.max(0.1, scale);
  const center = shapeCenter(shape);
  if (shape.shapeType === "circle" && shape.center && typeof shape.radius === "number") {
    const next = { ...shape, radius: Math.max(3, shape.radius * safeScale) };
    return { ...next, bounds: shapeBoundsFromItem(next) };
  }
  if (shape.shapeType === "rect" && shape.rect) {
    const next = {
      ...shape,
      rect: {
        x: center.x - (shape.rect.width * safeScale) / 2,
        y: center.y - (shape.rect.height * safeScale) / 2,
        width: Math.max(4, shape.rect.width * safeScale),
        height: Math.max(4, shape.rect.height * safeScale),
      },
    };
    return { ...next, bounds: shapeBoundsFromItem(next) };
  }
  if (shape.points?.length) {
    const points = shape.points.map((pt) => scalePoint(pt, center, safeScale));
    return { ...shape, points, center, bounds: calcBounds(points) };
  }
  return shape;
}
function effectiveOffset(shape: ShapeItem): number {
  return shape.lineOffset ?? 0;
}

function offsetRect(rect: { x: number; y: number; width: number; height: number }, offset: number) {
  return {
    x: rect.x - offset,
    y: rect.y - offset,
    width: Math.max(4, rect.width + offset * 2),
    height: Math.max(4, rect.height + offset * 2),
  };
}

function offsetPolygonPoints(points: Point[], center: Point, offset: number): Point[] {
  if (!points.length || Math.abs(offset) < 0.001) return points;
  return points.map((pt) => {
    const dir = normalizedDirection(center, pt);
    return { x: pt.x + dir.x * offset, y: pt.y + dir.y * offset };
  });
}

function renderShapeGeometry(shape: ShapeItem) {
  const offset = effectiveOffset(shape);
  if (shape.shapeType === "circle" && shape.center && typeof shape.radius === "number") {
    return {
      type: "circle" as const,
      center: shape.center,
      radius: Math.max(2, shape.radius + offset),
      bounds: {
        minX: shape.center.x - Math.max(2, shape.radius + offset),
        minY: shape.center.y - Math.max(2, shape.radius + offset),
        maxX: shape.center.x + Math.max(2, shape.radius + offset),
        maxY: shape.center.y + Math.max(2, shape.radius + offset),
        width: Math.max(2, shape.radius + offset) * 2,
        height: Math.max(2, shape.radius + offset) * 2,
      },
    };
  }
  if (shape.shapeType === "rect" && shape.rect) {
    const rect = offsetRect(shape.rect, offset);
    return {
      type: "rect" as const,
      rect,
      bounds: { minX: rect.x, minY: rect.y, maxX: rect.x + rect.width, maxY: rect.y + rect.height, width: rect.width, height: rect.height },
    };
  }
  const points = offsetPolygonPoints(shape.points ?? [], shapeCenter(shape), offset);
  return {
    type: "polygon" as const,
    points,
    bounds: calcBounds(points),
  };
}

function setShapeLineOffset(shape: ShapeItem, nextOffset: number): ShapeItem {
  return { ...shape, lineOffset: nextOffset };
}
function expandedMaskGeometry(shape: ShapeItem, padding: number) {
  const base = renderShapeGeometry(shape);
  if (base.type === "circle") {
    return {
      type: "circle" as const,
      center: base.center,
      radius: Math.max(2, base.radius + padding),
    };
  }
  if (base.type === "rect") {
    return {
      type: "rect" as const,
      rect: {
        x: base.rect.x - padding,
        y: base.rect.y - padding,
        width: Math.max(4, base.rect.width + padding * 2),
        height: Math.max(4, base.rect.height + padding * 2),
      },
    };
  }
  const center = centroid(base.points);
  return {
    type: "polygon" as const,
    points: base.points.map((pt) => {
      const dir = normalizedDirection(center, pt);
      return { x: pt.x + dir.x * padding, y: pt.y + dir.y * padding };
    }),
  };
}

function normalizedDirection(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: dx / len, y: dy / len };
}

function shapeOutlinePoints(shape: ShapeItem): Point[] {
  if (shape.shapeType === "rect" && shape.rect) {
    return [
      { x: shape.rect.x, y: shape.rect.y },
      { x: shape.rect.x + shape.rect.width, y: shape.rect.y },
      { x: shape.rect.x + shape.rect.width, y: shape.rect.y + shape.rect.height },
      { x: shape.rect.x, y: shape.rect.y + shape.rect.height },
    ];
  }
  if (shape.points?.length) return shape.points;
  return [];
}

function shapeOrientationRad(shape: ShapeItem): number {
  if (typeof shape.rotation === "number") return shape.rotation;
  if (shape.shapeType === "rect" && shape.rect) return 0;
  const outline = shapeOutlinePoints(shape);
  if (outline.length < 2) return 0;

  let bestAngle = 0;
  let bestLen = -1;
  for (let i = 0; i < outline.length; i += 1) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > bestLen) {
      bestLen = len;
      bestAngle = Math.atan2(dy, dx);
    }
  }
  return bestAngle;
}

function orientedBoundaryPoints(shape: ShapeItem, viewZoom: number): Point[] | null {
  const outline = shapeOutlinePoints(shape);
  if (!outline.length) return null;

  const center = shapeCenter(shape);
  const angle = shapeOrientationRad(shape);
  const xAxis = { x: Math.cos(angle), y: Math.sin(angle) };
  const yAxis = { x: -Math.sin(angle), y: Math.cos(angle) };
  const pad = 8 / Math.max(viewZoom, 0.001);

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of outline) {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    const px = dx * xAxis.x + dy * xAxis.y;
    const py = dx * yAxis.x + dy * yAxis.y;
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py);
  }

  minX -= pad;
  maxX += pad;
  minY -= pad;
  maxY += pad;

  const corners = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ].map((p) => ({
    x: center.x + p.x * xAxis.x + p.y * yAxis.x,
    y: center.y + p.x * xAxis.y + p.y * yAxis.y,
  }));

  return corners;
}

function roundedClosedPath(points: Point[], radius: number): string {
  if (points.length < 2) return "";
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  const n = points.length;
  const r = Math.max(0, radius);
  const out: string[] = [];

  for (let i = 0; i < n; i += 1) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const inDx = curr.x - prev.x;
    const inDy = curr.y - prev.y;
    const inLen = Math.hypot(inDx, inDy) || 1;
    const outDx = next.x - curr.x;
    const outDy = next.y - curr.y;
    const outLen = Math.hypot(outDx, outDy) || 1;

    const rr = Math.min(r, inLen * 0.45, outLen * 0.45);
    const p1 = { x: curr.x - (inDx / inLen) * rr, y: curr.y - (inDy / inLen) * rr };
    const p2 = { x: curr.x + (outDx / outLen) * rr, y: curr.y + (outDy / outLen) * rr };

    if (i === 0) out.push(`M ${p1.x} ${p1.y}`);
    else out.push(`L ${p1.x} ${p1.y}`);
    out.push(`Q ${curr.x} ${curr.y} ${p2.x} ${p2.y}`);
  }

  out.push("Z");
  return out.join(" ");
}

function selectedBoundaryElement(shape: ShapeItem, viewZoom: number) {
  const pts = shapeBoundaryPoints(shape, viewZoom);
  if (!pts || pts.length < 2) return null;

  return (
    <path
      d={roundedClosedPath(pts, 28 / Math.max(viewZoom, 0.001))}
      fill="none"
      stroke="rgba(65,180,187,0.95)"
      strokeWidth={8}
      strokeLinejoin="round"
    />
  );
}

function editHandlesForShape(shape: ShapeItem, zoom: number) {
  const center = shapeCenter(shape);
  const offset = 26 / Math.max(zoom, 0.001);

  if (shape.shapeType === "circle" && shape.center && typeof shape.radius === "number") {
    const rotate = { x: center.x, y: center.y - shape.radius - offset };
    return {
      move: center,
      rotate,
      scale: { x: center.x + shape.radius + offset * 0.35, y: center.y + shape.radius + offset * 0.35 },
      offset: { x: rotate.x - offset * 1.15, y: rotate.y },
    };
  }

  const outline = shapeOutlinePoints(shape);
  if (outline.length > 0) {
    const angle = shapeOrientationRad(shape);
    const upDir = { x: Math.sin(angle), y: -Math.cos(angle) };

    let rotateExtent = 0;
    let scalePoint = outline[0];
    let scaleExtent = -Infinity;

    for (const p of outline) {
      const dx = p.x - center.x;
      const dy = p.y - center.y;
      const upProj = dx * upDir.x + dy * upDir.y;
      rotateExtent = Math.max(rotateExtent, upProj);

      const dist = pointDistance(center, p);
      if (dist > scaleExtent) {
        scaleExtent = dist;
        scalePoint = p;
      }
    }

    const scaleDir = normalizedDirection(center, scalePoint);

    const rotate = {
      x: center.x + upDir.x * (rotateExtent + offset),
      y: center.y + upDir.y * (rotateExtent + offset),
    };
    const leftDir = { x: -upDir.y, y: upDir.x };

    return {
      move: center,
      rotate,
      scale: {
        x: center.x + scaleDir.x * (scaleExtent + offset * 0.45),
        y: center.y + scaleDir.y * (scaleExtent + offset * 0.45),
      },
      offset: {
        x: rotate.x + leftDir.x * (offset * 1.15),
        y: rotate.y + leftDir.y * (offset * 1.15),
      },
    };
  }

  const rotate = { x: center.x, y: shape.bounds.minY - offset };
  return {
    move: center,
    rotate,
    scale: { x: shape.bounds.maxX + offset * 0.2, y: shape.bounds.maxY + offset * 0.2 },
    offset: { x: rotate.x - offset * 1.15, y: rotate.y },
  };
}
function createDefaultTags(): ShapeTags {
  return { start: false, goal: false, foot: false, memo: "" };
}
function shapeLabel(shape: ShapeItem) {
  const tags = [];
  if (shape.tags.start) tags.push("S");
  if (shape.tags.goal) tags.push("G");
  if (shape.tags.foot) tags.push("FOOT");
  return tags.join(" / ");
}
function hitShape(shape: ShapeItem, p: Point, zoom: number) {
  if (shape.shapeType === "circle" && shape.center && typeof shape.radius === "number") {
    return pointDistance(shape.center, p) <= shape.radius;
  }
  if (shape.shapeType === "rect" && shape.rect) {
    return p.x >= shape.rect.x && p.x <= shape.rect.x + shape.rect.width && p.y >= shape.rect.y && p.y <= shape.rect.y + shape.rect.height;
  }
  if (shape.points && shape.points.length >= 3 && pointInPolygon(p, shape.points)) return true;
  const b = shape.bounds;
  const pad = 8 / zoom;
  return p.x >= b.minX - pad && p.x <= b.maxX + pad && p.y >= b.minY - pad && p.y <= b.maxY + pad;
}

function pointNearBounds(p: Point, bounds: Bounds, pad = 24): boolean {
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const radialPad = Math.max(bounds.width, bounds.height) * 0.35;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const nearBox =
    p.x >= bounds.minX - pad &&
    p.x <= bounds.maxX + pad &&
    p.y >= bounds.minY - pad &&
    p.y <= bounds.maxY + pad;
  const nearCenter = Math.sqrt(dx * dx + dy * dy) <= Math.max(bounds.width, bounds.height) / 2 + radialPad + pad;
  return nearBox || nearCenter;
}


function removeNearbySamplePoints(points: Point[], center: Point, radius: number): Point[] {
  return points.filter((pt) => pointDistance(pt, center) > radius);
}

function stagePointFromClient(
  clientX: number,
  clientY: number,
  stageEl: HTMLDivElement,
  view: ViewState,
  image: ImageState,
  stageRect?: Pick<DOMRect, "left" | "top">
): Point | null {
  const rect = stageRect ?? stageEl.getBoundingClientRect();
  const px = clientX - rect.left;
  const py = clientY - rect.top;
  return {
    x: (px - view.offsetX) / view.zoom,
    y: (py - view.offsetY) / view.zoom,
  };
}

function zoomAroundScreenPoint(
  prev: ViewState,
  nextZoom: number,
  screenX: number,
  screenY: number
): ViewState {
  const worldX = (screenX - prev.offsetX) / prev.zoom;
  const worldY = (screenY - prev.offsetY) / prev.zoom;
  return {
    zoom: nextZoom,
    offsetX: screenX - worldX * nextZoom,
    offsetY: screenY - worldY * nextZoom,
  };
}
function updateShapeTag(
  setShapes: React.Dispatch<React.SetStateAction<ShapeItem[]>>,
  id: string,
  key: "start" | "goal" | "foot",
  value: boolean
) {
  setShapes((prev) => prev.map((s) => (s.id === id ? { ...s, tags: { ...s.tags, [key]: value } } : s)));
}
function openExternalLink(url: string) {
  if (!url) return;
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function loadFontLink(href: string, id: string) {
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const chars = text.split("");
  let line = "";
  let yy = y;
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}
function renderSheetCanvas(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  imageState: ImageState,
  routeMeta: RouteMeta,
  shapes: ShapeItem[],
  baseStrokeWidth = 2.75
) {
  const w = DEFAULT_STAGE_W;
  const h = DEFAULT_STAGE_H;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fffdfa";
  ctx.fillRect(0, 0, w, h);

  const pad = 48;
  const sideW = 300;
  const imageX = pad + sideW + 24;
  const imageY = pad + 24;
  const imageW = w - imageX - pad;
  const imageH = h - imageY - pad - 180;

  ctx.fillStyle = INK_HEAD;
  ctx.font = `700 18px ${FONT_HEAD}`;
  ctx.fillText("UN ROCHER", pad, pad + 10);
  ctx.font = `900 42px ${FONT_HEAD}`;
  ctx.fillText("PROBLEM SHEET", pad, pad + 58);

  ctx.fillStyle = INK_SUB;
  ctx.font = `500 15px ${FONT_BODY}`;
  ctx.fillText(`DATE`, pad, pad + 102);
  ctx.fillText(`AREA`, pad, pad + 152);
  ctx.fillText(`SETTER`, pad, pad + 202);
  ctx.fillText(`GRADE`, pad, pad + 252);
  ctx.fillText(`FOOT`, pad, pad + 302);

  ctx.font = `700 24px ${FONT_HEAD}`;
  ctx.fillText(routeMeta.createdAt || "-", pad + 92, pad + 103);
  ctx.fillText(routeMeta.grade || "-", pad + 92, pad + 253);

  ctx.font = `700 19px ${FONT_BODY}`;
  ctx.fillText(routeMeta.area || "-", pad + 92, pad + 153);
  ctx.fillText(routeMeta.setter || "-", pad + 92, pad + 203);
  ctx.fillText(routeMeta.footRule || "-", pad + 92, pad + 303);

  ctx.strokeStyle = "rgba(65,180,187,0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(imageX, imageY, imageW, imageH);

  if (image && imageState.width && imageState.height) {
    const scale = Math.min(imageW / imageState.width, imageH / imageState.height);
    const drawW = imageState.width * scale;
    const drawH = imageState.height * scale;
    const dx = imageX + (imageW - drawW) / 2;
    const dy = imageY + (imageH - drawH) / 2;
    ctx.drawImage(image, dx, dy, drawW, drawH);

    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(scale, scale);
    for (const shape of shapes) {
      drawShapeOnCtx(ctx, shape, false, true, baseStrokeWidth);
    }
    ctx.restore();
  }

  const noteY = h - 136;
  ctx.font = `800 16px ${FONT_HEAD}`;
  ctx.fillStyle = INK_HEAD;
  ctx.fillText("COMMENT", pad, noteY);
  ctx.strokeStyle = "rgba(65,180,187,0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, noteY + 14, w - pad * 2, 74);
  ctx.font = `500 16px ${FONT_BODY}`;
  ctx.fillStyle = INK_MAIN;
  wrapText(ctx, routeMeta.comment || "-", pad + 14, noteY + 40, w - pad * 2 - 28, 24);
  ctx.font = `700 16px ${FONT_HEAD}`;
  ctx.fillStyle = INK_HEAD;
  ctx.fillText(routeMeta.title || "LD 1", imageX, pad - 6);
}
function drawShapeOnCtx(ctx: CanvasRenderingContext2D, shape: ShapeItem, selected: boolean, showLabels: boolean, baseStrokeWidth: number = 2.75) {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.lineWidth = selected ? baseStrokeWidth + 1.75 : baseStrokeWidth;

  if (shape.shapeType === "circle" && shape.center && typeof shape.radius === "number") {
    ctx.beginPath();
    ctx.arc(shape.center.x, shape.center.y, shape.radius, 0, Math.PI * 2);
    ctx.stroke();
  } else if (shape.shapeType === "rect" && shape.rect) {
    ctx.beginPath();
    ctx.rect(shape.rect.x, shape.rect.y, shape.rect.width, shape.rect.height);
    ctx.stroke();
  } else if (shape.points && shape.points.length >= 3) {
    ctx.beginPath();
    shape.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  if (showLabels) {
    const text = shapeLabel(shape);
    if (text) {
      ctx.font = `13px ${FONT_HEAD}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.fillStyle = INK_HEAD;
      ctx.strokeText(text, shape.bounds.minX, shape.bounds.minY - 8);
      ctx.fillText(text, shape.bounds.minX, shape.bounds.minY - 8);
    }
  }
  ctx.restore();
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: 14, minWidth: 0 }}>
      <div style={styles.sectionTitle}>{title}</div>
      {children}
    </section>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "block", marginBottom: 8 }}>
      <div style={styles.fieldLabel}>{label}</div>
      {children}
    </label>
  );
}
const MarkerSvg = memo(function MarkerSvg({
  marker,
  color,
  selected,
  viewZoom,
  selectionUiVisible,
}: {
  marker: MarkerItem;
  color: string;
  selected: boolean;
  viewZoom: number;
  selectionUiVisible: boolean;
}) {
  const size = markerIconSize(marker.kind);
  const haloStrokeWidth = 4.8;

  return (
    <>
      {selected && selectionUiVisible ? targetBoundaryElement(markerToTransformTarget(marker, viewZoom), viewZoom) : null}
      <g transform={`translate(${marker.x} ${marker.y}) rotate(${marker.rotation}) scale(${marker.scale})`}>
        {marker.kind === "start" ? (
          <>
            <Play x={-size / 2} y={-size / 2} width={size} height={size} color="#ffffff" strokeWidth={haloStrokeWidth} style={{ overflow: "visible" }} />
            <Play x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.6} style={{ overflow: "visible" }} />
            <text
              x="2.5"
              y="4.5"
              textAnchor="middle"
              fontFamily={FONT_HEAD}
              fontWeight="900"
              fontSize={size * 0.34}
              fill={color}
              stroke="#ffffff"
              strokeWidth="3.2"
              paintOrder="stroke"
              strokeLinejoin="round"
            >
              S
            </text>
          </>
        ) : null}
        {marker.kind === "goal" ? (
          <>
            <Flag x={-size / 2} y={-size / 2} width={size} height={size} color="#ffffff" strokeWidth={haloStrokeWidth} style={{ overflow: "visible" }} />
            <Flag x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.4} style={{ overflow: "visible" }} />
            <text
              x="1.5"
              y="-0.5"
              textAnchor="middle"
              fontFamily={FONT_HEAD}
              fontWeight="900"
              fontSize={size * 0.3}
              fill={color}
              stroke="#ffffff"
              strokeWidth="3.2"
              paintOrder="stroke"
              strokeLinejoin="round"
            >
              G
            </text>
          </>
        ) : null}
        {marker.kind === "foot" ? (
          <>
            <Footprints x={-size / 2} y={-size / 2} width={size} height={size} color="#ffffff" strokeWidth={haloStrokeWidth} style={{ overflow: "visible" }} />
            <Footprints x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.2} style={{ overflow: "visible" }} />
          </>
        ) : null}
        {marker.kind === "hand" ? (
          <>
            <Hand x={-size / 2} y={-size / 2} width={size} height={size} color="#ffffff" strokeWidth={haloStrokeWidth} style={{ overflow: "visible" }} />
            <Hand x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.2} style={{ overflow: "visible" }} />
          </>
        ) : null}
        {marker.kind === "text" ? (() => {
          const fontSize = markerTextSize(marker.kind);
          const lines = markerTextLines(marker);
          const lineHeight = fontSize * 1.12;
          const startY = -((lines.length - 1) * lineHeight) / 2 + fontSize * 0.34;
          return (
            <text
              x="0"
              y={startY}
              textAnchor="middle"
              fontFamily={FONT_HEAD}
              fontWeight="900"
              fontSize={fontSize}
              fill={color}
              stroke="#ffffff"
              strokeWidth="3.6"
              paintOrder="stroke"
              strokeLinejoin="round"
            >
              {lines.map((line, idx) => (
                <tspan key={`${marker.id}_text_${idx}`} x="0" dy={idx === 0 ? 0 : lineHeight}>
                  {line || " "}
                </tspan>
              ))}
            </text>
          );
        })() : null}
        {marker.kind === "left" || marker.kind === "right" ? (
          <text
            x="0"
            y="5"
            textAnchor="middle"
            fontFamily={FONT_HEAD}
            fontWeight="900"
            fontSize={13.2}
            fill={color}
            stroke="#ffffff"
            strokeWidth="1.95"
            paintOrder="stroke"
            strokeLinejoin="round"
          >
            {markerLabel(marker.kind)}
          </text>
        ) : null}
      </g>
      {selected && selectionUiVisible ? renderSharedHandles(targetHandles(markerToTransformTarget(marker, viewZoom), viewZoom), viewZoom) : null}
    </>
  );
}, (prev, next) => {
  if (prev.marker !== next.marker) return false;
  if (prev.color !== next.color) return false;
  if (prev.selected !== next.selected) return false;
  if (prev.selected && prev.viewZoom !== next.viewZoom) return false;
  if (prev.selectionUiVisible !== next.selectionUiVisible) return false;
  return true;
});


function MarkerToolGlyph({ kind, active }: { kind: MarkerKind; active: boolean }) {
  const color = active ? "#ffffff" : INK_HEAD;
  const halo = active ? "rgba(255,255,255,0.92)" : "#ffffff";
  const size = 18;

  if (kind === "start") {
    return (
      <svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
        <Play x={-size / 2} y={-size / 2} width={size} height={size} color={halo} strokeWidth={4.2} style={{ overflow: "visible" }} />
        <Play x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.4} style={{ overflow: "visible" }} />
        <text x="1.6" y="3.4" textAnchor="middle" fontFamily={FONT_HEAD} fontWeight="900" fontSize="6.8" fill={color} stroke={halo} strokeWidth="2" paintOrder="stroke" strokeLinejoin="round">S</text>
      </svg>
    );
  }
  if (kind === "goal") {
    return (
      <svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
        <Flag x={-size / 2} y={-size / 2} width={size} height={size} color={halo} strokeWidth={4.2} style={{ overflow: "visible" }} />
        <Flag x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.2} style={{ overflow: "visible" }} />
        <text x="1.2" y="0.6" textAnchor="middle" fontFamily={FONT_HEAD} fontWeight="900" fontSize="6.4" fill={color} stroke={halo} strokeWidth="2" paintOrder="stroke" strokeLinejoin="round">G</text>
      </svg>
    );
  }
  if (kind === "foot") {
    return (
      <svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
        <Footprints x={-size / 2} y={-size / 2} width={size} height={size} color={halo} strokeWidth={4.2} style={{ overflow: "visible" }} />
        <Footprints x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.1} style={{ overflow: "visible" }} />
      </svg>
    );
  }
  if (kind === "hand") {
    return (
      <svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
        <Hand x={-size / 2} y={-size / 2} width={size} height={size} color={halo} strokeWidth={4.2} style={{ overflow: "visible" }} />
        <Hand x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.1} style={{ overflow: "visible" }} />
      </svg>
    );
  }
  if (kind === "text") {
    return (
      <svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
        <MessageSquareText x={-size / 2} y={-size / 2} width={size} height={size} color={halo} strokeWidth={4.2} style={{ overflow: "visible" }} />
        <MessageSquareText x={-size / 2} y={-size / 2} width={size} height={size} color={color} strokeWidth={2.1} style={{ overflow: "visible" }} />
      </svg>
    );
  }
  return (
    <span style={{
      fontFamily: FONT_HEAD,
      fontWeight: 900,
      fontSize: 14,
      lineHeight: 1,
      color,
      WebkitTextStroke: `1.6px ${halo}`,
      paintOrder: "stroke",
    }}>{kind === "left" ? "L" : "R"}</span>
  );
}

const SvgShape = memo(function SvgShape({
  shape,
  selected,
  showLabels,
  shapeStrokeWidth,
  viewZoom,
  selectionUiVisible,
}: {
  shape: ShapeItem;
  selected: boolean;
  showLabels: boolean;
  shapeStrokeWidth: number;
  viewZoom: number;
  selectionUiVisible: boolean;
}) {
  const label = shapeLabel(shape);
  const target = useMemo(() => shapeToTransformTarget(shape, viewZoom), [shape, viewZoom]);
  const sharedHandles = useMemo(() => targetHandles(target, viewZoom), [target, viewZoom]);
  const geom = useMemo(() => renderShapeGeometry(shape), [shape]);

  return (
    <g>
      {geom.type === "circle" ? (
        <>
          <circle
            cx={geom.center.x}
            cy={geom.center.y}
            r={geom.radius}
            fill="none"
            stroke="rgba(255,255,255,0.98)"
            strokeWidth={(selected ? shapeStrokeWidth + 1.75 : shapeStrokeWidth) + Math.max(4, shapeStrokeWidth * 0.75)}
          />
          <circle
            cx={geom.center.x}
            cy={geom.center.y}
            r={geom.radius}
            fill="none"
            stroke={shape.color}
            strokeWidth={selected ? shapeStrokeWidth + 1.75 : shapeStrokeWidth}
          />
        </>
      ) : null}

      {geom.type === "rect" ? (
        <>
          <rect
            x={geom.rect.x}
            y={geom.rect.y}
            width={geom.rect.width}
            height={geom.rect.height}
            fill="none"
            stroke="rgba(255,255,255,0.98)"
            strokeWidth={(selected ? shapeStrokeWidth + 1.75 : shapeStrokeWidth) + Math.max(4, shapeStrokeWidth * 0.75)}
          />
          <rect
            x={geom.rect.x}
            y={geom.rect.y}
            width={geom.rect.width}
            height={geom.rect.height}
            fill="none"
            stroke={shape.color}
            strokeWidth={selected ? shapeStrokeWidth + 1.75 : shapeStrokeWidth}
          />
        </>
      ) : null}

      {geom.type === "polygon" && geom.points.length >= 3 ? (
        <>
          <polygon
            points={geom.points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="rgba(255,255,255,0.98)"
            strokeWidth={(selected ? shapeStrokeWidth + 1.75 : shapeStrokeWidth) + Math.max(4, shapeStrokeWidth * 0.75)}
            strokeLinejoin="round"
          />
          <polygon
            points={geom.points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={shape.color}
            strokeWidth={selected ? shapeStrokeWidth + 1.75 : shapeStrokeWidth}
            strokeLinejoin="round"
          />
        </>
      ) : null}

      {showLabels && label ? (
        <text
          x={shape.bounds.minX}
          y={shape.bounds.minY - 8}
          fontSize={13}
          fontFamily={FONT_HEAD}
          fill={INK_HEAD}
          stroke="rgba(255,255,255,0.9)"
          strokeWidth={3}
          paintOrder="stroke"
        >
          {label}
        </text>
      ) : null}

      {selected && selectionUiVisible ? targetBoundaryElement(target, viewZoom) : null}

      {selected && selectionUiVisible ? (
        <>
          {renderSharedHandles(sharedHandles, viewZoom)}
          {sharedHandles.offset ? (
            <circle
              cx={sharedHandles.offset.x}
              cy={sharedHandles.offset.y}
              r={9 / Math.max(viewZoom, 0.001)}
              fill="#ffffff"
              stroke="#41b4bb"
              strokeWidth={3 / Math.max(viewZoom, 0.001)}
            />
          ) : null}
        </>
      ) : null}
    </g>
  );
}, (prev, next) => {
  if (prev.shape !== next.shape) return false;
  if (prev.selected !== next.selected) return false;
  if (prev.showLabels !== next.showLabels) return false;
  if (prev.shapeStrokeWidth !== next.shapeStrokeWidth) return false;
  if (prev.selected && prev.viewZoom !== next.viewZoom) return false;
  if (prev.selectionUiVisible !== next.selectionUiVisible) return false;
  return true;
});

const RouteMaskOverlay = memo(function RouteMaskOverlay({
  visibleShapes,
  imageWidth,
  imageHeight,
  routeMaskPadding,
  routeMaskStrength,
}: {
  visibleShapes: ShapeItem[];
  imageWidth: number;
  imageHeight: number;
  routeMaskPadding: number;
  routeMaskStrength: number;
}) {
  return (
    <svg
      style={{ position: "absolute", inset: 0, width: imageWidth, height: imageHeight, pointerEvents: "none" }}
      viewBox={`0 0 ${imageWidth} ${imageHeight}`}
    >
      <defs>
        <mask id="active-route-mask-hole">
          <rect x="0" y="0" width={imageWidth} height={imageHeight} fill="white" />
          {visibleShapes.map((shape) => {
            const geom = expandedMaskGeometry(shape, routeMaskPadding);
            if (geom.type === "circle") {
              return <circle key={`mask-${shape.id}`} cx={geom.center.x} cy={geom.center.y} r={geom.radius} fill="black" />;
            }
            if (geom.type === "rect") {
              return <rect key={`mask-${shape.id}`} x={geom.rect.x} y={geom.rect.y} width={geom.rect.width} height={geom.rect.height} fill="black" rx={24} ry={24} />;
            }
            return <polygon key={`mask-${shape.id}`} points={geom.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="black" />;
          })}
        </mask>
      </defs>
      <rect
        x="0"
        y="0"
        width={imageWidth}
        height={imageHeight}
        fill={`rgba(22,28,34,${routeMaskStrength})`}
        mask="url(#active-route-mask-hole)"
      />
      <rect
        x="0"
        y="0"
        width={imageWidth}
        height={imageHeight}
        fill={`rgba(255,255,255,${routeMaskStrength * 0.22})`}
        mask="url(#active-route-mask-hole)"
      />
    </svg>
  );
}, (prev, next) => {
  return prev.visibleShapes === next.visibleShapes
    && prev.imageWidth === next.imageWidth
    && prev.imageHeight === next.imageHeight
    && prev.routeMaskPadding === next.routeMaskPadding
    && prev.routeMaskStrength === next.routeMaskStrength;
});

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const stagePreviewUrlRef = useRef<string | null>(null);
  const interactionPreviewUrlRef = useRef<string | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const detectHudRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(typeof window !== "undefined" ? window.innerWidth : 1440);
  const [compactLeftOpen, setCompactLeftOpen] = useState(false);
  const [compactRightOpen, setCompactRightOpen] = useState(false);
  const [stageSize, setStageSize] = useState({ width: DEFAULT_STAGE_W, height: DEFAULT_STAGE_H });
  const pendingImageFitRef = useRef<{ width: number; height: number } | null>(null);
  const dragModeRef = useRef<"view" | "zoom" | "touch-gesture" | "detect-drag" | "transform-move" | "transform-rotate" | "transform-scale" | "shape-offset" | "new-circle" | "new-rect" | "marquee-select" | null>(null);
  const dragStartRef = useRef<any>(null);
  const touchPointersRef = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());
  const touchGestureRef = useRef<{ anchorWorldX: number; anchorWorldY: number; startDistance: number; startZoom: number } | null>(null);
  const pendingMarkerRef = useRef<MarkerItem | null>(null);
  const detectSeedRef = useRef<Point | null>(null);
  const detectStampLastRef = useRef<Point | null>(null);
  const detectDraftRef = useRef<DetectDraft | null>(null);
  const detectSamplePointsRef = useRef<Point[]>([]);

  const [tool, setTool] = useState<Tool>("select");
  const prevToolRef = useRef<Tool>("select");
  const [viewMode, setViewMode] = useState<ViewMode>("editor");
  const [threshold, setThreshold] = useState(40);
  const [shapeStrokeWidth, setShapeStrokeWidth] = useState(7.5);
  const [wallFade, setWallFade] = useState(0);
  const [wallGray, setWallGray] = useState(0);
  const [routeMaskEnabled, setRouteMaskEnabled] = useState(false);
  const [routeMaskPadding, setRouteMaskPadding] = useState(0);
  const [routeMaskStrength, setRouteMaskStrength] = useState(0.5);
  const [routeInfoConfig, setRouteInfoConfig] = useState<RouteInfoConfig>(() => defaultRouteInfoConfig());
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>("edit");
  const [view, setView] = useState<ViewState>({ zoom: 1, offsetX: 0, offsetY: 0 });
  const viewRef = useRef<ViewState>({ zoom: 1, offsetX: 0, offsetY: 0 });
  const viewRafRef = useRef<number | null>(null);
  const queuedViewRef = useRef<ViewState | null>(null);
  const stageClientRectRef = useRef<Pick<DOMRect, "left" | "top"> | null>(null);
  const [imageState, setImageState] = useState<ImageState>({ src: "", displaySrc: "", interactionDisplaySrc: "", lowResDisplaySrc: "", width: 0, height: 0, name: "", originalWidth: 0, originalHeight: 0 });
  const stageCanvasSize = useMemo(() => ({ width: imageState.width || PRACTICE_STAGE_W, height: imageState.height || PRACTICE_STAGE_H }), [imageState.height, imageState.width]);
  const [routes, setRoutes] = useState<RouteItem[]>(() => {
    const initial = defaultRouteItem(1);
    return [initial];
  });
  const [activeRouteId, setActiveRouteId] = useState<string>(() => {
    const initial = defaultRouteItem(1);
    return initial.id;
  });
  const [shapes, setShapes] = useState<ShapeItem[]>([]);
  const [markers, setMarkers] = useState<MarkerItem[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [multiSelection, setMultiSelection] = useState<MultiSelection>({ shapeIds: [], markerIds: [] });
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingTextValue, setEditingTextValue] = useState("");
  const textEditRef = useRef<HTMLTextAreaElement | null>(null);
  const [selectedColor, setSelectedColor] = useState("#ec4899");
  const [routeInfoCardOpen, setRouteInfoCardOpen] = useState(true);
  const [openRouteCardId, setOpenRouteCardId] = useState<string | null>(null);
  const routeCardTapRef = useRef<{ id: string; time: number } | null>(null);
  const [mobileProblemEditorSectionOpen, setMobileProblemEditorSectionOpen] = useState(false);
  const [isPreviewUnlockAuthed, setIsPreviewUnlockAuthed] = useState<boolean>(() => loadPreviewUnlockAuth());
  const [helpOpen, setHelpOpen] = useState(false);
  const [bootSplashVisible, setBootSplashVisible] = useState(true);
  const [helpTab, setHelpTab] = useState<"basic" | "tools" | "route" | "actions" | "qa">("basic");
  const [activeMarkerKind, setActiveMarkerKind] = useState<MarkerKind>("start");
  const [draftShape, setDraftShape] = useState<DraftShape>(null);
  const [detectDraft, setDetectDraft] = useState<DetectDraft | null>(null);
  const [detectSamplePoints, setDetectSamplePoints] = useState<Point[]>([]);
  const [polygonDraftPoints, setPolygonDraftPoints] = useState<Point[]>([]);
  const [showLabels, setShowLabels] = useState(true);
  const [detectDragMode, setDetectDragMode] = useState(true);
  const [detectPointEditMode, setDetectPointEditMode] = useState<"add" | "remove">("add");
  const [detectAltRemoveOverride, setDetectAltRemoveOverride] = useState(false);
  const [isSpacePanning, setIsSpacePanning] = useState(false);
  const [hoverImagePoint, setHoverImagePoint] = useState<Point | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const [detectHudAnchor, setDetectHudAnchor] = useState<Point | null>(null);
  const detectKnobWrapRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState("div + SVG ステージ方式。Shiftドラッグで移動、Shift+Altドラッグでアンカー付きズーム。自動検出は1ホールドをドラッグで安定取得。");
  const isMobileLayout = viewportWidth < 768;
  const isTabletLayout = viewportWidth >= 768 && viewportWidth < 1200;
  const isCompactLayout = isMobileLayout || isTabletLayout;
  const isPhoneLayout = isMobileLayout;
  const previewRouteLimitReached = !isPreviewUnlockAuthed && routes.length >= PREVIEW_ROUTE_LIMIT;
  const [isViewInteracting, setIsViewInteracting] = useState(false);
  const viewInteractTimeoutRef = useRef<number | null>(null);
  const minZoom = useMemo(() => {
    if (!stageCanvasSize.width || !stageCanvasSize.height || !stageSize.width || !stageSize.height) return 0.25;
    const fitZoom = fitView(stageCanvasSize.width, stageCanvasSize.height, stageSize.width, stageSize.height).zoom;
    return fitZoom * 0.5;
  }, [stageCanvasSize.height, stageCanvasSize.width, stageSize.height, stageSize.width]);
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);
  const historyRestoreRef = useRef(false);
  const historyReadyRef = useRef(false);
  const historyTimeoutRef = useRef<number | null>(null);

  const makeHistorySnapshot = useCallback((): HistorySnapshot => ({
    routes: JSON.parse(JSON.stringify(routes)),
    activeRouteId,
    shapes: JSON.parse(JSON.stringify(shapes)),
    markers: JSON.parse(JSON.stringify(markers)),
    selection: selection ? JSON.parse(JSON.stringify(selection)) : null,
    multiSelection: JSON.parse(JSON.stringify(multiSelection)),
  }), [activeRouteId, markers, multiSelection, routes, selection, shapes]);


  useEffect(() => {
    savePreviewUnlockAuth(isPreviewUnlockAuthed);
  }, [isPreviewUnlockAuthed]);

  useEffect(() => {
    if (isPreviewUnlockAuthed) return;
    if (viewMode === "sheet") setViewMode("editor");
    if (routeMaskEnabled) setRouteMaskEnabled(false);
  }, [isPreviewUnlockAuthed, routeMaskEnabled, viewMode]);

  const promptPreviewUnlockPassword = useCallback(() => {
    if (typeof window === "undefined" || typeof window.prompt !== "function") return false;
    const input = window.prompt("管理用パスワードを入力してください");
    if (input == null) {
      setStatus("管理用ロックの認証をキャンセルしました。");
      return false;
    }
    const normalizedInput = String(input).trim();
    if (normalizedInput === PREVIEW_UNLOCK_PASSWORD) {
      setIsPreviewUnlockAuthed(true);
      setStatus("管理用ロックを解除しました。");
      return true;
    }
    if (typeof window.alert === "function") window.alert("パスワードが違います");
    setStatus("管理用ロックの認証に失敗しました。");
    return false;
  }, []);

  const togglePreviewUnlockLock = useCallback(() => {
    if (isPreviewUnlockAuthed) {
      setIsPreviewUnlockAuthed(false);
      setStatus("管理用ロックを再度有効にしました。");
      return;
    }
    promptPreviewUnlockPassword();
  }, [isPreviewUnlockAuthed, promptPreviewUnlockPassword]);

  const applyHistorySnapshot = useCallback((snapshot: HistorySnapshot) => {
    historyRestoreRef.current = true;
    setRoutes(snapshot.routes);
    setActiveRouteId(snapshot.activeRouteId);
    setShapes(snapshot.shapes);
    setMarkers(snapshot.markers);
    setSelection(snapshot.selection);
    setMultiSelection(snapshot.multiSelection);
    window.setTimeout(() => {
      historyRestoreRef.current = false;
    }, 0);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length <= 1) return prev;
      const current = makeHistorySnapshot();
      const snapshot = prev[prev.length - 2];
      const nextPrev = prev.slice(0, -1);
      setRedoStack((redo) => [...redo, current].slice(-80));
      applyHistorySnapshot(snapshot);
      setStatus("Undo しました。");
      return nextPrev;
    });
  }, [applyHistorySnapshot, makeHistorySnapshot]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (!prev.length) return prev;
      const snapshot = prev[prev.length - 1];
      const nextPrev = prev.slice(0, -1);
      setUndoStack((undo) => [...undo, snapshot].slice(-80));
      applyHistorySnapshot(snapshot);
      setStatus("Redo しました。");
      return nextPrev;
    });
  }, [applyHistorySnapshot]);

  useEffect(() => {
    if (historyRestoreRef.current) return;
    if (historyTimeoutRef.current) window.clearTimeout(historyTimeoutRef.current);
    const snapshot = makeHistorySnapshot();
    if (!historyReadyRef.current) {
      historyReadyRef.current = true;
      setUndoStack([snapshot]);
      setRedoStack([]);
      return;
    }
    historyTimeoutRef.current = window.setTimeout(() => {
      setUndoStack((prev) => {
        const last = prev[prev.length - 1];
        if (last && JSON.stringify(last) === JSON.stringify(snapshot)) return prev;
        return [...prev, snapshot].slice(-80);
      });
      setRedoStack([]);
    }, 180);
    return () => {
      if (historyTimeoutRef.current) window.clearTimeout(historyTimeoutRef.current);
    };
  }, [makeHistorySnapshot]);


  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const flushQueuedView = useCallback(() => {
    viewRafRef.current = null;
    const queued = queuedViewRef.current;
    if (!queued) return;
    queuedViewRef.current = null;
    viewRef.current = queued;
    setView(queued);
  }, []);

  const scheduleViewUpdate = useCallback((updater: ViewState | ((prev: ViewState) => ViewState)) => {
    const prev = queuedViewRef.current ?? viewRef.current;
    const next = typeof updater === "function" ? (updater as (prev: ViewState) => ViewState)(prev) : updater;
    queuedViewRef.current = next;
    viewRef.current = next;
    if (viewRafRef.current != null) return;
    viewRafRef.current = requestAnimationFrame(flushQueuedView);
  }, [flushQueuedView]);

  useEffect(() => () => {
    if (viewRafRef.current != null) cancelAnimationFrame(viewRafRef.current);
  }, []);

  const markViewInteracting = useCallback(() => {
    if (viewInteractTimeoutRef.current != null) {
      window.clearTimeout(viewInteractTimeoutRef.current);
      viewInteractTimeoutRef.current = null;
    }
    setIsViewInteracting(true);
  }, []);

  const releaseViewInteractingSoon = useCallback((delay = 90) => {
    if (viewInteractTimeoutRef.current != null) window.clearTimeout(viewInteractTimeoutRef.current);
    viewInteractTimeoutRef.current = window.setTimeout(() => {
      viewInteractTimeoutRef.current = null;
      setIsViewInteracting(false);
    }, delay);
  }, []);

  useEffect(() => () => {
    if (viewInteractTimeoutRef.current != null) window.clearTimeout(viewInteractTimeoutRef.current);
  }, []);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!isCompactLayout) {
      setCompactLeftOpen(false);
      return;
    }
    if (isTabletLayout) {
      setCompactLeftOpen(false);
    }
  }, [isCompactLayout, isTabletLayout]);

  const activeRoute = useMemo(
    () => routes.find((r) => r.id === activeRouteId) ?? routes[0] ?? defaultRouteItem(1),
    [activeRouteId, routes]
  );

  useEffect(() => {
    if (!routes.length) return;
    const hasActive = routes.some((route) => route.id === activeRouteId);
    if (!hasActive) {
      setActiveRouteId(routes[0].id);
    }
  }, [routes, activeRouteId]);


  const gradeLabelOptions = useMemo(() => ensureOptionIncludesCurrent(uniqueNonEmptyOptions(gradeLabels(routeInfoConfig.gradeOptions)), activeRoute.grade), [routeInfoConfig.gradeOptions, activeRoute.grade]);
  const areaOptions = useMemo(() => ensureOptionIncludesCurrent(uniqueNonEmptyOptions(routeInfoConfig.areaOptions), activeRoute.area), [routeInfoConfig.areaOptions, activeRoute.area]);
  const visibleRoutes = useMemo(() => routes.filter((r) => r.isVisible), [routes]);
  const visibleRouteIds = useMemo(() => new Set(visibleRoutes.map((r) => r.id)), [visibleRoutes]);
  const visibleShapes = useMemo(() => shapes.filter((s) => visibleRouteIds.has(s.routeId)), [shapes, visibleRouteIds]);
  const visibleMarkers = useMemo(() => markers.filter((m) => visibleRouteIds.has(m.routeId)), [markers, visibleRouteIds]);
  const routeColorMap = useMemo(() => new Map(routes.map((r) => [r.id, r.color])), [routes]);
  const activeRouteShapes = useMemo(() => shapes.filter((s) => s.routeId === activeRoute.id), [activeRoute.id, shapes]);
  const activeRouteMarkers = useMemo(() => markers.filter((m) => m.routeId === activeRoute.id), [activeRoute.id, markers]);
  const editableShapes = useMemo(() => activeRouteShapes, [activeRouteShapes]);
  const editableMarkers = useMemo(() => activeRouteMarkers, [activeRouteMarkers]);

  const selectedShape = useMemo(
    () => (selection?.kind === "shape" ? editableShapes.find((s) => s.id === selection.id) ?? null : null),
    [editableShapes, selection]
  );
  const selectedMarker = useMemo(
    () => (selection?.kind === "marker" ? editableMarkers.find((m) => m.id === selection.id) ?? null : null),
    [editableMarkers, selection]
  );
  const editingTextMarker = useMemo(
    () => editableMarkers.find((m) => m.id === editingTextId && m.kind === "text") ?? null,
    [editableMarkers, editingTextId]
  );

  const startInlineTextEdit = useCallback((marker: MarkerItem) => {
    if (marker.kind !== "text") return;
    setSelection({ kind: "marker", id: marker.id });
    setMultiSelection({ shapeIds: [], markerIds: [] });
    setEditingTextId(marker.id);
    setEditingTextValue(markerRawTextValue(marker));
    setStatus("テキストをインライン編集中");
  }, []);

  const cancelInlineTextEdit = useCallback(() => {
    if (!editingTextId) return;
    setEditingTextId(null);
    setEditingTextValue("");
    setStatus("テキスト編集をキャンセルしました。");
  }, [editingTextId]);

  const commitInlineTextEdit = useCallback(() => {
    if (!editingTextId) return;
    const nextValue = editingTextValue.replace(/\r\n?/g, "\n");
    setMarkers((prev) =>
      prev.map((marker) =>
        marker.id === editingTextId && marker.kind === "text"
          ? { ...marker, text: nextValue }
          : marker
      )
    );
    setEditingTextId(null);
    setEditingTextValue("");
    setStatus("テキストを更新しました。");
  }, [editingTextId, editingTextValue]);

  const editingTextOverlayStyle = useMemo<React.CSSProperties | null>(() => {
    if (!editingTextMarker) return null;

    const baseScale = Math.max(0.85, editingTextMarker.scale || 1);
    const fontSize = markerTextSize("text") * baseScale * view.zoom;
    const lineHeight = fontSize * 1.12;
    const content = (editingTextValue || " ").replace(/\r\n?/g, "\n");
    const lines = content.split("\n");
    const longestChars = Math.max(1, ...lines.map((line) => Math.max(1, line.length)));
    const horizontalPadding = 28;
    const verticalPadding = 24;

    const font = `${fontSize}px ${FONT_HEAD}`;
    const measuredMax = Math.max(1, ...lines.map((line) => measureLineWidth(line, font)));
    const maxWidth = Math.max(180, stageSize.width * 0.72);
    const width = Math.min(maxWidth, Math.max(160, measuredMax + horizontalPadding));
    const height = Math.max(64, lines.length * lineHeight + verticalPadding);

    return {
      position: "absolute",
      left: view.offsetX + editingTextMarker.x * view.zoom,
      top: view.offsetY + editingTextMarker.y * view.zoom,
      width,
      height,
      transform: `translate(-50%, -50%) rotate(${editingTextMarker.rotation}deg)`,
      transformOrigin: "center center",
      zIndex: 40,
      pointerEvents: "auto",
    };
  }, [editingTextMarker, editingTextValue, stageSize.width, view.offsetX, view.offsetY, view.zoom]);

  useEffect(() => {
    if (!editingTextId) return;
    const raf = window.requestAnimationFrame(() => {
      textEditRef.current?.focus();
      textEditRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [editingTextId]);

  const multiSelectedShapeIds = useMemo(() => new Set(multiSelection.shapeIds), [multiSelection.shapeIds]);
  const multiSelectedMarkerIds = useMemo(() => new Set(multiSelection.markerIds), [multiSelection.markerIds]);

  const selectedTarget = useMemo<TransformTarget | null>(() => {
    if (selection?.kind === "shape" && selectedShape) return shapeToTransformTarget(selectedShape, view.zoom);
    if (selection?.kind === "marker" && selectedMarker) return markerToTransformTarget(selectedMarker, view.zoom);
    return null;
  }, [selectedMarker, selectedShape, selection, view.zoom]);

  const selectedTargets = useMemo<TransformTarget[]>(() => {
    const shapeIds = new Set(multiSelection.shapeIds);
    const markerIds = new Set(multiSelection.markerIds);

    if (selection?.kind === "shape") shapeIds.add(selection.id);
    if (selection?.kind === "marker") markerIds.add(selection.id);

    const targets: TransformTarget[] = [];
    editableShapes.forEach((shape) => {
      if (shapeIds.has(shape.id)) targets.push(shapeToTransformTarget(shape, view.zoom));
    });
    editableMarkers.forEach((marker) => {
      if (markerIds.has(marker.id)) targets.push(markerToTransformTarget(marker, view.zoom));
    });
    return targets;
  }, [editableMarkers, editableShapes, multiSelection.markerIds, multiSelection.shapeIds, selection, view.zoom]);



  const deleteSelectedObjects = useCallback(() => {
    const shapeIdsToDelete = new Set(multiSelection.shapeIds);
    const markerIdsToDelete = new Set(multiSelection.markerIds);

    if (selection?.kind === "shape") shapeIdsToDelete.add(selection.id);
    if (selection?.kind === "marker") markerIdsToDelete.add(selection.id);

    const totalDeleted = shapeIdsToDelete.size + markerIdsToDelete.size;
    if (!totalDeleted) return false;

    if (shapeIdsToDelete.size) {
      setShapes((prev) => prev.filter((s) => !shapeIdsToDelete.has(s.id)).map((s, i) => ({ ...s, index: i + 1 })));
    }
    if (markerIdsToDelete.size) {
      setMarkers((prev) => prev.filter((m) => !markerIdsToDelete.has(m.id)));
    }
    setSelection(null);
    setMultiSelection({ shapeIds: [], markerIds: [] });
    setStatus(
      totalDeleted > 1
        ? `${totalDeleted}件の選択対象を削除しました。`
        : (shapeIdsToDelete.size ? "選択シェイプを削除しました。" : "選択アイコンを削除しました。")
    );
    return true;
  }, [multiSelection.markerIds, multiSelection.shapeIds, selection]);

  const pickSelectionsFromRect = useCallback((rect: MarqueeRect): { primary: Selection; multi: MultiSelection } => {
    const markerHits = editableMarkers.filter((marker) => {
      const target = markerToTransformTarget(marker, view.zoom);
      const bounds = calcBounds(target.boundaryPoints);
      return rectsIntersect(rect, { x: bounds.minX, y: bounds.minY, width: bounds.width, height: bounds.height }) || rectContainsPoint(rect, target.center);
    });

    const shapeHits = editableShapes.filter((shape) => {
      const target = shapeToTransformTarget(shape, view.zoom);
      const bounds = calcBounds(target.boundaryPoints);
      return rectsIntersect(rect, { x: bounds.minX, y: bounds.minY, width: bounds.width, height: bounds.height }) || rectContainsPoint(rect, target.center);
    });

    const multi: MultiSelection = {
      shapeIds: shapeHits.map((shape) => shape.id),
      markerIds: markerHits.map((marker) => marker.id),
    };

    if (markerHits.length > 0) {
      const picked = markerHits[markerHits.length - 1];
      return { primary: { kind: "marker", id: picked.id }, multi };
    }

    if (shapeHits.length > 0) {
      const picked = shapeHits[shapeHits.length - 1];
      return { primary: { kind: "shape", id: picked.id }, multi };
    }

    return { primary: null, multi: { shapeIds: [], markerIds: [] } };
  }, [editableMarkers, editableShapes, view.zoom]);

  useEffect(() => {
    setSelectedColor(activeRoute.color);
    const shapeAlive = selection?.kind === "shape" && editableShapes.some((s) => s.id === selection.id);
    const markerAlive = selection?.kind === "marker" && editableMarkers.some((m) => m.id === selection.id);
    if (selection && !shapeAlive && !markerAlive) {
      setSelection(null);
    }

    const editableShapeIds = new Set(editableShapes.map((s) => s.id));
    const editableMarkerIds = new Set(editableMarkers.map((m) => m.id));
    const nextShapeIds = multiSelection.shapeIds.filter((id) => editableShapeIds.has(id));
    const nextMarkerIds = multiSelection.markerIds.filter((id) => editableMarkerIds.has(id));
    if (
      nextShapeIds.length !== multiSelection.shapeIds.length ||
      nextMarkerIds.length !== multiSelection.markerIds.length
    ) {
      setMultiSelection({ shapeIds: nextShapeIds, markerIds: nextMarkerIds });
    }
  }, [activeRoute.color, editableMarkers, editableShapes, multiSelection, selection]);

  useEffect(() => {
    detectDraftRef.current = detectDraft;
  }, [detectDraft]);

  useEffect(() => {
    detectSamplePointsRef.current = detectSamplePoints;
  }, [detectSamplePoints]);


  useEffect(() => {
    loadFontLink("https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;800;900&family=Noto+Sans+JP:wght@400;500;700;900&display=swap", "problem-sheet-fonts");
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(320, Math.round(rect.width));
      const height = Math.max(320, Math.round(rect.height));
      stageClientRectRef.current = null;
      setStageSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };

    update();
    const ro = new ResizeObserver(() => update());
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);


  useEffect(() => {
    const pending = pendingImageFitRef.current;
    if (!pending || !stageSize.width || !stageSize.height) return;

    setView(fitView(pending.width, pending.height, stageSize.width, stageSize.height));
    pendingImageFitRef.current = null;
  }, [stageSize.height, stageSize.width]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isTyping = tag === "input" || tag === "textarea" || tag === "select" || (e.target as HTMLElement | null)?.isContentEditable;

      if (editingTextId) {
        if (e.key === "Escape") {
          e.preventDefault();
          cancelInlineTextEdit();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          commitInlineTextEdit();
          return;
        }
      }

      if (isTyping) return;
      const mod = e.ctrlKey || e.metaKey;
      if (viewMode === "editor" && mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (viewMode === "editor" && ((mod && e.shiftKey && e.key.toLowerCase() === "z") || (mod && e.key.toLowerCase() === "y"))) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === "Alt") {
        setDetectAltRemoveOverride(true);
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsSpacePanning(true);
        return;
      }
      if (viewMode !== "editor") return;
      if ((e.key === "Delete" || e.key === "Backspace") && !e.repeat) {
        if (deleteSelectedObjects()) {
          e.preventDefault();
          return;
        }
      }

      if (detectDraft) {
        if (e.key === "Enter") {
          e.preventDefault();
          setShapes((prev) => {
            if (!detectDraft) return prev;
            const next = {
              id: uid("shape"),
              index: prev.length + 1,
              shapeType: "polygon" as const,
                      points: detectDraft.polygon.map((p) => ({ ...p })),
              bounds: detectDraft.bounds,
              center: detectDraft.center,
              seed: detectDraft.seed,
              threshold: detectDraft.threshold,
              rotation: 0,
          tags: createDefaultTags(),
            };
            setSelection({ kind: "shape", id: next.id });
            return [...prev, next];
          });
          setDetectDraft(null);
          setDetectSamplePoints([]);
          setStatus("自動検出シェイプを追加しました。");
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          detectDraftRef.current = null;
          detectSamplePointsRef.current = [];
          setDetectDraft(null);
          setDetectSamplePoints([]);
          setStatus("自動検出プレビューを破棄しました。");
          return;
        }
      }

      if (tool === "polygon") {
        if (e.key === "Enter") {
          e.preventDefault();
          if (polygonDraftPoints.length >= 3) {
            const points = polygonDraftPoints.map((p) => ({ ...p }));
            const shape: ShapeItem = {
              id: uid("shape"),
              index: shapes.length + 1,
              shapeType: "polygon",
                      points,
              bounds: calcBounds(points),
              center: centroid(points),
              rotation: 0,
          tags: createDefaultTags(),
            };
            setShapes((prev) => [...prev, shape]);
            setSelection({ kind: "shape", id: shape.id });
            setPolygonDraftPoints([]);
            setStatus("多角形シェイプを追加しました。");
          }
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          setPolygonDraftPoints([]);
          setDetectDraft(null);
          setDetectSamplePoints([]);
          setDraftShape(null);
          setStatus("作成中のシェイプをキャンセルしました。");
          return;
        }
        if (e.key === "Backspace" && polygonDraftPoints.length > 0) {
          e.preventDefault();
          setPolygonDraftPoints((prev) => prev.slice(0, -1));
          setStatus("多角形の最後の点を取り消しました。");
          return;
        }
      }
      const k = e.key.toLowerCase();
      if (k === "v") changeTool("select");
      if (k === "h") changeTool("pan");
      if (k === "c") changeTool("circle");
      if (k === "r") changeTool("rect");
      if (k === "p") changeTool("polygon");
      if (k === "d") changeTool("detect");
      if (k === "m") changeTool("marker");
      if (e.key === "Escape") {
        detectDraftRef.current = null;
        detectSamplePointsRef.current = [];
        setDetectDraft(null);
        setDetectSamplePoints([]);
        setDraftShape(null);
        setPolygonDraftPoints([]);
        setSelection(null);
        setStatus("選択と作成中の状態を解除しました。");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Alt") setDetectAltRemoveOverride(false);
      if (e.code === "Space") setIsSpacePanning(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [detectDraft, handleRedo, handleUndo, viewMode, tool, selection, polygonDraftPoints, selectedColor, shapes.length]);


  useEffect(() => {
    return () => {
      if (stagePreviewUrlRef.current) URL.revokeObjectURL(stagePreviewUrlRef.current);
      if (interactionPreviewUrlRef.current) URL.revokeObjectURL(interactionPreviewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    const prevTool = prevToolRef.current;
    const currentRoute = routes.find((route) => route.id === activeRouteId) ?? null;
    const currentRouteColor = currentRoute?.color ?? SHAPE_COLORS[0] ?? "#ec4899";

    if (prevTool === "polygon" && tool !== "polygon") {
      if (polygonDraftPoints.length >= 3) {
        const poly = smoothPolygon([...polygonDraftPoints]);
        const newShape: ShapeItem = {
          id: uid("shape"),
          routeId: activeRouteId,
          index: editableShapes.length + 1,
          shapeType: "polygon",
          color: currentRouteColor,
          points: poly,
          center: centroid(poly),
          bounds: calcBounds(poly),
          rotation: shapeOrientationRad({
            id: "draft",
            routeId: activeRouteId,
            index: 0,
            shapeType: "polygon",
            color: currentRouteColor,
            points: poly,
            bounds: calcBounds(poly),
            tags: createDefaultTags(),
          }),
          tags: createDefaultTags(),
        };
        setShapes((prev) => [...prev, newShape]);
        setSelection({ kind: "shape", id: newShape.id });
        setMultiSelection({ shapeIds: [], markerIds: [] });
        setStatus("多角形を確定しました。");
      } else if (polygonDraftPoints.length > 0) {
        setStatus("作成中の多角形をキャンセルしました。");
      }
      setDraftShape(null);
      setPolygonDraftPoints([]);
    }

    if (prevTool === "detect" && tool !== "detect") {
      detectDraftRef.current = null;
      detectSamplePointsRef.current = [];
      setDetectDraft(null);
      setDetectSamplePoints([]);
      setDraftShape(null);
      setDetectPointEditMode("add");
      setStatus("作成中の自動選択をキャンセルしました。");
    }

    prevToolRef.current = tool;
  }, [activeRouteId, editableShapes.length, polygonDraftPoints, routes, tool]);

  const loadImage = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = "async";
    img.onload = async () => {
      imageRef.current = img;

      const editorSrc = await createStagePreviewUrl(img, EDITOR_IMAGE_MAX_DIMENSION, 0.82);
      const interactionSrc = await createStagePreviewUrl(img, INTERACTION_IMAGE_MAX_DIMENSION, 0.72);

      if (stagePreviewUrlRef.current) URL.revokeObjectURL(stagePreviewUrlRef.current);
      if (interactionPreviewUrlRef.current) URL.revokeObjectURL(interactionPreviewUrlRef.current);
      stagePreviewUrlRef.current = editorSrc || null;
      interactionPreviewUrlRef.current = interactionSrc || null;

      const editorResolvedSrc = editorSrc || url;
      const editorImg = await loadImageElement(editorResolvedSrc);
      imageDataRef.current = getImageDataFromImage(editorImg);

      const editorW = editorImg.naturalWidth || img.naturalWidth;
      const editorH = editorImg.naturalHeight || img.naturalHeight;

      setImageState({
        src: editorResolvedSrc,
        displaySrc: editorResolvedSrc,
        interactionDisplaySrc: interactionSrc || editorResolvedSrc,
        lowResDisplaySrc: interactionSrc || editorResolvedSrc,
        width: editorW,
        height: editorH,
        name: file.name,
        originalWidth: img.naturalWidth,
        originalHeight: img.naturalHeight,
      });

      pendingImageFitRef.current = { width: editorW, height: editorH };

      const stageEl = stageRef.current;
      const rect = stageEl?.getBoundingClientRect();
      const fitW = rect?.width ? Math.max(320, Math.round(rect.width)) : stageSize.width;
      const fitH = rect?.height ? Math.max(320, Math.round(rect.height)) : stageSize.height;
      setView(fitView(editorW, editorH, fitW, fitH));

      requestAnimationFrame(() => {
        const nextRect = stageRef.current?.getBoundingClientRect();
        const nextW = nextRect?.width ? Math.max(320, Math.round(nextRect.width)) : fitW;
        const nextH = nextRect?.height ? Math.max(320, Math.round(nextRect.height)) : fitH;
        setView(fitView(editorW, editorH, nextW, nextH));
      });

      const resetRoute = defaultRouteItem(1);
      setRoutes([resetRoute]);
      setActiveRouteId(resetRoute.id);
      setShapes([]);
      setMarkers([]);
      setSelection(null);
      setMultiSelection({ shapeIds: [], markerIds: [] });
      setEditingTextId(null);
      setEditingTextValue("");
      setDraftShape(null);
      setDetectDraft(null);
      setDetectSamplePoints([]);
      setPolygonDraftPoints([]);
      setStatus(`画像読込完了: ${file.name}（編集1500px基準 / 操作中は低解像度表示 / 練習データをリセットしました）`);
    };
    img.src = url;
  }, [stageSize.height, stageSize.width]);

  const updateActiveRoute = useCallback((patch: Partial<RouteItem>) => {
    setRoutes((prev) => prev.map((route) => (route.id === activeRouteId ? { ...route, ...patch } : route)));
    if (typeof patch.color === "string") {
      setShapes((prev) => prev.map((shape) => (shape.routeId === activeRouteId ? { ...shape, color: patch.color as string } : shape)));
      setSelectedColor(patch.color);
    }
  }, [activeRouteId]);

  const updateRouteById = useCallback((routeId: string, patch: Partial<RouteItem>) => {
    setRoutes((prev) => prev.map((route) => (route.id === routeId ? { ...route, ...patch } : route)));
    if (typeof patch.color === "string") {
      setShapes((prev) => prev.map((shape) => (shape.routeId === routeId ? { ...shape, color: patch.color as string } : shape)));
      if (routeId === activeRouteId) setSelectedColor(patch.color);
    }
  }, [activeRouteId]);

  const handleRouteCardPrimaryTap = useCallback((routeId: string) => {
    setActiveRouteId(routeId);

    if (!isPhoneLayout) return;

    const now = Date.now();
    const prev = routeCardTapRef.current;
    const isDoubleTap = prev && prev.id === routeId && now - prev.time <= 320;

    if (isDoubleTap) {
      setOpenRouteCardId((current) => (current === routeId ? null : routeId));
      routeCardTapRef.current = null;
      return;
    }

    routeCardTapRef.current = { id: routeId, time: now };
  }, [isPhoneLayout]);

  useEffect(() => {
    if (!isPhoneLayout) setMobileProblemEditorSectionOpen(true);
  }, [isPhoneLayout]);

  const addRoute = useCallback(() => {
    if (!isPreviewUnlockAuthed && routes.length >= PREVIEW_ROUTE_LIMIT) {
      setStatus("プレビュー版ではルートは2本までです。");
      return;
    }

    setRoutes((prev) => {
      const next = defaultRouteItem(prev.length + 1);
      setActiveRouteId(next.id);
      setSelectedColor(next.color);
      return [...prev, next];
    });
    setSelection(null);
    setStatus("新しいルートを追加しました。");
  }, [isPreviewUnlockAuthed, routes.length]);

  const deleteActiveRoute = useCallback(() => {
    if (routes.length <= 1) {
      setStatus("最低1ルートは必要です。");
      return;
    }
    const nextRoutes = routes.filter((r) => r.id !== activeRouteId);
    const nextActive = nextRoutes[0]?.id ?? "";
    setRoutes(nextRoutes);
    setShapes((prev) => prev.filter((s) => s.routeId !== activeRouteId).map((s, i) => ({ ...s, index: i + 1 })));
    setMarkers((prev) => prev.filter((m) => m.routeId !== activeRouteId));
    setActiveRouteId(nextActive);
    setSelection(null);
    setStatus("アクティブルートを削除しました。");
  }, [activeRouteId, routes]);


  const saveRouteInfoConfig = useCallback(() => {
    const normalized: RouteInfoConfig = {
      gradeOptions: normalizeGradeOptions(routeInfoConfig.gradeOptions),
      areaOptions: uniqueNonEmptyOptions(routeInfoConfig.areaOptions),
    };
    localStorage.setItem(ROUTE_INFO_STORAGE_KEY, JSON.stringify(normalized));
    setRouteInfoConfig(normalized);
    setStatus("ルート情報設定を保存しました");
  }, [routeInfoConfig, setStatus]);

  const loadRouteInfoConfig = useCallback(() => {
    const raw = localStorage.getItem(ROUTE_INFO_STORAGE_KEY);
    if (!raw) {
      setStatus("保存されたルート情報設定がありません");
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      const nextConfig: RouteInfoConfig = {
        gradeOptions: normalizeGradeOptions(parsed?.gradeOptions),
        areaOptions: uniqueNonEmptyOptions(Array.isArray(parsed?.areaOptions) ? parsed.areaOptions.map(String) : defaultRouteInfoConfig().areaOptions),
      };
      setRouteInfoConfig({
        gradeOptions: nextConfig.gradeOptions.length ? nextConfig.gradeOptions : defaultRouteInfoConfig().gradeOptions,
        areaOptions: nextConfig.areaOptions.length ? nextConfig.areaOptions : defaultRouteInfoConfig().areaOptions,
      });
      setStatus("ルート情報設定を読み込みました");
    } catch {
      setStatus("ルート情報設定の読込に失敗しました");
    }
  }, [setStatus]);

  const resetRouteInfoConfig = useCallback(() => {
    const next = defaultRouteInfoConfig();
    setRouteInfoConfig(next);
    setStatus("ルート情報設定を初期値に戻しました");
  }, [setStatus]);

  const addShape = useCallback((shape: Omit<ShapeItem, "id" | "index" | "routeId" | "color">) => {
    const next: ShapeItem = {
      ...shape,
      id: uid("shape"),
      routeId: activeRoute.id,
      color: activeRoute.color,
      index: editableShapes.length + 1,
    };
    setShapes((prev) => [...prev, next]);
    setSelection({ kind: "shape", id: next.id });
  }, [activeRoute.color, activeRoute.id, editableShapes.length]);

  const hitTestMarker = useCallback((p: Point): Selection => {
    for (let i = editableMarkers.length - 1; i >= 0; i -= 1) {
      const marker = editableMarkers[i];
      if (markerBodyHitTest(marker, p)) {
        return { kind: "marker", id: marker.id };
      }
    }
    return null;
  }, [editableMarkers]);

  const hitTest = useCallback((p: Point): Selection => {
    const markerHit = hitTestMarker(p);
    if (markerHit) return markerHit;
    for (let i = editableShapes.length - 1; i >= 0; i -= 1) {
      if (hitShape(editableShapes[i], p, view.zoom)) return { kind: "shape", id: editableShapes[i].id };
    }
    return null;
  }, [editableShapes, hitTestMarker, view.zoom]);

  const runDetect = useCallback((p: Point, samples?: Point[]) => {
    const data = imageDataRef.current;
    if (!data) return;

    const samplePoints = samples && samples.length ? samples : [p];
    detectSeedRef.current = p;
    const draft = mergeDetectFromSamples(data, samplePoints, threshold);

    if (!draft) {
      setStatus("自動検出できませんでした。しきい値かドラッグ位置を調整してみてください。");
      return;
    }

    setDetectDraft(draft);
    setDraftShape(null);
    setSelection(null);
    setStatus(`自動検出プレビュー更新 / sample ${samplePoints.length}点`);
  }, [threshold]);




  useEffect(() => {
    if (!detectSamplePoints.length) return;
    const anchor = detectSamplePoints[detectSamplePoints.length - 1];
    runDetect(anchor, detectSamplePoints);
  }, [threshold]);

  useEffect(() => {
    if (!detectDraft) return;
    setDetectHudAnchor((prev) => {
      if (prev) return prev;
      return {
        x: detectDraft.bounds.maxX,
        y: detectDraft.bounds.minY,
      };
    });
  }, [detectDraft]);


  const adjustThreshold = useCallback((delta: number) => {
    setThreshold((prev) => clamp(prev + delta, 8, 160));
  }, []);

  const effectiveDetectPointEditMode: "add" | "remove" = detectAltRemoveOverride ? "remove" : detectPointEditMode;

  const editDetectSamplePoints = useCallback((p: Point, mode: "add" | "remove") => {
    const currentDraft = detectDraftRef.current;
    const currentSamples = detectSamplePointsRef.current;
    if (!currentDraft) return;

    if (mode === "remove") {
      if (!currentSamples.length) return;
      const removeRadius = Math.max(16, 30 / Math.max(view.zoom, 0.001));
      const next = removeNearbySamplePoints(currentSamples, p, removeRadius);
      detectSamplePointsRef.current = next;
      setDetectSamplePoints(next);
      if (next.length > 0) {
        runDetect(p, next);
        setStatus("検出点を削除しました。");
      } else {
        detectDraftRef.current = null;
        setDetectDraft(null);
        setStatus("検出点がなくなったのでプレビューをクリアしました。");
      }
      return;
    }

    const next = [...currentSamples, p];
    detectSamplePointsRef.current = next;
    setDetectSamplePoints(next);
    runDetect(p, next);
    setStatus("検出点を追加しました。");
  }, [runDetect, view.zoom]);

  const beginThresholdDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const travel = 120; // expanded travel range for finer control
    const minThreshold = 8;
    const maxThreshold = 160;
    const startY = e.clientY;
    const startThreshold = threshold;
    const valuePerPixel = (maxThreshold - minThreshold) / travel;

    const updateFromClientY = (clientY: number) => {
      const dy = startY - clientY;
      const next = Number(clamp(startThreshold + dy * valuePerPixel, minThreshold, maxThreshold).toFixed(2));
      setThreshold(next);
    };

    const onMove = (ev: PointerEvent) => {
      updateFromClientY(ev.clientY);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }, [threshold]);

  const cancelDetect = useCallback(() => {
    detectDraftRef.current = null;
    detectSamplePointsRef.current = [];
    setDetectDraft(null);
    setDetectSamplePoints([]);
    setDetectPointEditMode("add");
    setDetectAltRemoveOverride(false);
    setStatus("自動検出プレビューを破棄しました。");
  }, []);

  const finalizeDetect = useCallback(() => {
    if (!detectDraft) return;
    addShape({
      shapeType: "polygon",
      points: detectDraft.polygon.map((p) => ({ ...p })),
      bounds: detectDraft.bounds,
      center: detectDraft.center,
      seed: detectDraft.seed,
      threshold: detectDraft.threshold,
      tags: createDefaultTags(),
    });
    detectDraftRef.current = null;
    detectSamplePointsRef.current = [];
    setDetectDraft(null);
    setDetectSamplePoints([]);
    setDetectPointEditMode("add");
    setDetectAltRemoveOverride(false);
    setStatus("自動検出シェイプを追加しました。");
  }, [addShape, detectDraft]);


  const resetToolDraftsForViewGesture = useCallback(() => {
    if (tool === "polygon") {
      if (polygonDraftPoints.length > 0) {
        setPolygonDraftPoints([]);
        setDraftShape(null);
        setStatus("画面操作に入ったため、多角形作成を中断しました");
      }
      return;
    }

    if (tool === "detect") {
      const hasDetectState =
        Boolean(detectDraftRef.current) ||
        detectSamplePointsRef.current.length > 0 ||
        Boolean(detectDraft) ||
        detectSamplePoints.length > 0 ||
        Boolean(detectHudAnchor) ||
        Boolean(detectSeedRef.current) ||
        Boolean(detectStampLastRef.current);

      if (hasDetectState) {
        detectDraftRef.current = null;
        detectSamplePointsRef.current = [];
        detectSeedRef.current = null;
        detectStampLastRef.current = null;
        setDetectDraft(null);
        setDetectSamplePoints([]);
        setDetectHudAnchor(null);
        setDraftShape(null);
        setStatus("画面操作に入ったため、自動選択を中断しました");
      }
    }
  }, [detectDraft, detectHudAnchor, detectSamplePoints.length, polygonDraftPoints.length, tool]);

  const finalizePolygon = useCallback(() => {
    if (polygonDraftPoints.length < 3) {
      setStatus("多角形は3点以上必要です。");
      return;
    }
    const points = polygonDraftPoints.map((p) => ({ ...p }));
    addShape({
      shapeType: "polygon",
      points,
      bounds: calcBounds(points),
      center: centroid(points),
      tags: createDefaultTags(),
    });
    setPolygonDraftPoints([]);
    setStatus("多角形シェイプを追加しました。");
  }, [addShape, polygonDraftPoints]);

  const changeTool = useCallback((nextTool: Tool) => {
    if (tool === nextTool) return;

    if (tool === "polygon" && nextTool !== "polygon") {
      if (polygonDraftPoints.length >= 3) {
        finalizePolygon();
      } else if (polygonDraftPoints.length > 0) {
        setPolygonDraftPoints([]);
        setStatus("作成中の多角形をキャンセルしました。");
      }
    }

    if (tool === "detect" && nextTool !== "detect") {
      detectDraftRef.current = null;
      detectSamplePointsRef.current = [];
      setDetectDraft(null);
      setDetectSamplePoints([]);
      setDraftShape(null);
      setStatus("作成中の自動選択をキャンセルしました。");
    }

    setTool(nextTool);
  }, [finalizePolygon, polygonDraftPoints, tool]);

  const exportJson = useCallback(() => {
    const payload = { routes, activeRouteId, threshold, shapes, markers, imageName: imageState.name, wallFade, wallGray, routeMaskEnabled, routeMaskPadding, routeMaskStrength, routeInfoConfig };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeRoute.title || "problem"}-data.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeRoute.title, activeRouteId, imageState.name, markers, routeInfoConfig, routeMaskEnabled, routeMaskPadding, routeMaskStrength, routes, shapes, threshold, wallFade, wallGray]);

  const saveLocal = useCallback(() => {
    const payload = { routes, activeRouteId, threshold, shapes, markers, imageName: imageState.name, view, wallFade, wallGray, routeMaskEnabled, routeMaskPadding, routeMaskStrength, routeInfoConfig };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    setStatus("ブラウザ保存しました。");
  }, [activeRouteId, imageState.name, markers, routeInfoConfig, routeMaskEnabled, routeMaskPadding, routeMaskStrength, routes, shapes, threshold, view, wallFade, wallGray]);

  const loadLocal = useCallback(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setStatus("保存データがありません。");
      return;
    }
    try {
      historyReadyRef.current = false;
      const data = JSON.parse(raw);
      if (data.routeInfoConfig) {
        setRouteInfoConfig({
          gradeOptions: normalizeGradeOptions(data.routeInfoConfig.gradeOptions),
          areaOptions: uniqueNonEmptyOptions(Array.isArray(data.routeInfoConfig.areaOptions) ? data.routeInfoConfig.areaOptions.map(String) : defaultRouteInfoConfig().areaOptions),
        });
      }
      if (Array.isArray(data.routes) && data.routes.length) {
        setRoutes(data.routes.map((route: any) => ({ useCustomColor: false, ...route })));
        setActiveRouteId(data.activeRouteId ?? data.routes[0].id);
      } else if (data.routeMeta) {
        const migrated = { ...defaultRouteItem(1), ...data.routeMeta, color: "#ec4899", isVisible: true };
        setRoutes([migrated]);
        setActiveRouteId(migrated.id);
      }
      if (typeof data.threshold === "number") setThreshold(data.threshold);
      if (typeof data.wallFade === "number") setWallFade(data.wallFade);
      if (typeof data.wallGray === "number") setWallGray(data.wallGray);
      if (typeof data.routeMaskEnabled === "boolean") setRouteMaskEnabled(data.routeMaskEnabled);
      if (typeof data.routeMaskPadding === "number") setRouteMaskPadding(data.routeMaskPadding);
      if (typeof data.routeMaskStrength === "number") setRouteMaskStrength(data.routeMaskStrength);
      if (Array.isArray(data.shapes)) {
        const normalized = data.shapes.map((s: any, i: number) => ({
          ...s,
          routeId: s.routeId ?? (data.activeRouteId ?? routes[0]?.id ?? defaultRouteItem(1).id),
          index: typeof s.index === "number" ? s.index : i + 1,
        }));
        setShapes(normalized);
      }
      if (data.view) setView(data.view);
      setSelection(null);
      setDraftShape(null);
      setDetectDraft(null);
      setDetectSamplePoints([]);
      setPolygonDraftPoints([]);
      setStatus("保存データを読み込みました。画像は必要なら再読込してください。");
    } catch {
      setStatus("保存データ読込に失敗しました。");
    }
  }, [routes]);

  const exportPng = useCallback(() => {
    const out = document.createElement("canvas");
    out.width = DEFAULT_STAGE_W;
    out.height = DEFAULT_STAGE_H;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    const exportScaleX = imageState.width ? ((imageState.originalWidth || imageState.width) / imageState.width) : 1;
    const exportScaleY = imageState.height ? ((imageState.originalHeight || imageState.height) / imageState.height) : 1;
    const exportShapes = (exportScaleX !== 1 || exportScaleY !== 1)
      ? visibleShapes.map((shape) => scaleShapeBy(shape, exportScaleX, exportScaleY))
      : visibleShapes;
    const exportImageState =
      exportScaleX !== 1 || exportScaleY !== 1
        ? {
            ...imageState,
            src: imageRef.current?.src || imageState.src,
            displaySrc: imageRef.current?.src || imageState.displaySrc,
            interactionDisplaySrc: imageRef.current?.src || imageState.interactionDisplaySrc,
            lowResDisplaySrc: imageRef.current?.src || imageState.lowResDisplaySrc,
            width: imageState.originalWidth || imageState.width,
            height: imageState.originalHeight || imageState.height,
          }
        : imageState;
    const exportView = exportScaleX !== 1 || exportScaleY !== 1
      ? {
          ...view,
          offsetX: view.offsetX,
          offsetY: view.offsetY,
          zoom: view.zoom / exportScaleX,
        }
      : view;

    if (viewMode === "sheet") {
      renderSheetCanvas(ctx, imageRef.current, exportImageState, activeRoute, exportShapes, shapeStrokeWidth);
    } else {
      ctx.fillStyle = "#eef7f8";
      ctx.fillRect(0, 0, DEFAULT_STAGE_W, DEFAULT_STAGE_H);
      if (imageRef.current && exportImageState.src) {
        ctx.save();
        ctx.filter = `grayscale(${Math.min(1, wallGray + (routeMaskEnabled ? routeMaskStrength * 0.55 : 0))}) brightness(${1 + wallFade * 0.45}) contrast(${1 - wallFade * 0.18})`;
        ctx.globalAlpha = 1 - wallFade;
        ctx.drawImage(imageRef.current, exportView.offsetX, exportView.offsetY, exportImageState.width * exportView.zoom, exportImageState.height * exportView.zoom);
        ctx.restore();

        ctx.fillStyle = `rgba(255,255,255,${wallFade * 0.42})`;
        ctx.fillRect(exportView.offsetX, exportView.offsetY, exportImageState.width * exportView.zoom, exportImageState.height * exportView.zoom);

        if (routeMaskEnabled && exportShapes.length > 0) {
          ctx.save();
          ctx.fillStyle = `rgba(22,28,34,${routeMaskStrength})`;
          ctx.fillRect(exportView.offsetX, exportView.offsetY, exportImageState.width * exportView.zoom, exportImageState.height * exportView.zoom);
          ctx.globalCompositeOperation = "destination-out";
          for (const shape of exportShapes) {
            const geom = expandedMaskGeometry(shape, routeMaskPadding);
            ctx.beginPath();
            if (geom.type === "circle") {
              ctx.arc(exportView.offsetX + geom.center.x * exportView.zoom, exportView.offsetY + geom.center.y * exportView.zoom, geom.radius * exportView.zoom, 0, Math.PI * 2);
            } else if (geom.type === "rect") {
              ctx.roundRect(exportView.offsetX + geom.rect.x * exportView.zoom, exportView.offsetY + geom.rect.y * exportView.zoom, geom.rect.width * exportView.zoom, geom.rect.height * exportView.zoom, 24);
            } else if (geom.points.length >= 3) {
              ctx.moveTo(exportView.offsetX + geom.points[0].x * exportView.zoom, exportView.offsetY + geom.points[0].y * exportView.zoom);
              for (let i = 1; i < geom.points.length; i += 1) ctx.lineTo(exportView.offsetX + geom.points[i].x * exportView.zoom, exportView.offsetY + geom.points[i].y * exportView.zoom);
              ctx.closePath();
            }
            ctx.fill();
          }
          ctx.restore();
        }
      }
      for (const shape of exportShapes) drawShapeOnCtx(ctx, shape, selection?.kind === "shape" && selection.id === shape.id, showLabels, shapeStrokeWidth);
    }
    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = `${activeRoute.title || "problem-sheet"}-${viewMode}.png`;
    a.click();
    setStatus("PNGを書き出しました。");
  }, [activeRoute, imageState, routeMaskEnabled, routeMaskPadding, routeMaskStrength, selection, shapeStrokeWidth, showLabels, view, viewMode, visibleShapes, wallFade, wallGray]);

  const onStagePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode === "sheet") return;
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('[data-detect-hud="true"]')) return;
    const stage = stageRef.current;
    if (!stage) return;

    if (e.pointerType === "touch") {
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {}
      touchPointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      if (touchPointersRef.current.size >= 2) {
        const pts = Array.from(touchPointersRef.current.values()).slice(0, 2);
        const rect = stageClientRectRef.current ?? stage.getBoundingClientRect();
        const centerX = (pts[0].clientX + pts[1].clientX) * 0.5 - rect.left;
        const centerY = (pts[0].clientY + pts[1].clientY) * 0.5 - rect.top;
        const startDistance = Math.max(1, Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY));
        touchGestureRef.current = {
          anchorWorldX: (centerX - view.offsetX) / view.zoom,
          anchorWorldY: (centerY - view.offsetY) / view.zoom,
          startDistance,
          startZoom: view.zoom,
        };
        if (dragModeRef.current === "new-circle" || dragModeRef.current === "new-rect") {
          setDraftShape(null);
        }
        // ピンチ/2本指移動が始まったらマーカーpendingをキャンセル
        pendingMarkerRef.current = null;
        resetToolDraftsForViewGesture();
        dragModeRef.current = "touch-gesture";
        dragStartRef.current = null;
        markViewInteracting();
        setMarqueeRect(null);
        setStatus("2本指で画面移動・ズーム中");
        return;
      }
    }

    const p = stagePointFromClient(e.clientX, e.clientY, stage, view, imageState, stageClientRectRef.current ?? undefined);
    if (!p) return;

    if (tool === "zoom" || (e.shiftKey && e.altKey) || (e.shiftKey && tool === "pan" && e.altKey)) {
      const rect = stageClientRectRef.current ?? stage.getBoundingClientRect();
      const anchorX = e.clientX - rect.left;
      const anchorY = e.clientY - rect.top;
      resetToolDraftsForViewGesture();
      dragModeRef.current = "zoom";
      markViewInteracting();
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        zoom: view.zoom,
        anchorX,
        anchorY,
      };
      setStatus(tool === "zoom" ? "上下ドラッグでズーム調整中" : "Shift+Altドラッグでズーム調整中");
      return;
    }

    const additiveMultiSelect = tool === "select" && (e.ctrlKey || e.metaKey);

    if (e.shiftKey || tool === "pan" || isSpacePanning || e.button === 1) {
      resetToolDraftsForViewGesture();
      dragModeRef.current = "view";
      dragStartRef.current = { x: e.clientX, y: e.clientY, offsetX: view.offsetX, offsetY: view.offsetY };
      markViewInteracting();
      setStatus(tool === "pan" ? "ドラッグで画面移動中" : "Shiftドラッグで画面移動中");
      return;
    }

    const canInlineEditSelection =
      (tool === "marker" || tool === "circle" || tool === "rect" || tool === "polygon" || tool === "detect") &&
      !draftShape &&
      !(tool === "polygon" && polygonDraftPoints.length > 0) &&
      !(tool === "detect" && !!detectDraftRef.current);

    if (tool === "detect" && detectDraftRef.current) {
      const currentDraft = detectDraftRef.current;
      const detectHit = hitTest(p);
      const detectPreviewContainsPoint =
        pointInPolygon(p, currentDraft.polygon) ||
        pointNearBounds(p, currentDraft.bounds, Math.max(18 / Math.max(view.zoom, 0.001), 12));

      if (detectPreviewContainsPoint) {
        const currentMode = effectiveDetectPointEditMode;
        editDetectSamplePoints(p, currentMode);
        if (detectDragMode) {
          detectStampLastRef.current = p;
          dragModeRef.current = "detect-drag";
          dragStartRef.current = { detectDrag: true, startPoint: p, continued: true, removeMode: currentMode === "remove" };
        }
        return;
      }

      if (!detectPreviewContainsPoint && detectHit) {
        const base = detectHit.kind === "shape"
          ? editableShapes.find((s) => s.id === detectHit.id) ?? null
          : editableMarkers.find((m) => m.id === detectHit.id) ?? null;
        const transformTarget = detectHit.kind === "shape"
          ? (base ? shapeToTransformTarget(base as ShapeItem, view.zoom) : null)
          : (base ? markerToTransformTarget(base as MarkerItem, view.zoom) : null);

        setDetectDraft(null);
        detectDraftRef.current = null;
        setDetectSamplePoints([]);
        setSelection(detectHit);
        setMultiSelection({ shapeIds: [], markerIds: [] });
        if (transformTarget) {
          dragModeRef.current = "transform-move";
          dragStartRef.current = { target: transformTarget, point: p };
          setStatus(detectHit.kind === "marker" ? "自動選択をキャンセルしてアイコンを移動中" : "自動選択をキャンセルしてシェイプを移動中");
        } else {
          setStatus("自動選択をキャンセルしました。");
        }
        return;
      }
    }

    if (tool === "polygon" && polygonDraftPoints.length > 0) {
      const polygonHit = hitTest(p);
      if (polygonHit) {
        const shouldFinalizePolygon = polygonDraftPoints.length >= 3;

        if (shouldFinalizePolygon) {
          finalizePolygon();
        } else {
          setPolygonDraftPoints([]);
          setStatus("作成中の多角形をキャンセルしました。");
        }

        setSelection(polygonHit);
        setMultiSelection({ shapeIds: [], markerIds: [] });

        const base = polygonHit.kind === "shape"
          ? editableShapes.find((s) => s.id === polygonHit.id) ?? null
          : editableMarkers.find((m) => m.id === polygonHit.id) ?? null;
        const transformTarget = polygonHit.kind === "shape"
          ? (base ? shapeToTransformTarget(base as ShapeItem, view.zoom) : null)
          : (base ? markerToTransformTarget(base as MarkerItem, view.zoom) : null);

        if (transformTarget) {
          dragModeRef.current = "transform-move";
          dragStartRef.current = { target: transformTarget, point: p };
          setStatus(
            polygonHit.kind === "marker"
              ? (shouldFinalizePolygon ? "多角形を確定してアイコンを移動中" : "多角形をキャンセルしてアイコンを移動中")
              : (shouldFinalizePolygon ? "多角形を確定してシェイプを移動中" : "多角形をキャンセルしてシェイプを移動中")
          );
        }
        return;
      }
    }

    if (tool === "select" || canInlineEditSelection) {
      if (selectedTargets.length > 0) {
        const deleteHitRadius = (isCompactLayout ? 22 : 16) / Math.max(view.zoom, 0.001);
        const hitAnyDeleteHandle = selectedTargets.some((target) => {
          const handles = targetHandles(target, view.zoom);
          return !!handles.delete && pointDistance(p, handles.delete) <= deleteHitRadius;
        });
        if (hitAnyDeleteHandle) {
          deleteSelectedObjects();
          return;
        }
      }

      if (selectedTarget) {
        const handles = targetHandles(selectedTarget, view.zoom);
        const hitRadius = (isCompactLayout ? 18 : 12) / Math.max(view.zoom, 0.001);

        if (pointDistance(p, handles.rotate) <= hitRadius) {
          setSelection({ kind: selectedTarget.kind, id: selectedTarget.id } as Selection);
          setMultiSelection({ shapeIds: [], markerIds: [] });
          dragModeRef.current = "transform-rotate";
          dragStartRef.current = {
            target: selectedTarget,
            base: selectedTarget.kind === "shape" ? selectedShape : selectedMarker,
            center: selectedTarget.center,
            startAngle: Math.atan2(p.y - selectedTarget.center.y, p.x - selectedTarget.center.x),
          };
          return;
        }
        if (pointDistance(p, handles.scale) <= hitRadius) {
          setSelection({ kind: selectedTarget.kind, id: selectedTarget.id } as Selection);
          setMultiSelection({ shapeIds: [], markerIds: [] });
          dragModeRef.current = "transform-scale";
          dragStartRef.current = {
            target: selectedTarget,
            base: selectedTarget.kind === "shape" ? selectedShape : selectedMarker,
            center: selectedTarget.center,
            startDistance: Math.max(1, pointDistance(selectedTarget.center, p)),
          };
          return;
        }
        if (handles.offset && pointDistance(p, handles.offset) <= hitRadius && selectedTarget.kind === "shape") {
          setSelection({ kind: "shape", id: selectedTarget.id });
          setMultiSelection({ shapeIds: [], markerIds: [] });
          dragModeRef.current = "shape-offset";
          dragStartRef.current = {
            shape: selectedShape,
            center: selectedTarget.center,
            startDistance: Math.max(1, pointDistance(selectedTarget.center, p)),
            startOffset: selectedShape?.lineOffset ?? 0,
          };
          return;
        }
        if (pointDistance(p, handles.move) <= hitRadius) {
          setSelection({ kind: selectedTarget.kind, id: selectedTarget.id } as Selection);
          setMultiSelection({ shapeIds: [], markerIds: [] });
          dragModeRef.current = "transform-move";
          dragStartRef.current = { target: selectedTarget, point: p };
          return;
        }

        const preHit = hitTest(p);
        const isDifferentHit =
          !!preHit &&
          (!selection || preHit.kind !== selection.kind || preHit.id !== selection.id);

        const hitSelectedBody =
          (selection?.kind === "shape" && !!selectedShape && hitShape(selectedShape, p, view.zoom)) ||
          (selection?.kind === "marker" && !!selectedMarker && markerBodyHitTest(selectedMarker, p));

        if (canInlineEditSelection && hitSelectedBody && selection && !isDifferentHit) {
          setMultiSelection({ shapeIds: [], markerIds: [] });
          dragModeRef.current = "transform-move";
          dragStartRef.current = { target: selectedTarget, point: p };
          setStatus("選択中オブジェクトを編集中");
          return;
        }
      }

      const hit = hitTest(p);
      const detectPreviewContainsPoint =
        !!detectDraft &&
        (pointInPolygon(p, detectDraft.polygon) || pointNearBounds(p, detectDraft.bounds, Math.max(18 / Math.max(view.zoom, 0.001), 12)));

      if (tool === "detect" && detectDraft && !detectPreviewContainsPoint && hit) {
        const target = hit.kind === "shape"
          ? shapeToTransformTarget(shapes.find((s) => s.id === hit.id)!, view.zoom)
          : markerToTransformTarget(markers.find((m) => m.id === hit.id)!, view.zoom);

        setSelection(hit.kind === "shape" ? { kind: "shape", id: hit.id } : { kind: "marker", id: hit.id });
        setMultiSelection({ shapeIds: [], markerIds: [] });
        dragModeRef.current = "transform-move";
        dragStartRef.current = { target, point: p };
        setStatus(hit.kind === "marker" ? "アイコンを移動中" : "シェイプを移動中");
        return;
      }
      if (additiveMultiSelect) {
        if (hit) {
          const nextShapeIds = new Set(multiSelection.shapeIds);
          const nextMarkerIds = new Set(multiSelection.markerIds);
          const isAlreadySelected = hit.kind === "shape"
            ? nextShapeIds.has(hit.id) || (selection?.kind === "shape" && selection.id === hit.id)
            : nextMarkerIds.has(hit.id) || (selection?.kind === "marker" && selection.id === hit.id);

          if (selection) {
            if (selection.kind === "shape") nextShapeIds.add(selection.id);
            else nextMarkerIds.add(selection.id);
          }

          if (hit.kind === "shape") {
            if (isAlreadySelected) nextShapeIds.delete(hit.id);
            else nextShapeIds.add(hit.id);
            nextMarkerIds.delete(hit.id);
          } else {
            if (isAlreadySelected) nextMarkerIds.delete(hit.id);
            else nextMarkerIds.add(hit.id);
            nextShapeIds.delete(hit.id);
          }

          const normalizedShapeIds = Array.from(nextShapeIds).filter((id) => !(hit.kind === "shape" && id === hit.id && isAlreadySelected));
          const normalizedMarkerIds = Array.from(nextMarkerIds).filter((id) => !(hit.kind === "marker" && id === hit.id && isAlreadySelected));
          setMultiSelection({ shapeIds: normalizedShapeIds, markerIds: normalizedMarkerIds });

          if (isAlreadySelected) {
            const fallbackShapeId = normalizedShapeIds[normalizedShapeIds.length - 1] ?? null;
            const fallbackMarkerId = normalizedMarkerIds[normalizedMarkerIds.length - 1] ?? null;
            if (fallbackShapeId) setSelection({ kind: "shape", id: fallbackShapeId });
            else if (fallbackMarkerId) setSelection({ kind: "marker", id: fallbackMarkerId });
            else setSelection(null);
            setStatus("複数選択を更新しました。");
          } else {
            setSelection(hit);
            setStatus("複数選択に追加しました。");
          }
        }
        return;
      }

      const hasMultiSelection =
        multiSelection.shapeIds.length + multiSelection.markerIds.length > 0;
      const hitIsInMultiSelection =
        !!hit && (
          (hit.kind === "shape" && (multiSelection.shapeIds.includes(hit.id) || (selection?.kind === "shape" && selection.id === hit.id))) ||
          (hit.kind === "marker" && (multiSelection.markerIds.includes(hit.id) || (selection?.kind === "marker" && selection.id === hit.id)))
        );

      if (tool === "select" && hit && hasMultiSelection && hitIsInMultiSelection) {
        setSelection(hit);
        const base = hit.kind === "shape"
          ? editableShapes.find((s) => s.id === hit.id) ?? null
          : editableMarkers.find((m) => m.id === hit.id) ?? null;
        const target = hit.kind === "shape"
          ? (base ? shapeToTransformTarget(base as ShapeItem, view.zoom) : null)
          : (base ? markerToTransformTarget(base as MarkerItem, view.zoom) : null);
        if (target) {
          dragModeRef.current = "transform-move";
          dragStartRef.current = { target, point: p };
          setStatus("複数選択を移動中");
        }
        return;
      }

      setSelection(hit);
      setMultiSelection({ shapeIds: [], markerIds: [] });
      if (hit) {
        const base = hit.kind === "shape"
          ? editableShapes.find((s) => s.id === hit.id) ?? null
          : editableMarkers.find((m) => m.id === hit.id) ?? null;
        const target = hit.kind === "shape"
          ? (base ? shapeToTransformTarget(base as ShapeItem, view.zoom) : null)
          : (base ? markerToTransformTarget(base as MarkerItem, view.zoom) : null);
        if (target) {
          if (tool === "select" || canInlineEditSelection) {
            dragModeRef.current = "transform-move";
            dragStartRef.current = { target, point: p };
            if (canInlineEditSelection && tool !== "select") {
              setStatus(hit.kind === "marker" ? "アイコンを移動中" : "シェイプを移動中");
            }
          }
        }
        if (canInlineEditSelection) return;
      } else {
        if (tool === "select") {
          const startRect = normalizeRect(p, p);
          dragModeRef.current = "marquee-select";
          dragStartRef.current = { start: p };
          setMarqueeRect(startRect);
          setStatus("ドラッグ選択中");
          return;
        }
      }
      if (tool === "select" || (canInlineEditSelection && !!hit)) return;
    }

    if (tool === "marker") {
      const next: MarkerItem = {
        id: uid("marker"),
        routeId: activeRoute.id,
        kind: activeMarkerKind,
        x: p.x,
        y: p.y,
        rotation: 0,
        scale: 3,
        text: activeMarkerKind === "text" ? "TEXT" : undefined,
      };
      // タッチ操作はピンチ/2本指移動との誤配置を防ぐため pointerUp まで保留する
      if (e.pointerType === "touch") {
        pendingMarkerRef.current = next;
        return;
      }
      setMarkers((prev) => [...prev, next]);
      setSelection({ kind: "marker", id: next.id });
      setMultiSelection({ shapeIds: [], markerIds: [] });
      setStatus("アイコンを配置しました。");
      return;
    }

    if (tool === "circle") {
      setDraftShape({ type: "circle", center: p, radius: 1 });
      dragModeRef.current = "new-circle";
      dragStartRef.current = { center: p };
      return;
    }

    if (tool === "rect") {
      setDraftShape({ type: "rect", x: p.x, y: p.y, width: 1, height: 1 });
      dragModeRef.current = "new-rect";
      dragStartRef.current = { start: p };
      return;
    }

    if (tool === "polygon") {
      if (polygonDraftPoints.length > 0 && pointDistance(polygonDraftPoints[0], p) < 14 / view.zoom && polygonDraftPoints.length >= 3) {
        finalizePolygon();
        return;
      }
      setPolygonDraftPoints((prev) => [...prev, p]);
      setStatus(`多角形頂点追加: ${polygonDraftPoints.length + 1}点`);
      return;
    }

    if (tool === "detect") {
      const currentDraft = detectDraftRef.current;
      const currentSamples = detectSamplePointsRef.current;
      const continuePad = Math.max(42, 72 / Math.max(view.zoom, 0.001));
      const removeRadius = Math.max(16, 30 / Math.max(view.zoom, 0.001));
      const shouldContinue =
        !!currentDraft &&
        currentSamples.length > 0 &&
        pointNearBounds(p, currentDraft.bounds, continuePad);

      if (e.altKey && currentSamples.length > 0) {
        const next = removeNearbySamplePoints(currentSamples, p, removeRadius);
        detectSamplePointsRef.current = next;
        setDetectSamplePoints(next);
        if (next.length > 0) {
          runDetect(p, next);
          setStatus("Altドラッグで検出点を減らしました。");
        } else {
          detectDraftRef.current = null;
          setDetectDraft(null);
          setStatus("検出点がなくなったのでプレビューをクリアしました。");
        }
      } else if (shouldContinue) {
        const next = [...currentSamples, p];
        detectSamplePointsRef.current = next;
        setDetectSamplePoints(next);
        runDetect(p, next);
        setStatus("自動検出を続きから再開しました。");
      } else {
        setDetectPointEditMode("add");
        setDetectHudAnchor(null);
        detectSamplePointsRef.current = [p];
        setDetectSamplePoints([p]);
        runDetect(p, [p]);
        setStatus("自動検出を新しく開始しました。");
      }

      if (detectDragMode) {
        detectStampLastRef.current = p;
        dragModeRef.current = "detect-drag";
        dragStartRef.current = { detectDrag: true, startPoint: p, continued: shouldContinue, removeMode: !!e.altKey };
      }
      return;
    }
  }, [activeMarkerKind, activeRoute.id, detectAltRemoveOverride, detectDragMode, detectPointEditMode, draftShape, editDetectSamplePoints, editableMarkers, editableShapes, finalizePolygon, hitTest, imageState, isSpacePanning, markViewInteracting, minZoom, multiSelection.markerIds, multiSelection.shapeIds, polygonDraftPoints, resetToolDraftsForViewGesture, runDetect, scheduleViewUpdate, selectedMarker, selectedShape, selectedTarget, selection, tool, view, viewMode]);

  const onStagePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode === "sheet") return;
    const stage = stageRef.current;
    if (!stage) return;

    if (e.pointerType === "touch" && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    }

    if (dragModeRef.current === "touch-gesture" && touchGestureRef.current) {
      const pts = Array.from(touchPointersRef.current.values()).slice(0, 2);
      if (pts.length < 2) return;
      const rect = stageClientRectRef.current ?? stage.getBoundingClientRect();
      const centerX = (pts[0].clientX + pts[1].clientX) * 0.5 - rect.left;
      const centerY = (pts[0].clientY + pts[1].clientY) * 0.5 - rect.top;
      const distance = Math.max(1, Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY));
      const gesture = touchGestureRef.current;
      const nextZoom = clamp(gesture.startZoom * (distance / gesture.startDistance), minZoom, 8);
      markViewInteracting();
      scheduleViewUpdate({
        zoom: nextZoom,
        offsetX: centerX - gesture.anchorWorldX * nextZoom,
        offsetY: centerY - gesture.anchorWorldY * nextZoom,
      });
      return;
    }

    if (dragModeRef.current === "view" && dragStartRef.current) {
      const ds = dragStartRef.current;
      markViewInteracting();
      scheduleViewUpdate((prev) => ({
        ...prev,
        offsetX: ds.offsetX + (e.clientX - ds.x),
        offsetY: ds.offsetY + (e.clientY - ds.y),
      }));
      return;
    }

    if (dragModeRef.current === "zoom" && dragStartRef.current) {
      const ds = dragStartRef.current;
      const dy = e.clientY - ds.y;
      const factor = Math.exp(-dy * 0.01);
      const nextZoom = clamp(ds.zoom * factor, minZoom, 8);
      markViewInteracting();
      scheduleViewUpdate((prev) => zoomAroundScreenPoint(prev, nextZoom, ds.anchorX, ds.anchorY));
      return;
    }

    const p = stagePointFromClient(e.clientX, e.clientY, stage, view, imageState, stageClientRectRef.current ?? undefined);
    if (!p) return;
    setHoverImagePoint(p);

    if (dragModeRef.current === "marquee-select" && dragStartRef.current?.start) {
      const start = dragStartRef.current.start as Point;
      setMarqueeRect(normalizeRect(start, p));
      return;
    }

    if (dragModeRef.current === "detect-drag" && dragStartRef.current?.detectDrag) {
      const last = detectStampLastRef.current;
      const spacing = 18 / Math.max(view.zoom, 0.001);
      if (!last || pointDistance(last, p) >= spacing) {
        detectStampLastRef.current = p;
        const base = detectSamplePointsRef.current;
        const removeMode = !!dragStartRef.current.removeMode;
        if (removeMode) {
          const removeRadius = Math.max(16, 30 / Math.max(view.zoom, 0.001));
          const next = removeNearbySamplePoints(base, p, removeRadius);
          detectSamplePointsRef.current = next;
          setDetectSamplePoints(next);
          if (next.length > 0) {
            runDetect(p, next);
          } else {
            detectDraftRef.current = null;
            setDetectDraft(null);
          }
        } else {
          const next = [...base, p];
          detectSamplePointsRef.current = next;
          setDetectSamplePoints(next);
          runDetect(p, next);
        }
      }
      return;
    }

    if (dragModeRef.current === "shape-offset" && dragStartRef.current && selection?.kind === "shape") {
      const ds = dragStartRef.current;
      const center = ds.center as Point;
      const startDistance = ds.startDistance as number;
      const currentDistance = Math.max(1, pointDistance(center, p));
      const base = ds.shape as ShapeItem;
      const delta = currentDistance - startDistance;
      const nextOffset = Number(((ds.startOffset as number) + delta).toFixed(2));
      setShapes((prev) =>
        prev.map((shape) => (shape.id === selection.id ? setShapeLineOffset(shape, nextOffset) : shape))
      );
      return;
    }

    if (dragModeRef.current === "marker" && selection?.kind === "marker") {
      setMarkers((prev) =>
        prev.map((marker) => (marker.id === selection.id ? { ...marker, x: p.x, y: p.y } : marker))
      );
      dragStartRef.current = { point: p };
      return;
    }

    if (dragModeRef.current === "marker-rotate" && dragStartRef.current && selection?.kind === "marker") {
      const ds = dragStartRef.current;
      const center = ds.center as Point;
      const startAngle = ds.startAngle as number;
      const currentAngle = Math.atan2(p.y - center.y, p.x - center.x);
      const delta = currentAngle - startAngle;
      const base = ds.marker as MarkerItem;
      const nextRotation = base.rotation + (delta * 180) / Math.PI;
      setMarkers((prev) =>
        prev.map((marker) => (marker.id === selection.id ? { ...base, rotation: nextRotation } : marker))
      );
      return;
    }

    if (dragModeRef.current === "marker-scale" && dragStartRef.current && selection?.kind === "marker") {
      const ds = dragStartRef.current;
      const center = ds.center as Point;
      const startDistance = ds.startDistance as number;
      const currentDistance = Math.max(1, pointDistance(center, p));
      const ratio = currentDistance / startDistance;
      const base = ds.marker as MarkerItem;
      const nextScale = Math.max(0.45, base.scale * ratio);
      setMarkers((prev) =>
        prev.map((marker) => (marker.id === selection.id ? { ...base, scale: nextScale } : marker))
      );
      return;
    }

    if (dragModeRef.current === "new-circle" && dragStartRef.current) {
      const center = dragStartRef.current.center as Point;
      setDraftShape({ type: "circle", center, radius: pointDistance(center, p) });
      return;
    }

    if (dragModeRef.current === "new-rect" && dragStartRef.current) {
      const start = dragStartRef.current.start as Point;
      setDraftShape({
        type: "rect",
        x: Math.min(start.x, p.x),
        y: Math.min(start.y, p.y),
        width: Math.abs(p.x - start.x),
        height: Math.abs(p.y - start.y),
      });
      return;
    }

    if (dragModeRef.current === "transform-rotate" && dragStartRef.current && selection) {
      const ds = dragStartRef.current;
      const target = ds.target as TransformTarget;
      const center = ds.center as Point;
      const startAngle = ds.startAngle as number;
      const currentAngle = Math.atan2(p.y - center.y, p.x - center.x);
      const delta = currentAngle - startAngle;
      applyTargetRotate(target, selection.id, ds.base, delta, setShapes, setMarkers);
      return;
    }

    if (dragModeRef.current === "transform-scale" && dragStartRef.current && selection) {
      const ds = dragStartRef.current;
      const target = ds.target as TransformTarget;
      const center = ds.center as Point;
      const startDistance = ds.startDistance as number;
      const currentDistance = Math.max(1, pointDistance(center, p));
      const ratio = currentDistance / startDistance;
      applyTargetScale(target, selection.id, ds.base, ratio, setShapes, setMarkers);
      return;
    }

    if (dragModeRef.current === "transform-move" && dragStartRef.current && selection) {
      const prevPoint = dragStartRef.current.point as Point;
      const dx = p.x - prevPoint.x;
      const dy = p.y - prevPoint.y;
      const target =
        (dragStartRef.current.target as TransformTarget) ??
        (selection.kind === "shape" && selectedShape
          ? shapeToTransformTarget(selectedShape, view.zoom)
          : selectedMarker
            ? markerToTransformTarget(selectedMarker, view.zoom)
            : null);
      if (target) {
        const multiShapeIds = new Set(multiSelection.shapeIds);
        const multiMarkerIds = new Set(multiSelection.markerIds);
        if (selection.kind === "shape") multiShapeIds.add(selection.id);
        if (selection.kind === "marker") multiMarkerIds.add(selection.id);

        const hasMultiMove = multiShapeIds.size + multiMarkerIds.size > 1;

        if (hasMultiMove) {
          if (multiShapeIds.size) {
            setShapes((prev) =>
              prev.map((shape) => (
                multiShapeIds.has(shape.id) ? translateShape(shape, dx, dy) : shape
              ))
            );
          }
          if (multiMarkerIds.size) {
            setMarkers((prev) =>
              prev.map((marker) => (
                multiMarkerIds.has(marker.id)
                  ? { ...marker, x: marker.x + dx, y: marker.y + dy }
                  : marker
              ))
            );
          }
        } else {
          applyTargetTranslate(target, selection.id, dx, dy, setShapes, setMarkers);
        }
        dragStartRef.current = { ...dragStartRef.current, point: p };
      }
      return;
    }
  }, [detectDragMode, imageState, multiSelection, runDetect, selection, selectedMarker, selectedShape, tool, view, viewMode]);

  const onStagePointerUp = useCallback((e?: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode === "sheet") return;

    if (e?.pointerType === "touch") {
      touchPointersRef.current.delete(e.pointerId);
      try {
        stageRef.current?.releasePointerCapture?.(e.pointerId);
      } catch {}
      if (dragModeRef.current === "touch-gesture") {
        if (touchPointersRef.current.size < 2) {
          touchGestureRef.current = null;
          dragModeRef.current = null;
          dragStartRef.current = null;
          setMarqueeRect(null);
          setStatus("画面操作完了");
          releaseViewInteractingSoon();
        }
        return;
      }
    }

    // タッチで保留していたマーカーを確定（ジェスチャーが発生しなかった場合のみ）
    if (pendingMarkerRef.current) {
      const pending = pendingMarkerRef.current;
      pendingMarkerRef.current = null;
      setMarkers((prev) => [...prev, pending]);
      setSelection({ kind: "marker", id: pending.id });
      setMultiSelection({ shapeIds: [], markerIds: [] });
      setStatus("アイコンを配置しました。");
    }

    if (draftShape?.type === "circle") {
      if (draftShape.radius >= 4) {
        addShape({
          shapeType: "circle",
              center: draftShape.center,
          radius: draftShape.radius,
          bounds: {
            minX: draftShape.center.x - draftShape.radius,
            minY: draftShape.center.y - draftShape.radius,
            maxX: draftShape.center.x + draftShape.radius,
            maxY: draftShape.center.y + draftShape.radius,
            width: draftShape.radius * 2,
            height: draftShape.radius * 2,
          },
          rotation: 0,
          tags: createDefaultTags(),
        });
      }
      setDraftShape(null);
    }

    if (draftShape?.type === "rect") {
      if (draftShape.width >= 4 && draftShape.height >= 4) {
        addShape({
          shapeType: "rect",
              rect: { x: draftShape.x, y: draftShape.y, width: draftShape.width, height: draftShape.height },
          bounds: {
            minX: draftShape.x,
            minY: draftShape.y,
            maxX: draftShape.x + draftShape.width,
            maxY: draftShape.y + draftShape.height,
            width: draftShape.width,
            height: draftShape.height,
          },
          rotation: 0,
          tags: createDefaultTags(),
        });
      }
      setDraftShape(null);
    }

    const endedMode = dragModeRef.current;
    if (endedMode === "marquee-select" && marqueeRect) {
      const picked = marqueeRect.width >= 4 || marqueeRect.height >= 4
        ? pickSelectionsFromRect(marqueeRect)
        : { primary: null, multi: { shapeIds: [], markerIds: [] } };
      setSelection(picked.primary);
      setMultiSelection(picked.multi);
      setMarqueeRect(null);
      const totalSelected = picked.multi.shapeIds.length + picked.multi.markerIds.length;
      if (picked.primary && totalSelected > 1) {
        setStatus(`ドラッグ選択で${totalSelected}件を選択しました。`);
      } else if (picked.primary) {
        setStatus(picked.primary.kind === "marker" ? "ドラッグ選択でアイコンを選択しました。" : "ドラッグ選択でシェイプを選択しました。");
      } else {
        setStatus("ドラッグ選択内に対象がありませんでした。");
      }
    } else {
      setMarqueeRect(null);
    }
    dragModeRef.current = null;
    dragStartRef.current = null;
    detectStampLastRef.current = null;
    stageClientRectRef.current = null;
    if (endedMode === "view" || endedMode === "zoom") releaseViewInteractingSoon();
    if (endedMode !== "marquee-select") {
      setStatus(endedMode === "detect-drag" ? "検出ポイント編集を終了" : "操作完了");
    }
  }, [addShape, draftShape, marqueeRect, pickSelectionsFromRect, releaseViewInteractingSoon, viewMode]);

  const onStageDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (viewMode === "sheet") return;
    const stage = stageRef.current;
    if (!stage) return;
    const p = stagePointFromClient(e.clientX, e.clientY, stage, view, imageState, stageClientRectRef.current ?? undefined);
    if (!p) return;

    const hit = hitTest(p);
    if (hit?.kind !== "marker") return;
    const marker = editableMarkers.find((m) => m.id === hit.id) ?? null;
    if (!marker || marker.kind !== "text") return;

    e.preventDefault();
    e.stopPropagation();
    startInlineTextEdit(marker);
  }, [editableMarkers, hitTest, imageState, startInlineTextEdit, view, viewMode]);


  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let wheelEndTimer: number | null = null;

    const handleWheel = (e: WheelEvent) => {
      if (viewMode === "sheet") return;
      e.preventDefault();
      markViewInteracting();
      const rect = stageClientRectRef.current ?? stage.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      scheduleViewUpdate((prev) => {
        const nextZoom = clamp(prev.zoom * factor, minZoom, 8);
        return zoomAroundScreenPoint(prev, nextZoom, mx, my);
      });

      if (wheelEndTimer != null) window.clearTimeout(wheelEndTimer);
      wheelEndTimer = window.setTimeout(() => {
        wheelEndTimer = null;
        releaseViewInteractingSoon(0);
      }, 90);
    };

    stage.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      if (wheelEndTimer != null) window.clearTimeout(wheelEndTimer);
      stage.removeEventListener("wheel", handleWheel);
    };
  }, [imageState.width, markViewInteracting, minZoom, releaseViewInteractingSoon, scheduleViewUpdate, viewMode]);

  const deleteSelected = useCallback(() => {
    if (!selection?.id) return;
    setShapes((prev) => prev.filter((s) => s.id !== selection.id).map((s, i) => ({ ...s, index: i + 1 })));
    setSelection(null);
    setStatus("選択シェイプを削除しました。");
  }, [selection]);

  const cancelPolygon = useCallback(() => {
    setPolygonDraftPoints([]);
    setStatus("多角形作成をキャンセルしました。");
  }, []);

  const resetView = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    const fitW = rect?.width ? Math.max(320, Math.round(rect.width)) : stageSize.width;
    const fitH = rect?.height ? Math.max(320, Math.round(rect.height)) : stageSize.height;
    setView(fitView(stageCanvasSize.width, stageCanvasSize.height, fitW, fitH));
  }, [stageCanvasSize.height, stageCanvasSize.width, stageSize.height, stageSize.width]);

  const retDetectSelected = useCallback(() => {
    if (!selectedShape?.seed) {
      setStatus("このシェイプは自動検出由来ではありません。");
      return;
    }
    runDetect(selectedShape.seed);
  }, [runDetect, selectedShape]);

  const worldTransform = useMemo(
    () => `translate(${view.offsetX}px, ${view.offsetY}px) scale(${view.zoom})`,
    [view.offsetX, view.offsetY, view.zoom]
  );

  const interactionLightMode = isViewInteracting;
  const effectiveShowLabels = showLabels && !interactionLightMode;
  const effectiveSelectionUiVisible = !interactionLightMode;
  const effectiveRouteMaskEnabled = routeMaskEnabled && !interactionLightMode;
  const interactionUltraLight = interactionLightMode;
  const currentStageImageSrc = interactionLightMode
    ? (imageState.lowResDisplaySrc || imageState.interactionDisplaySrc || imageState.displaySrc || imageState.src)
    : (imageState.displaySrc || imageState.src);

  const stageImageStyle = useMemo<React.CSSProperties>(() => ({
    position: "absolute",
    left: 0,
    top: 0,
    width: imageState.width,
    height: imageState.height,
    objectFit: "fill",
    userSelect: "none",
    pointerEvents: "none",
    display: "block",
    opacity: interactionUltraLight ? 1 : 1 - wallFade,
    filter: interactionLightMode ? "none" : `grayscale(${Math.min(1, wallGray + (routeMaskEnabled ? routeMaskStrength * 0.55 : 0))}) brightness(${1 + wallFade * 0.45}) contrast(${1 - wallFade * 0.18})`,
  }), [imageState.height, imageState.width, interactionLightMode, interactionUltraLight, routeMaskEnabled, routeMaskStrength, wallFade, wallGray]);

  const detectHudStyle = useMemo<React.CSSProperties | null>(() => {
    if (!detectHudAnchor) return null;
    const x = detectHudAnchor.x * view.zoom + view.offsetX - 2;
    const y = detectHudAnchor.y * view.zoom + view.offsetY + 30;
    return {
      position: "absolute",
      left: x,
      top: y,
      transform: "translate(0, -100%)",
      zIndex: 20,
      pointerEvents: "auto",
    };
  }, [detectHudAnchor, view.offsetX, view.offsetY, view.zoom]);

  return (
    <div style={isMobileLayout ? styles.appCompact : isTabletLayout ? styles.appTablet : (compactRightOpen ? styles.app : styles.appRightClosed)}>
      {((isMobileLayout && (compactLeftOpen || compactRightOpen)) || (isTabletLayout && compactRightOpen)) ? (
        <div
          style={styles.compactBackdrop}
          onClick={() => {
            setCompactLeftOpen(false);
            setCompactRightOpen(false);
          }}
        />
      ) : null}

      <aside
        style={{
          ...styles.left,
          ...(isMobileLayout ? styles.compactPanel : {}),
          ...(isMobileLayout ? styles.compactLeftPanel : {}),
          ...(isMobileLayout ? (compactLeftOpen ? styles.compactPanelOpen : { ...styles.compactPanelClosed, transform: "translateX(-18px)" }) : {}),
          ...(isTabletLayout ? styles.tabletLeft : {}),
        }}
      >
        {!isPhoneLayout ? (
          <>
            <img src="/title.svg" alt="title" style={styles.titleImage} />
            <div style={styles.versionText}>v{APP_VERSION}</div>
          </>
        ) : null}


        <Section title="表示モード">
          <div style={styles.row}>
            <button style={viewMode === "editor" ? styles.buttonActive : styles.button} onClick={() => setViewMode("editor")}>Editor</button>
            {isPreviewUnlockAuthed ? (
              <button style={viewMode === "sheet" ? styles.buttonActive : styles.button} onClick={() => setViewMode("sheet")}>シート</button>
            ) : null}
          </div>
          <div style={styles.helpMini}>
            V 選択 / H 移動 / C 〇 / R □ / P 多角形 / D 自動検出 / M アイコン / Enter確定 / Esc破棄 / Shiftドラッグ移動 / Shift+Altドラッグズーム
          </div>
        </Section>

        <Section title="画像">
          <div style={styles.row}>
            <button style={styles.button} onClick={() => fileInputRef.current?.click()}>壁写真を開く</button>
            <button style={styles.button} onClick={resetView}>表示リセット</button>
          </div>
          <div style={styles.smallText}>
            {imageState.name ? `読込画像: ${imageState.name}` : "まだ画像が読み込まれていません"}
          </div>
        </Section>


        <Section title="ルート">
          <div style={styles.row}>
            <button
              style={previewRouteLimitReached ? styles.button : styles.buttonActive}
              onClick={addRoute}
              disabled={previewRouteLimitReached}
              title={previewRouteLimitReached ? "プレビュー版では2ルートまでです" : "ルート追加"}
            >
              ＋ ルート追加
            </button>
            <button style={routes.length <= 1 ? styles.button : styles.dangerBtn} onClick={deleteActiveRoute}>削除</button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {routes.map((route, idx) => {
              const gradeColor = getGradeColor(routeInfoConfig.gradeOptions, route.grade);
              const isActive = route.id === activeRouteId;
              const isOpen = openRouteCardId === route.id;
              const isEditingActive = isActive && rightPanelMode === "edit";
              return (
                <div
                  key={route.id}
                  style={{
                    ...styles.collapsibleCardShell,
                    borderColor: isActive ? route.color : `${route.color}44`,
                    boxShadow: isEditingActive
                      ? `0 0 0 3px ${route.color}77, 0 10px 24px ${route.color}18`
                      : isActive
                        ? `0 0 0 3px ${route.color}55`
                        : `0 0 0 1px ${route.color}22`,
                    background: isEditingActive ? `${route.color}10` : isActive ? `${route.color}08` : "#ffffff",
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    handleRouteCardPrimaryTap(route.id);
                  }}
                >
                  <div style={styles.routeCardBarButton}>
                    <div style={styles.collapsibleCardBarTitle}>
                      <span style={{ ...styles.collapsibleCardKnob, background: gradeColor }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: FONT_HEAD, fontWeight: 900, color: INK_HEAD, lineHeight: 1.15, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {route.title || `LD ${idx + 1}`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      style={styles.routeCardToggle}
                      onClick={(e) => {
                        e.stopPropagation();
                        routeCardTapRef.current = null;
                        setActiveRouteId(route.id);
                        setOpenRouteCardId((prev) => (prev === route.id ? null : route.id));
                      }}
                      aria-label={isOpen ? "ルートカードを閉じる" : "ルートカードを開く"}
                    >
                      <span style={{ ...styles.collapsibleChevron, marginLeft: 0, minWidth: 0 }}>{isOpen ? "−" : "＋"}</span>
                    </button>
                  </div>

                  <div style={styles.routeCardSummary}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={styles.routeMetaText}>{routeMetaPrimary(route) || "-"}</div>
                      <div style={styles.routeMetaText}>{routeMetaSecondary(route) || "-"}</div>
                    </div>
                    <label
                      style={{ display: "inline-flex", alignItems: "center", gap: 4, flex: "0 0 auto", cursor: "pointer" }}
                      onClick={(e) => e.stopPropagation()}
                      title={route.isVisible ? "表示中" : "非表示"}
                    >
                      <input
                        type="checkbox"
                        checked={route.isVisible}
                        onChange={(e) => {
                          e.stopPropagation();
                          setRoutes((prev) => prev.map((r) => (r.id === route.id ? { ...r, isVisible: e.target.checked } : r)));
                        }}
                        onClick={(e) => e.stopPropagation()}
                        style={{ marginTop: 0 }}
                      />
                    </label>
                  </div>

                  {isOpen ? (
                    <div style={styles.routeCardBody} onClick={(e) => e.stopPropagation()}>
                      <Field label="課題名">
                        <input style={styles.input} value={route.title} onChange={(e) => updateRouteById(route.id, { title: e.target.value })} />
                      </Field>
                      <Field label="グレード">
                        <div style={styles.gradeRow}>
                          <select
                            style={{ ...styles.input, marginBottom: 0 }}
                            value={route.grade}
                            onChange={(e) => updateRouteById(route.id, { grade: e.target.value })}
                          >
                            {gradeLabelOptions.map((grade) => (
                              <option key={grade} value={grade}>{grade}</option>
                            ))}
                          </select>
                          <div style={styles.routeColorInline} title={`グレードカラー: ${getGradeColor(routeInfoConfig.gradeOptions, route.grade)}`}>
                            <span style={{ ...styles.dot, background: getGradeColor(routeInfoConfig.gradeOptions, route.grade), width: 22, height: 22, marginTop: 0, boxShadow: "0 1px 4px rgba(47,59,64,0.14)" }} />
                          </div>
                        </div>
                      </Field>
                      <Field label="エリア">
                        <select style={styles.input} value={route.area} onChange={(e) => updateRouteById(route.id, { area: e.target.value })}>
                          {areaOptions.map((area) => (
                            <option key={area} value={area}>{area}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="製作者">
                        <input style={styles.input} value={route.setter} onChange={(e) => updateRouteById(route.id, { setter: e.target.value })} />
                      </Field>
                      <Field label="足ルール">
                        <select style={styles.input} value={route.footRule} onChange={(e) => updateRouteById(route.id, { footRule: e.target.value as FootRule })}>
                          <option value="限定">限定</option>
                          <option value="自由">自由</option>
                        </select>
                      </Field>
                      <Field label="作成日">
                        <div style={styles.dateInputWrap}>
                          <input
                            type="date"
                            style={styles.dateInput}
                            value={route.createdAt}
                            onChange={(e) => updateRouteById(route.id, { createdAt: e.target.value })}
                          />
                        </div>
                      </Field>
                      <Field label="シェイプカラー">
                        <div style={styles.colorGrid}>
                          {SHAPE_COLORS.map((color) => (
                            <button
                              key={color}
                              style={{ ...styles.swatch, background: color, outline: route.color === color && !route.useCustomColor ? "3px solid #f472b6" : "1px solid rgba(255,255,255,0.12)" }}
                              onClick={() => updateRouteById(route.id, { color, useCustomColor: false })}
                              title={color}
                            />
                          ))}
                          <label
                            style={{
                              ...styles.swatch,
                              display: "block",
                              position: "relative",
                              background: "conic-gradient(from 180deg, #ff4d6d, #ffbe0b, #80ed99, #00bbf9, #9b5de5, #ff4d6d)",
                              outline: route.useCustomColor ? "3px solid #f472b6" : "1px solid rgba(255,255,255,0.12)",
                              overflow: "hidden",
                              cursor: "pointer",
                            }}
                            title="カスタムカラー"
                          >
                            <input
                              type="color"
                              value={route.color}
                              onChange={(e) => updateRouteById(route.id, { color: e.target.value, useCustomColor: true })}
                              style={styles.hiddenColorInput}
                            />
                            <span
                              style={{
                                position: "absolute",
                                inset: "28%",
                                borderRadius: 999,
                                background: route.useCustomColor ? route.color : "rgba(255,255,255,0.92)",
                                border: "2px solid rgba(255,255,255,0.98)",
                                boxSizing: "border-box",
                              }}
                            />
                          </label>
                        </div>
                      </Field>
                      <Field label="コメント">
                        <textarea style={{ ...styles.input, minHeight: 90, resize: "vertical" }} value={route.comment} onChange={(e) => updateRouteById(route.id, { comment: e.target.value })} />
                      </Field>

                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div style={styles.smallText}>閉じた状態は一覧、開くとそのルートの情報を直接編集できます。表示は visible のルートのみです。スマホ / タブレットではカードをダブルタップでも開閉できます。</div>
        </Section>

        <div style={{ marginTop: 10, marginBottom: 14 }}>
          <button
            type="button"
            style={styles.gradeAreaSettingsButton}
            onClick={() => {
              const nextMode = rightPanelMode === "routeInfoSettings" ? "edit" : "routeInfoSettings";
              setRightPanelMode(nextMode);
              setCompactRightOpen(nextMode === "routeInfoSettings");
            }}
            aria-pressed={rightPanelMode === "routeInfoSettings"}
          >
            <div style={styles.collapsibleCardBarTitle}>
              <span style={styles.collapsibleCardKnob} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: FONT_HEAD, fontWeight: 900, color: INK_HEAD, lineHeight: 1.15 }}>
                  グレードエリア設定
                </div>
              </div>
            </div>
            <span style={styles.collapsibleChevron}>{rightPanelMode === "routeInfoSettings" ? "−" : "＋"}</span>
          </button>
          <div style={{ ...styles.smallText, marginTop: 8, marginBottom: 0, fontWeight: 700, color: INK_HEAD }}>
            ここではグレードとエリアの設定を編集します。
          </div>
        </div>

        <Section title="表示調整">
          <Field label={`シェイプ線幅: ${shapeStrokeWidth.toFixed(2)}`}>
            <input
              type="range"
              min={1}
              max={20}
              step={0.05}
              value={shapeStrokeWidth}
              onChange={(e) => setShapeStrokeWidth(Number(e.target.value))}
              style={{ width: "100%", accentColor: UNR_BLUE }}
            />
          </Field>
          <div style={styles.smallText}>すべてのシェイプ線幅を一括変更します。</div>
        </Section>

        {isPreviewUnlockAuthed ? (
          <>
            <Section title="ルートマスク">
              <label style={styles.check}>
                <input type="checkbox" checked={routeMaskEnabled} onChange={(e) => setRouteMaskEnabled(e.target.checked)} />
                アクティブルート周辺だけ見せる
              </label>
              {routeMaskEnabled ? (
                <>
                  <Field label={`マスク余白: ${routeMaskPadding.toFixed(0)}`}>
                    <input
                      type="range"
                      min={0}
                      max={160}
                      step={1}
                      value={routeMaskPadding}
                      onChange={(e) => setRouteMaskPadding(Number(e.target.value))}
                      style={{ width: "100%" }}
                    />
                  </Field>
                  <Field label={`マスク濃さ: ${(routeMaskStrength * 100).toFixed(0)}%`}>
                    <input
                      type="range"
                      min={0}
                      max={0.9}
                      step={0.01}
                      value={routeMaskStrength}
                      onChange={(e) => setRouteMaskStrength(Number(e.target.value))}
                      style={{ width: "100%" }}
                    />
                  </Field>
                </>
              ) : null}
              <div style={styles.smallText}>周囲を暗く＋白黒にして、表示中ルート周辺だけ見やすくします。</div>
            </Section>

            <Section title="保存 / 書き出し">
              <div style={styles.row}>
                <button style={styles.button} onClick={saveLocal}>ブラウザ保存</button>
                <button style={styles.button} onClick={loadLocal}>保存読込</button>
              </div>
              <div style={styles.row}>
                <button style={styles.button} onClick={exportJson}>JSON書き出し</button>
                <button style={styles.buttonActive} onClick={exportPng}>PNG書き出し</button>
              </div>
            </Section>
          </>
        ) : null}

        <Section title="管理用ロック">
          <div style={styles.row}>
            <button
              type="button"
              style={isPreviewUnlockAuthed ? styles.buttonActive : styles.button}
              onClick={togglePreviewUnlockLock}
              title={isPreviewUnlockAuthed ? "管理用ロックを再度有効にする" : "管理用ロックを解除する"}
              aria-label={isPreviewUnlockAuthed ? "管理用ロックを再度有効にする" : "管理用ロックを解除する"}
            >
              <Lock size={16} strokeWidth={2.1} />
              <span>{isPreviewUnlockAuthed ? "Unlock" : "Lock"}</span>
            </button>
          </div>
          <div style={styles.smallText}>
            {isPreviewUnlockAuthed ? "管理用機能が表示されています。" : "プレビュー版では一部の管理用機能を非表示にしています。"}
          </div>
        </Section>
      </aside>

      <main style={{ ...styles.center, ...(isMobileLayout ? styles.centerMobile : {}) }}>
        <div style={{ ...styles.toolbarCompact, ...(isCompactLayout ? styles.toolbarCompactStacked : {}), ...(isPhoneLayout ? styles.toolbarCompactPhone : {}) }}>
          <div style={{ ...styles.toolbarCompactTitleWrap, ...(isPhoneLayout ? styles.toolbarCompactTitleWrapPhone : {}) }}>
            {isPhoneLayout ? <img src="/title.svg" alt="UN ROCHER" style={styles.compactMobileLogo} /> : null}
            <div style={styles.toolbarCompactTitleWrapText}>
              <div style={styles.toolbarCompactTitle}>
                {viewMode === "editor" ? "Problem Editor" : "Problem Sheet Preview"}
              </div>
              <div style={styles.toolbarCompactVersion}>v{APP_VERSION}</div>
            </div>
            {isPhoneLayout ? (
              <button
                style={{
                  ...(mobileProblemEditorSectionOpen ? styles.compactHeaderToggleButtonActive : styles.compactHeaderToggleButton),
                  marginLeft: "auto",
                }}
                onClick={() => setMobileProblemEditorSectionOpen((prev) => !prev)}
                aria-label={mobileProblemEditorSectionOpen ? "Problem Editor セクションを閉じる" : "Problem Editor セクションを開く"}
                title={mobileProblemEditorSectionOpen ? "閉じる" : "開く"}
              >
                <span style={styles.compactHeaderToggleButtonSymbol}>{mobileProblemEditorSectionOpen ? "−" : "＋"}</span>
              </button>
            ) : !isCompactLayout ? (
              <>
                <button
                  style={compactRightOpen ? styles.compactHeaderButtonActive : styles.compactHeaderButton}
                  onClick={() => {
                    const nextOpen = !compactRightOpen;
                    setCompactRightOpen(nextOpen);
                    setRightPanelMode("edit");
                  }}
                  aria-label="Edit"
                  title="Edit"
                >
                  <PanelRight size={16} strokeWidth={2.1} />
                  <span style={styles.compactHeaderButtonLabel}>{compactRightOpen ? "Edit Close" : "Edit Open"}</span>
                </button>
              </>
            ) : null}
          </div>
          {(!isPhoneLayout || mobileProblemEditorSectionOpen) ? (
            <>
              {isCompactLayout ? (
                <div style={{ ...styles.compactHeaderActions, justifyContent: "flex-start", ...(isCompactLayout ? styles.compactHeaderActionsStacked : {}) }}>
                  {isMobileLayout ? (
                    <button
                      style={compactLeftOpen ? styles.compactHeaderButtonActive : styles.compactHeaderButton}
                      onClick={() => {
                        setCompactLeftOpen((prev) => !prev);
                        setCompactRightOpen(false);
                      }}
                      aria-label="Menu & Settings"
                      title="Menu & Settings"
                    >
                      <PanelLeft size={16} strokeWidth={2.1} />
                      <span style={styles.compactHeaderButtonLabel}>Menu &amp; Settings</span>
                    </button>
                  ) : null}
                  <button
                    style={compactRightOpen ? styles.compactHeaderButtonActive : styles.compactHeaderButton}
                    onClick={() => {
                      const nextOpen = !compactRightOpen;
                      setCompactRightOpen(nextOpen);
                      setRightPanelMode("edit");
                      if (isMobileLayout) setCompactLeftOpen(false);
                    }}
                    aria-label="Edit"
                    title="Edit"
                  >
                    <PanelRight size={16} strokeWidth={2.1} />
                    <span style={styles.compactHeaderButtonLabel}>{compactRightOpen ? "Edit Close" : "Edit Open"}</span>
                  </button>
                </div>
              ) : null}
              <div style={{ ...styles.statusCompact, ...(isCompactLayout ? styles.statusCompactStacked : {}) }}>{status}</div>
              {isCompactLayout ? <div style={{ ...styles.statusCompact, ...styles.statusCompactStacked }}>{isTabletLayout ? "タブレット表示: 左パネル常時表示 / 編集は右から開閉" : "スマホ表示: タイトル表示 / 編集は右から開閉"}</div> : null}
            </>
          ) : null}
        </div>
        {helpOpen ? (
          <>
            <div style={styles.helpFloatingBackdrop} onClick={() => setHelpOpen(false)} />
            <div style={styles.helpFloatingCard}>
              <div style={{ fontSize: 13, fontWeight: 900, letterSpacing: "0.08em", textTransform: "uppercase", color: INK_HEAD, marginBottom: 10, fontFamily: FONT_HEAD }}>HELP</div>

              <div style={styles.helpTabs}>
                <button style={helpTab === "basic" ? styles.helpTabActive : styles.helpTab} onClick={() => setHelpTab("basic")}>基本</button>
                <button style={helpTab === "tools" ? styles.helpTabActive : styles.helpTab} onClick={() => setHelpTab("tools")}>ツール</button>
                <button style={helpTab === "route" ? styles.helpTabActive : styles.helpTab} onClick={() => setHelpTab("route")}>ルート情報設定</button>
                <button style={helpTab === "actions" ? styles.helpTabActive : styles.helpTab} onClick={() => setHelpTab("actions")}>操作</button>
                <button style={helpTab === "qa" ? styles.helpTabActive : styles.helpTab} onClick={() => setHelpTab("qa")}>Q&amp;A</button>
              </div>

              {helpTab === "basic" ? (
                <>
                  <div style={styles.helpMini}>
                    ① 壁写真を開く → ② ツールを選ぶ → ③ ホールドを囲う / 記号を置く → ④ 選択して調整
                  </div>
                  <div style={{ ...styles.smallText, lineHeight: 1.7, marginTop: 8 }}>
                    まずは壁写真を開いて、丸・四角・多角形・自動検出でホールドを囲ってみてください。<br />
                    そのあと記号を置いて、選択ツールで位置を整えると全体の流れがつかみやすいです。
                  </div>
                </>
              ) : null}

              {helpTab === "tools" ? (
                <div style={styles.helpToolList}>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><MousePointer2 size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>選択</strong><br />作成済みの要素を選びます。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><RefreshCcw size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>表示リセット</strong><br />画面の表示位置と拡大率を見やすい状態に戻します。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Undo2 size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>UNDO</strong><br />ひとつ前の操作に戻します。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Redo2 size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>REDO</strong><br />戻した操作をやり直します。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Move size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>移動</strong><br />画面を動かします。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><ScanSearch size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>ズーム</strong><br />拡大・縮小します。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Circle size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>丸</strong><br />シンプルな形のホールドを囲うのに向いています。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Square size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>四角</strong><br />ざっくり範囲を取りたい時に向いています。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Pentagon size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>多角形</strong><br />複雑な形を丁寧に囲うのに向いています。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Wand size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>自動検出</strong><br />写真から形を取りやすくします。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Play size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>START</strong><br />スタート位置を示します。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Flag size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>GOAL</strong><br />ゴール位置を示します。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Footprints size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>FOOT</strong><br />足自由や足位置の補助表示に使えます。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><span style={{ fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 12, lineHeight: 1 }}>L</span></span>
                    <div style={styles.helpToolBody}><strong>L</strong><br />左手指定の目印に使います。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><span style={{ fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 12, lineHeight: 1 }}>R</span></span>
                    <div style={styles.helpToolBody}><strong>R</strong><br />右手指定の目印に使います。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><Hand size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>HAND</strong><br />手の指定や注意表示に使えます。</div>
                  </div>
                  <div style={styles.helpToolRow}>
                    <span style={styles.helpToolIcon}><MessageSquareText size={16} strokeWidth={2.1} /></span>
                    <div style={styles.helpToolBody}><strong>TEXT</strong><br />補足やメモを書き込めます。</div>
                  </div>
                </div>
              ) : null}

              {helpTab === "route" ? (
                <div style={{ ...styles.smallText, lineHeight: 1.75 }}>
                  <strong>ルート情報設定</strong><br />
                  課題名、グレード、エリア、製作者、作成日、足ルール、コメントを設定できます。<br /><br />
                  <strong>グレードカラー</strong><br />
                  グレードで設定した色は、ルート表示やシェイプ色にも反映されます。<br /><br />
                  <strong>開き方</strong><br />
                  右インスペクタを開いて、ルート情報設定から確認・編集できます。
                </div>
              ) : null}

              {helpTab === "actions" ? (
                <div style={{ ...styles.smallText, lineHeight: 1.75 }}>
                  <strong>Enter</strong>：確定<br />
                  <strong>Esc</strong>：キャンセル<br />
                  <strong>Shift + ドラッグ</strong>：画面移動<br />
                  <strong>Shift + Alt + ドラッグ</strong>：ズーム<br />
                  <strong>ダブルクリック / ダブルタップ</strong>：テキスト編集<br />
                  <strong>Ctrl / Cmd + Enter</strong>：テキスト確定
                </div>
              ) : null}

              {helpTab === "qa" ? (
                <div style={{ ...styles.smallText, lineHeight: 1.75 }}>
                  <strong>どのツールを使えばいい？</strong><br />
                  単純な形は丸 / 四角、複雑な形は多角形、自動で取りたい時は自動検出がおすすめです。<br /><br />
                  <strong>画面が見づらくなった</strong><br />
                  表示リセットを使ってください。<br /><br />
                  <strong>編集画面が閉じている</strong><br />
                  ヘッダの Edit ボタンで右インスペクタを開けます。<br /><br />
                  <strong>意見や不具合はどこから送れる？</strong><br />
                  左インスペクタ下部の「フィードバック」から送れます。
                  <div style={{ ...styles.row, marginTop: 10 }}>
                    <button
                      style={FEEDBACK_FORM_URL ? styles.buttonSoftGradient : styles.button}
                      onClick={() => openExternalLink(FEEDBACK_FORM_URL)}
                      disabled={!FEEDBACK_FORM_URL}
                    >
                      感想を送る
                    </button>
                    <button
                      style={BUG_REPORT_FORM_URL ? styles.buttonSoftGradient : styles.button}
                      onClick={() => openExternalLink(BUG_REPORT_FORM_URL)}
                      disabled={!BUG_REPORT_FORM_URL}
                    >
                      不具合を報告
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {viewMode === "editor" ? (
          <div style={{ ...styles.quickToolbar, ...(isMobileLayout ? styles.quickToolbarCompact : {}) }}>
            {([
              ["select", "V", "選択", MousePointer2],
              ["view-reset", "", "表示リセット", RefreshCcw],
              ["pan", "H", "移動", Move],
              ["zoom", "Z", "ズーム", ScanSearch],
              ["circle", "C", "丸", Circle],
              ["rect", "R", "四角", Square],
              ["polygon", "P", "多角形", Pentagon],
              ["detect", "D", "自動検出", Wand],
            ] as [Tool | "view-reset", string, string, React.ComponentType<any>][])              .map(([key, short, label, Icon]) => (
              <button
                key={key}
                style={tool === key ? styles.quickToolActive : styles.quickTool}
                onClick={() => {
                  if (key === "view-reset") {
                    resetView();
                    setStatus("表示をリセットしました。");
                    return;
                  }
                  changeTool(key as Tool);
                }}
                title={short ? `${label} (${short})` : label}
                aria-label={short ? `${label} (${short})` : label}
              >
                <Icon size={18} strokeWidth={2.2} />
              </button>
            ))}
            {([
              ["start", "START"],
              ["goal", "GOAL"],
              ["foot", "FOOT"],
              ["left", "L"],
              ["right", "R"],
              ["hand", "HAND"],
              ["text", "TEXT"],
            ] as [MarkerKind, string][]).map(([key, label]) => {
              const active = tool === "marker" && activeMarkerKind === key;
              return (
                <button
                  key={key}
                  style={active ? styles.quickMarkerActive : styles.quickMarker}
                  onClick={() => {
                    changeTool("marker");
                    setActiveMarkerKind(key);
                  }}
                  title={label}
                  aria-label={label}
                >
                  <span style={styles.quickMarkerGlyph}><MarkerToolGlyph kind={key} active={active} /></span>
                </button>
              );
            })}
            <button
              style={undoStack.length > 1 ? styles.quickTool : styles.quickToolDisabled}
              onClick={handleUndo}
              title="元に戻す (Ctrl/Cmd+Z)"
              aria-label="元に戻す (Ctrl/Cmd+Z)"
              disabled={undoStack.length <= 1}
            >
              <Undo2 size={18} strokeWidth={2.2} />
            </button>
            <button
              style={redoStack.length ? styles.quickTool : styles.quickToolDisabled}
              onClick={handleRedo}
              title="やり直す (Shift+Ctrl/Cmd+Z)"
              aria-label="やり直す (Shift+Ctrl/Cmd+Z)"
              disabled={redoStack.length === 0}
            >
              <Redo2 size={18} strokeWidth={2.2} />
            </button>
            <button
              style={helpOpen ? styles.quickToolActive : styles.quickTool}
              onClick={() => setHelpOpen((prev) => !prev)}
              title="Help"
              aria-label="Help"
            >
              <CircleHelp size={18} strokeWidth={2.2} />
            </button>
          </div>
        ) : null}

        <div style={{ ...styles.stageWrap, ...(isMobileLayout ? styles.stageWrapMobile : {}) }}>
          {viewMode === "editor" ? (
            <div
              ref={stageRef}
              style={styles.stage}
              onPointerDown={onStagePointerDown}
              onPointerMove={onStagePointerMove}
              onPointerUp={onStagePointerUp}
              onPointerCancel={onStagePointerUp}
              onPointerLeave={() => { setHoverImagePoint(null); onStagePointerUp(); }}
              onDoubleClick={onStageDoubleClick}
            >
              <>
                  <div
                    style={{
                      ...styles.worldLayer,
                      width: stageCanvasSize.width,
                      height: stageCanvasSize.height,
                      transform: worldTransform,
                    }}
                  >
                    <div style={styles.worldGrid} />
                    {imageState.src ? <img src={currentStageImageSrc} alt="" style={stageImageStyle} /> : null}
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        background: interactionLightMode ? "rgba(255,255,255,0)" : `rgba(255,255,255,${wallFade * 0.42})`,
                        pointerEvents: "none",
                      }}
                    />
                    {effectiveRouteMaskEnabled && visibleShapes.length > 0 ? (
                      <RouteMaskOverlay
                        visibleShapes={visibleShapes}
                        imageWidth={stageCanvasSize.width}
                        imageHeight={stageCanvasSize.height}
                        routeMaskPadding={routeMaskPadding}
                        routeMaskStrength={routeMaskStrength}
                      />
                    ) : null}
                    <svg
                      viewBox={`0 0 ${stageCanvasSize.width} ${stageCanvasSize.height}`}
                      preserveAspectRatio="none"
                      style={{ ...styles.overlaySvg, width: stageCanvasSize.width, height: stageCanvasSize.height }}
                    >
                      {visibleShapes.map((shape) => (
                        <SvgShape
                          key={shape.id}
                          shape={shape}
                          selected={((selection?.kind === "shape" && selection.id === shape.id) || multiSelectedShapeIds.has(shape.id))}
                          showLabels={effectiveShowLabels}
                          shapeStrokeWidth={shapeStrokeWidth}
                          viewZoom={view.zoom}
                          selectionUiVisible={effectiveSelectionUiVisible}
                        />
                      ))}

                      {visibleMarkers.map((marker) => (
                        <MarkerSvg
                          key={marker.id}
                          marker={marker}
                          color={routeColorMap.get(marker.routeId) ?? UNR_BLUE}
                          selected={((selection?.kind === "marker" && selection.id === marker.id) || multiSelectedMarkerIds.has(marker.id))}
                          viewZoom={view.zoom}
                          selectionUiVisible={effectiveSelectionUiVisible}
                        />
                      ))}

                      {!interactionUltraLight && draftShape?.type === "circle" ? (
                        <circle
                          cx={draftShape.center.x}
                          cy={draftShape.center.y}
                          r={draftShape.radius}
                          fill="rgba(125,211,252,0.18)"
                          stroke="#7dd3fc"
                          strokeWidth={shapeStrokeWidth}
                        />
                      ) : null}

                      {!interactionUltraLight && draftShape?.type === "rect" ? (
                        <rect
                          x={draftShape.x}
                          y={draftShape.y}
                          width={draftShape.width}
                          height={draftShape.height}
                          fill="rgba(125,211,252,0.18)"
                          stroke="#7dd3fc"
                          strokeWidth={shapeStrokeWidth}
                        />
                      ) : null}

                      {!interactionUltraLight && detectDraft ? (
                        <>
                          <polygon
                            points={detectDraft.polygon.map((p) => `${p.x},${p.y}`).join(" ")}
                            fill="rgba(255,216,77,0.22)"
                            stroke="#ffd84d"
                            strokeWidth={shapeStrokeWidth + 0.75}
                          />
                          {detectSamplePoints.map((pt, idx) => (
                            <circle
                              key={`sample_${idx}`}
                              cx={pt.x}
                              cy={pt.y}
                              r={3.5}
                              fill="#ffd84d"
                              stroke="rgba(255,255,255,0.9)"
                              strokeWidth={1}
                            />
                          ))}
                        </>
                      ) : null}

                      {!interactionUltraLight && polygonDraftPoints.length > 0 ? (
                        <g>
                          <polyline
                            points={[
                              ...polygonDraftPoints.map((p) => `${p.x},${p.y}`),
                              ...(hoverImagePoint ? [`${hoverImagePoint.x},${hoverImagePoint.y}`] : []),
                            ].join(" ")}
                            fill={polygonDraftPoints.length >= 3 ? "rgba(125,211,252,0.18)" : "none"}
                            stroke="#7dd3fc"
                            strokeWidth={shapeStrokeWidth}
                          />
                          <circle
                            cx={polygonDraftPoints[0].x}
                            cy={polygonDraftPoints[0].y}
                            r={Math.max(9, shapeStrokeWidth * 0.6)}
                            fill="rgba(236,72,153,0.92)"
                            stroke="rgba(255,255,255,0.96)"
                            strokeWidth={Math.max(2, shapeStrokeWidth * 0.22)}
                          />

                        </g>
                      ) : null}

                      {!interactionUltraLight && marqueeRect ? (
                        <g pointerEvents="none">
                          <rect
                            x={marqueeRect.x}
                            y={marqueeRect.y}
                            width={marqueeRect.width}
                            height={marqueeRect.height}
                            fill="rgba(65,180,187,0.12)"
                            stroke="rgba(65,180,187,0.95)"
                            strokeWidth={Math.max(2, 2 / Math.max(view.zoom, 0.001))}
                            strokeDasharray={`${10 / Math.max(view.zoom, 0.001)} ${6 / Math.max(view.zoom, 0.001)}`}
                          />
                        </g>
                      ) : null}
                    </svg>
                  </div>

                  {editingTextMarker && editingTextOverlayStyle ? (
                    <div
                      style={editingTextOverlayStyle}
                      onPointerDown={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                    >
                      <textarea
                        ref={textEditRef}
                        value={editingTextValue}
                        onChange={(e) => setEditingTextValue(e.target.value)}
                        onBlur={() => commitInlineTextEdit()}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            cancelInlineTextEdit();
                            return;
                          }
                          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                            e.preventDefault();
                            commitInlineTextEdit();
                          }
                        }}
                        style={{
                          width: "100%",
                          height: "100%",
                          resize: "none",
                          borderRadius: 12,
                          border: "2px solid rgba(65,180,187,0.92)",
                          background: "rgba(255,255,255,0.96)",
                          color: INK_HEAD,
                          fontFamily: FONT_HEAD,
                          fontWeight: 900,
                          fontSize: markerTextSize("text") * Math.max(0.85, editingTextMarker.scale || 1) * view.zoom,
                          lineHeight: 1.12,
                          padding: "10px 12px",
                          outline: "none",
                          boxShadow: "0 10px 24px rgba(15,23,42,0.2)",
                          whiteSpace: "pre-wrap",
                          overflow: "hidden",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                  ) : null}

                  {detectHudStyle && detectDraft ? (
                    <div
                      ref={detectHudRef}
                      data-detect-hud="true"
                      style={detectHudStyle}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div style={styles.detectHud}>
                        <button
                          data-detect-hud="true"
                          style={styles.detectHudConfirm}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={finalizeDetect}
                          title="この形で追加"
                        >
                          ✓
                        </button>
                        <button
                          data-detect-hud="true"
                          style={styles.detectHudCancel}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={cancelDetect}
                          title="破棄"
                        >
                          ×
                        </button>
                        <button
                          data-detect-hud="true"
                          style={{
                            ...styles.detectHudToggleButton,
                            ...(effectiveDetectPointEditMode === "remove" ? styles.detectHudToggleButtonRemove : {}),
                          }}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => setDetectPointEditMode((prev) => (prev === "add" ? "remove" : "add"))}
                          title={effectiveDetectPointEditMode === "add" ? "追加モード（押すと削除）" : "削除モード（押すと追加）"}
                        >
{effectiveDetectPointEditMode === "add" ? "⊕" : "⊖"}
                        </button>
                        <div
                          ref={detectKnobWrapRef}
                          data-detect-hud="true"
                          style={{
                            ...styles.detectHudKnobWrap,
                            transform: `translateY(${(1 - (threshold - 8) / (160 - 8)) * 120 - 60}px)`,
                          }}
                          onPointerDown={beginThresholdDrag}
                          title="上下ドラッグで閾値調整"
                        >
                          <div style={styles.detectHudKnob} />
                          <div style={styles.detectHudValue}>{threshold.toFixed(2)}</div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </>
              {imageState.src ? null : (
                <div style={styles.emptyStageMessage}>
                  <div style={styles.emptyStageTitle}>このまま練習できます</div>
                  <div style={styles.emptyStageSub}>壁写真がなくても、〇 / □ / 多角形 / 記号 / テキストの操作を試せます。</div>
                  <div style={{ ...styles.emptyStageSub, marginTop: 6 }}>壁写真を使う場合は「壁写真を開く」を押してください。</div>
                </div>
              )}
            </div>
          ) : (
            <SheetPreview image={imageRef.current} imageState={imageState} routeMeta={activeRoute} shapes={visibleShapes} shapeStrokeWidth={shapeStrokeWidth} />
          )}
        </div>
      </main>

      {isCompactLayout ? (
        <>
          {isPhoneLayout ? (
            <button
              type="button"
              aria-label="Open menu panel"
              style={{
                ...styles.edgeHandle,
                ...styles.edgeHandleLeft,
                ...styles.edgeHandleInlineSvgTab,
                ...(compactLeftOpen ? styles.edgeHandleActive : {}),
              }}
              onClick={() => {
                setCompactLeftOpen((prev) => !prev);
                setCompactRightOpen(false);
              }}
            >
              <svg viewBox="0 0 86.99 167.99" style={{ ...styles.edgeHandleInlineSvg, ...styles.edgeHandleInlineSvgMirror, ...(compactLeftOpen ? styles.edgeHandleInlineSvgActive : {}) }} aria-hidden="true">
                <path
                  d="M62.68,11.31v21.05c0,4.79-2.48,9.24-6.56,11.76l-16.39,10.1c-4.08,2.52-6.56,6.97-6.56,11.76v37.51c0,4.79,2.48,9.24,6.56,11.76l16.39,10.1c4.08,2.52,6.56,6.97,6.56,11.76v24.89H86.99V11.31Z"
                  fill="rgba(255,255,255,0.96)"
                  stroke="rgba(65,180,187,0.18)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.2"
                />
              </svg>
              <span style={styles.edgeHandleLeftGripMatchRight} />
            </button>
          ) : null}

          <button
            type="button"
            aria-label="Open settings panel"
            style={{
              ...styles.edgeHandle,
              ...styles.edgeHandleRight,
              ...styles.edgeHandleInlineSvgTab,
              ...(compactRightOpen ? styles.edgeHandleActive : {}),
            }}
            onClick={() => {
              setCompactRightOpen((prev) => !prev);
              setCompactLeftOpen(false);
            }}
          >
            <svg viewBox="0 0 86.99 167.99" style={{ ...styles.edgeHandleInlineSvg, ...(compactRightOpen ? styles.edgeHandleInlineSvgActive : {}) }} aria-hidden="true">
              <path
                d="M62.68,11.31v21.05c0,4.79-2.48,9.24-6.56,11.76l-16.39,10.1c-4.08,2.52-6.56,6.97-6.56,11.76v37.51c0,4.79,2.48,9.24,6.56,11.76l16.39,10.1c4.08,2.52,6.56,6.97,6.56,11.76v24.89H86.99V11.31Z"
                fill="rgba(255,255,255,0.96)"
                stroke="rgba(65,180,187,0.18)"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.2"
              />

            </svg>
            <span style={styles.edgeHandleRightGripMatchLeft} />
          </button>
        </>
      ) : null}

      <aside
        style={{
          ...styles.right,
          ...((isTabletLayout || isMobileLayout) ? styles.compactPanel : {}),
          ...((isTabletLayout || isMobileLayout) ? styles.compactRightPanel : {}),
          ...((isTabletLayout || isMobileLayout) ? (compactRightOpen ? styles.compactPanelOpen : { ...styles.compactPanelClosed, transform: "translateX(18px)" }) : {}),
          ...(isTabletLayout ? styles.tabletRightPanel : {}),
          ...(isMobileLayout ? styles.mobileRightHalfPanel : {}),
          ...(!isCompactLayout ? (compactRightOpen ? styles.desktopRightOpen : styles.desktopRightClosed) : {}),
        }}
      >
        {rightPanelMode === "edit" && (multiSelection.shapeIds.length + multiSelection.markerIds.length) > 1 && (
          <div style={styles.panel}>
            <div style={styles.panelTitle}>複数選択</div>
            <div style={styles.smallText}>shape: {multiSelection.shapeIds.length} / marker: {multiSelection.markerIds.length}</div>
            <div style={styles.smallText}>ドラッグで複数選択中。操作ハンドルは主選択1件に表示。</div>
          </div>
        )}


        {rightPanelMode === "routeInfoSettings" && (
          <>
            <Section title="グレード、エリア設定">
              <div style={styles.smallText}>ルートで使うグレード候補とエリア候補をここで設定します。</div>
            </Section>

            <Section title="グレード候補">
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {routeInfoConfig.gradeOptions.map((grade, idx) => (
                  <div key={grade.id} style={{ ...styles.inlineEditRow, gap: 6 }}>
                    <label style={{ position: "relative", width: 18, height: 18, flex: "0 0 18px", cursor: "pointer" }} title={`グレード ${idx + 1} の色`}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 999,
                          display: "block",
                          background: grade.color || "#94a3b8",
                          border: "1px solid rgba(15,23,42,0.14)",
                          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.55)",
                        }}
                      />
                      <input
                        type="color"
                        aria-label={`グレード ${idx + 1} の色`}
                        style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }}
                        value={grade.color || "#94a3b8"}
                        onChange={(e) => {
                          const value = e.target.value;
                          setRouteInfoConfig((prev) => ({
                            ...prev,
                            gradeOptions: prev.gradeOptions.map((item, itemIdx) => (itemIdx === idx ? { ...item, color: value } : item)),
                          }));
                        }}
                      />
                    </label>
                    <input
                      style={{ ...styles.input, ...styles.compactInput, flex: 1 }}
                      value={grade.label}
                      onChange={(e) => {
                        const value = e.target.value;
                        setRouteInfoConfig((prev) => ({
                          ...prev,
                          gradeOptions: prev.gradeOptions.map((item, itemIdx) => (itemIdx === idx ? { ...item, label: value } : item)),
                        }));
                      }}
                      placeholder={`グレード ${idx + 1}`}
                    />
                    <button
                      style={styles.iconBtn}
                      title="削除"
                      aria-label={`グレード ${idx + 1} を削除`}
                      onClick={() =>
                        setRouteInfoConfig((prev) => ({
                          ...prev,
                          gradeOptions: prev.gradeOptions.filter((_, itemIdx) => itemIdx !== idx),
                        }))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div style={styles.row}>
                <button
                  style={styles.button}
                  onClick={() =>
                    setRouteInfoConfig((prev) => ({
                      ...prev,
                      gradeOptions: [...prev.gradeOptions, { id: uid("grade"), label: `NEW GRADE ${prev.gradeOptions.length + 1}`, color: "#94a3b8" }],
                    }))
                  }
                >
                  ＋ グレード追加
                </button>
              </div>
            </Section>

            <Section title="エリア候補">
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {routeInfoConfig.areaOptions.map((area, idx) => (
                  <div key={`area_${idx}`} style={{ ...styles.inlineEditRow, gap: 6 }}>
                    <input
                      style={{ ...styles.input, ...styles.compactInput, flex: 1 }}
                      value={area}
                      onChange={(e) => {
                        const value = e.target.value;
                        setRouteInfoConfig((prev) => ({
                          ...prev,
                          areaOptions: prev.areaOptions.map((item, itemIdx) => (itemIdx === idx ? value : item)),
                        }));
                      }}
                      placeholder={`エリア ${idx + 1}`}
                    />
                    <button
                      style={styles.iconBtn}
                      title="削除"
                      aria-label={`エリア ${idx + 1} を削除`}
                      onClick={() =>
                        setRouteInfoConfig((prev) => ({
                          ...prev,
                          areaOptions: prev.areaOptions.filter((_, itemIdx) => itemIdx !== idx),
                        }))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div style={styles.row}>
                <button
                  style={styles.button}
                  onClick={() =>
                    setRouteInfoConfig((prev) => ({
                      ...prev,
                      areaOptions: [...prev.areaOptions, `NEW AREA ${prev.areaOptions.length + 1}`],
                    }))
                  }
                >
                  ＋ エリア追加
                </button>
              </div>
            </Section>

            {isPreviewUnlockAuthed ? (
              <Section title="保存 / 読み込み">
                <div style={styles.row}>
                  <button style={styles.buttonActive} onClick={saveRouteInfoConfig}>保存</button>
                  <button style={styles.button} onClick={loadRouteInfoConfig}>読み込み</button>
                </div>
                <div style={styles.row}>
                  <button style={styles.button} onClick={resetRouteInfoConfig}>初期値に戻す</button>
                </div>
              </Section>
            ) : null}
          </>
        )}

        {rightPanelMode === "edit" && selectedMarker && (
          <Section title={selectedMarker.kind === "text" ? "選択テキスト" : "選択アイコン"}>
            <div style={styles.smallText}>kind: {selectedMarker.kind}</div>
            <div style={styles.smallText}>x: {selectedMarker.x.toFixed(1)} / y: {selectedMarker.y.toFixed(1)}</div>
            <div style={styles.smallText}>rotation: {selectedMarker.rotation.toFixed(1)}°</div>
            <div style={styles.smallText}>scale: {selectedMarker.scale.toFixed(2)}</div>
            {selectedMarker.kind === "text" ? (
              <Field label="テキスト内容">
                <textarea
                  style={{ ...styles.input, minHeight: 96, resize: "vertical", lineHeight: 1.5 }}
                  value={markerRawTextValue(selectedMarker)}
                  onChange={(e) =>
                    setMarkers((prev) => prev.map((m) => (m.id === selectedMarker.id ? { ...m, text: e.target.value } : m)))
                  }
                  placeholder="TEXT"
                />
              </Field>
            ) : null}
            <div style={styles.row}>
              <button
                style={styles.dangerBtn}
                onClick={() => {
                  setMarkers((prev) => prev.filter((m) => m.id !== selectedMarker.id));
                  setSelection(null);
                }}
              >
                削除
              </button>
            </div>
          </Section>
        )}

        {rightPanelMode === "edit" && selectedShape && (
          <Section title="シェイプ操作">
            <div style={styles.smallText}>
              青=移動 / ピンク=回転 / 黄=スケール / 白=オフセット（編集はアクティブルートのみ）
            </div>
          </Section>
        )}

        {rightPanelMode === "edit" && selectedShape && (
          <Section title="選択シェイプ">
            <div style={styles.smallText}>type: {selectedShape.shapeType}</div>
            <div style={styles.smallText}>bounds: {Math.round(selectedShape.bounds.width)} × {Math.round(selectedShape.bounds.height)}</div>
            <div style={styles.smallText}>offset: {(selectedShape.lineOffset ?? 0).toFixed(2)}</div>

            <div style={styles.row}>
              <button style={styles.dangerBtn} onClick={deleteSelected}>削除</button>
            </div>
          </Section>
        )}

        <Section title="フィードバック">
          <div style={styles.smallText}>
            プレビュー版のため、操作感・わかりづらい点・不具合の報告を歓迎しています。
          </div>
          <div style={styles.row}>
            <button
              style={FEEDBACK_FORM_URL ? styles.buttonSoftGradient : styles.button}
              onClick={() => openExternalLink(FEEDBACK_FORM_URL)}
              disabled={!FEEDBACK_FORM_URL}
              title={FEEDBACK_FORM_URL ? "感想フォームを開く" : "FEEDBACK_FORM_URL を設定すると使えます"}
            >
              感想を送る
            </button>
            <button
              style={BUG_REPORT_FORM_URL ? styles.buttonSoftGradient : styles.button}
              onClick={() => openExternalLink(BUG_REPORT_FORM_URL)}
              disabled={!BUG_REPORT_FORM_URL}
              title={BUG_REPORT_FORM_URL ? "不具合報告フォームを開く" : "BUG_REPORT_FORM_URL を設定すると使えます"}
            >
              不具合を報告
            </button>
          </div>
          {!FEEDBACK_FORM_URL || !BUG_REPORT_FORM_URL ? (
            <div style={styles.smallText}>
              上部定数の <strong>FEEDBACK_FORM_URL</strong> / <strong>BUG_REPORT_FORM_URL</strong> にフォームURLを入れると有効になります。
            </div>
          ) : null}
        </Section>
      </aside>

      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && loadImage(e.target.files[0])} />
      <BootSplash
        visible={bootSplashVisible}
        onFinish={() => setBootSplashVisible(false)}
      />
    </div>
  );
}

function SheetPreview({
  image,
  imageState,
  routeMeta,
  shapes,
  shapeStrokeWidth,
}: {
  image: HTMLImageElement | null;
  imageState: ImageState;
  routeMeta: RouteMeta;
  shapes: ShapeItem[];
  shapeStrokeWidth: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    renderSheetCanvas(ctx, image, imageState, routeMeta, shapes, shapeStrokeWidth);
  }, [image, imageState, routeMeta, shapeStrokeWidth, shapes]);

  return (
    <div style={styles.sheetWrap}>
      <canvas ref={canvasRef} width={DEFAULT_STAGE_W} height={DEFAULT_STAGE_H} style={styles.sheetCanvas} />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  app: {
    display: "grid",
    gridTemplateColumns: "320px minmax(0,1fr) 340px",
    gap: 12,
    minHeight: "100svh",
    height: "100dvh",
    padding: 10,
    boxSizing: "border-box",
    background: "linear-gradient(180deg, #f5fbfb 0%, #edf6f7 100%)",
    color: INK_MAIN,
    fontFamily: FONT_BODY,
    overflow: "hidden",
  },
  appRightClosed: {
    display: "grid",
    gridTemplateColumns: "320px minmax(0,1fr) 0px",
    gap: 12,
    minHeight: "100svh",
    height: "100dvh",
    padding: 10,
    boxSizing: "border-box",
    background: "linear-gradient(180deg, #f5fbfb 0%, #edf6f7 100%)",
    color: INK_MAIN,
    fontFamily: FONT_BODY,
    overflow: "hidden",
  },
  appCompact: {
    position: "relative",
    display: "block",
    minHeight: "100svh",
    height: "100dvh",
    padding: "calc(env(safe-area-inset-top) + 10px) 10px env(safe-area-inset-bottom)",
    boxSizing: "border-box",
    background: "linear-gradient(180deg, #f5fbfb 0%, #edf6f7 100%)",
    color: INK_MAIN,
    fontFamily: FONT_BODY,
    overflow: "hidden",
  },
  appTablet: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "214px minmax(0,1fr)",
    gap: 12,
    minHeight: "100svh",
    height: "100dvh",
    padding: 10,
    boxSizing: "border-box",
    background: "linear-gradient(180deg, #f5fbfb 0%, #edf6f7 100%)",
    color: INK_MAIN,
    fontFamily: FONT_BODY,
    overflow: "hidden",
  },
  compactBackdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.28)",
    zIndex: 30,
  },
  compactPanel: {
    position: "fixed",
    top: "calc(env(safe-area-inset-top) + 10px)",
    bottom: "calc(env(safe-area-inset-bottom) + 10px)",
    width: "min(360px, calc(100vw - 28px))",
    zIndex: 40,
    transition: "transform 320ms cubic-bezier(.22,.8,.24,1), opacity 220ms ease",
    overscrollBehavior: "contain",
  },
  compactLeftPanel: { left: 10, width: "calc(50vw - 14px)" },
  compactRightPanel: { right: 10 },
  mobileRightHalfPanel: { width: "calc(50vw - 14px)" },
  tabletLeft: {
    position: "relative",
    top: "auto",
    bottom: "auto",
    left: "auto",
    width: "auto",
    minWidth: 0,
    zIndex: "auto",
    transition: "none",
    opacity: 1,
    pointerEvents: "auto",
  },
  tabletRightPanel: {
    width: "min(360px, calc(100vw - 52px))",
  },
  mobileBottomSheetPanel: {
    position: "fixed",
    left: 10,
    right: 10,
    top: "auto",
    bottom: "calc(env(safe-area-inset-bottom) + 10px)",
    width: "auto",
    maxHeight: "min(72vh, 720px)",
    zIndex: 40,
    overflow: "auto",
    overscrollBehavior: "contain",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    boxShadow: "0 -10px 30px rgba(15,23,42,0.18)",
    transition: "transform 220ms ease, opacity 180ms ease",
    paddingBottom: 24,
  },
  mobileBottomSheetOpen: {
    transform: "translateY(0)",
    opacity: 1,
    pointerEvents: "auto",
  },
  mobileBottomSheetClosed: {
    transform: "translateY(calc(100% + 24px))",
    opacity: 0,
    pointerEvents: "none",
  },
  compactPanelOpen: {
    transform: "translateX(0)",
    opacity: 1,
    pointerEvents: "auto",
  },
  compactPanelClosed: {
    opacity: 0,
    pointerEvents: "none",
  },
  left: {
    background: "rgba(255,255,255,0.96)",
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 24,
    padding: 16,
    overflowY: "auto",
    overflowX: "hidden",
    boxShadow: "0 10px 30px rgba(65,180,187,0.08)",
    backdropFilter: "blur(10px)",
  },
  center: { display: "flex", flexDirection: "column", gap: 8, minWidth: 0 },
  centerMobile: { height: "100%" },
  right: {
    background: "rgba(255,255,255,0.96)",
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 24,
    padding: 16,
    overflowY: "auto",
    overflowX: "hidden",
    boxShadow: "0 10px 30px rgba(65,180,187,0.08)",
    backdropFilter: "blur(10px)",
    boxSizing: "border-box",
    minHeight: 0,
    alignSelf: "stretch",
  },
  desktopRightOpen: {
    width: "auto",
    minWidth: 0,
    opacity: 1,
    pointerEvents: "auto",
    overflowY: "auto",
    overflowX: "hidden",
  },
  desktopRightClosed: {
    width: 0,
    minWidth: 0,
    padding: 0,
    border: "none",
    opacity: 0,
    pointerEvents: "none",
    overflowY: "hidden",
    overflowX: "hidden",
    boxShadow: "none",
  },
  logo: { color: UNR_BLUE, fontSize: 12, fontWeight: 800, letterSpacing: "0.22em", marginBottom: 8, fontFamily: FONT_HEAD },
  title: { margin: 0, fontSize: 34, lineHeight: 1.05, fontWeight: 900, fontFamily: FONT_HEAD, color: INK_HEAD },
  titleImage: { display: "block", width: "100%", maxWidth: 320, height: "auto", marginTop: 4, marginBottom: 4, objectFit: "contain" },
  versionText: {
    color: INK_SUB,
    fontSize: 11,
    fontWeight: 800,
    fontFamily: FONT_HEAD,
    letterSpacing: "0.08em",
    marginTop: -2,
    marginBottom: 12,
    textAlign: "left",
    opacity: 0.9,
  },
  subtitle: { color: INK_SUB, fontSize: 14, marginTop: 8, marginBottom: 18 },
  sectionTitle: { fontSize: 13, fontWeight: 900, letterSpacing: "0.08em", textTransform: "uppercase", color: INK_HEAD, marginBottom: 10, fontFamily: FONT_HEAD },
  fieldLabel: { marginBottom: 6, fontSize: 12, letterSpacing: "0.08em", color: INK_SUB, fontWeight: 800 },
  fieldMini: { marginBottom: 8, fontSize: 12, letterSpacing: "0.08em", color: INK_SUB, fontWeight: 800 },
  input: {
    width: "100%",
    boxSizing: "border-box",
    background: "rgba(255,255,255,0.98)",
    color: INK_MAIN,
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 14,
    padding: "10px 12px",
    outline: "none",
    fontFamily: FONT_BODY,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.65)",
  },
  grid2: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 },
  row: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 },
  inlineEditRow: { display: "flex", gap: 8, alignItems: "center" },
  compactInput: { minHeight: 32, height: 32, borderRadius: 11, padding: "6px 10px" },
  iconBtn: {
    width: 30,
    height: 30,
    flex: "0 0 30px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255,255,255,0.98)",
    color: INK_SUB,
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 10,
    cursor: "pointer",
    fontFamily: FONT_BODY,
    fontSize: 18,
    lineHeight: 1,
    padding: 0,
  },
  button: {
    background: "rgba(255,255,255,0.98)",
    color: INK_MAIN,
    border: "2px solid rgba(65,180,187,0.26)",
    borderRadius: 14,
    padding: "10px 12px",
    cursor: "pointer",
    fontFamily: FONT_BODY,
    boxShadow: "0 4px 12px rgba(65,180,187,0.06)",
  },
  buttonActive: {
    background: UNR_BLUE,
    color: "#ffffff",
    border: "2px solid rgba(65,180,187,0.98)",
    borderRadius: 14,
    padding: "10px 12px",
    cursor: "pointer",
    fontFamily: FONT_BODY,
    boxShadow: "0 8px 18px rgba(65,180,187,0.22)",
  },
  dangerBtn: {
    background: UNR_PINK,
    color: INK_MAIN,
    border: "2px solid rgba(234,200,189,0.98)",
    borderRadius: 14,
    padding: "10px 12px",
    cursor: "pointer",
    fontFamily: FONT_BODY,
  },
  check: { display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: INK_MAIN, marginBottom: 8 },
  checkGroup: { display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 10 },
  help: {
    background: "linear-gradient(180deg, rgba(65,180,187,0.08) 0%, rgba(255,255,255,0.9) 100%)",
    border: "2px solid rgba(65,180,187,0.22)",
    borderRadius: 16,
    padding: 12,
    color: INK_SUB,
    fontSize: 13,
    lineHeight: 1.6,
    marginBottom: 12,
  },
  helpMini: {
    background: "rgba(65,180,187,0.08)",
    border: "2px solid rgba(65,180,187,0.20)",
    borderRadius: 12,
    padding: "10px 12px",
    color: INK_SUB,
    fontSize: 12,
    lineHeight: 1.5,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },
  helpFloatingBackdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(15,23,42,0.04)",
    zIndex: 44,
  },
  helpFloatingCard: {
    position: "fixed",
    top: "calc(env(safe-area-inset-top) + 72px)",
    right: 18,
    width: "min(420px, calc(100vw - 36px))",
    maxHeight: "min(72vh, 620px)",
    overflow: "auto",
    background: "#ffffff",
    border: "2px solid rgba(65,180,187,0.30)",
    borderRadius: 18,
    padding: "12px 14px",
    boxShadow: "0 16px 40px rgba(47,59,64,0.14)",
    zIndex: 45,
  },
  helpTabs: {
    display: "flex",
    gap: 6,
    flexWrap: "wrap",
    marginBottom: 10,
  },
  helpTab: {
    border: "2px solid rgba(65,180,187,0.24)",
    background: "rgba(255,255,255,1)",
    color: INK_HEAD,
    borderRadius: 999,
    padding: "7px 11px",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
  },
  helpTabActive: {
    border: "1px solid rgba(65,180,187,0.28)",
    background: "rgba(65,180,187,0.12)",
    color: INK_HEAD,
    borderRadius: 999,
    padding: "7px 11px",
    fontSize: 12,
    fontWeight: 800,
    cursor: "pointer",
  },
  helpToolList: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  helpToolRow: {
    display: "flex",
    alignItems: "flex-start",
    gap: 8,
    padding: "5px 2px",
  },
  helpToolIcon: {
    width: 26,
    height: 26,
    borderRadius: 999,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(65,180,187,0.08)",
    border: "2px solid rgba(65,180,187,0.24)",
    color: INK_HEAD,
    flex: "0 0 auto",
    marginTop: 0,
  },
  helpToolBody: {
    fontSize: 12,
    color: INK_SUB,
    lineHeight: 1.5,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  },
  colorGrid: { display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 5, marginBottom: 8 },
  swatch: { width: "100%", aspectRatio: "1 / 1", borderRadius: 999, border: "none", cursor: "pointer" },
  hiddenColorInput: { position: "absolute", inset: 0, opacity: 0, cursor: "pointer" },
  dateInputWrap: {
    width: "100%",
    boxSizing: "border-box",
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 18,
    background: "rgba(255,255,255,0.98)",
    padding: "0 14px",
    minHeight: 54,
    display: "flex",
    alignItems: "center",
    overflow: "hidden",
  },
  dateInput: {
    width: "100%",
    boxSizing: "border-box",
    border: "none",
    outline: "none",
    background: "transparent",
    color: INK_MAIN,
    fontSize: 18,
    fontFamily: FONT_BODY,
    minHeight: 50,
    padding: 0,
    paddingRight: 10,
    WebkitAppearance: "none",
    appearance: "none",
    display: "block",
  },
  detectBox: {
    background: "linear-gradient(180deg, rgba(255,245,214,0.95) 0%, rgba(255,255,255,0.92) 100%)",
    border: "2px solid rgba(255,216,77,0.48)",
    borderRadius: 16,
    padding: 12,
  },
  detectHud: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: 2,
  },
  detectHudToggleButton: {
    width: 38,
    height: 38,
    borderRadius: 999,
    border: "3px solid #ffffff",
    background: UNR_BLUE,
    color: "#fff",
    fontWeight: 900,
    fontSize: 26,
    cursor: "pointer",
    boxShadow: "0 8px 20px rgba(15,23,42,0.16)",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1,
    padding: 0,
  } as React.CSSProperties,
  detectHudToggleButtonRemove: {
    background: "#ffd84d",
    color: INK_MAIN,
    border: "3px solid #ffffff",
  } as React.CSSProperties,
  detectHudKnobWrap: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    minHeight: 132,
    cursor: "ns-resize",
    touchAction: "none",
    userSelect: "none",
    willChange: "transform",
  },
  detectHudKnob: {
    width: 18,
    height: 18,
    borderRadius: 999,
    background: "#ffd84d",
    border: "3px solid #fff",
    boxShadow: "0 8px 18px rgba(15,23,42,0.16)",
    flex: "0 0 auto",
  },
  detectHudValue: {
    minWidth: 34,
    textAlign: "left",
    fontFamily: FONT_HEAD,
    fontSize: 14,
    fontWeight: 900,
    color: INK_HEAD,
    lineHeight: 1,
    textShadow: "0 1px 2px rgba(255,255,255,0.82)",
  },
  detectHudConfirm: {
    width: 38,
    height: 38,
    borderRadius: 999,
    border: "3px solid #ffffff",
    background: UNR_BLUE,
    color: "#fff",
    cursor: "pointer",
    fontFamily: FONT_HEAD,
    fontSize: 17,
    fontWeight: 900,
    lineHeight: 1,
    boxShadow: "0 8px 20px rgba(15,23,42,0.16)",
  },
  detectHudCancel: {
    width: 38,
    height: 38,
    borderRadius: 999,
    border: "3px solid #ffffff",
    background: "#ef4444",
    color: "#fff",
    cursor: "pointer",
    fontFamily: FONT_HEAD,
    fontSize: 18,
    fontWeight: 900,
    lineHeight: 1,
    boxShadow: "0 8px 20px rgba(15,23,42,0.16)",
  },
  toolbarCompact: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    background: "rgba(255,255,255,0.96)",
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 18,
    padding: "8px 12px",
    boxShadow: "0 8px 24px rgba(65,180,187,0.06)",
  },
  toolbarCompactTitleWrap: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  toolbarCompactTitleWrapPhone: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "nowrap",
  },
  compactHeaderToggleButton: {
    marginLeft: "auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 28,
    height: 28,
    flex: "0 0 auto",
    background: "transparent",
    color: "rgba(47,59,64,0.72)",
    border: "none",
    borderRadius: 0,
    padding: "0 2px",
    cursor: "pointer",
    fontFamily: FONT_HEAD,
    boxShadow: "none",
  },
  compactHeaderToggleButtonActive: {
    marginLeft: "auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 28,
    height: 28,
    flex: "0 0 auto",
    background: "transparent",
    color: INK_HEAD,
    border: "none",
    borderRadius: 0,
    padding: "0 2px",
    cursor: "pointer",
    fontFamily: FONT_HEAD,
    boxShadow: "none",
  },
  compactHeaderToggleButtonSymbol: {
    fontSize: 28,
    lineHeight: 1,
    fontWeight: 900,
    letterSpacing: "-0.06em",
    transform: "translateY(-2px)",
  },
  compactMobileLogo: {
    height: 35,
    width: "auto",
    display: "block",
    objectFit: "contain",
    flex: "0 0 auto",
  },
  toolbarCompactTitleWrapText: {
    minWidth: 0,
    flex: "1 1 auto",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: 2,
  },
  toolbarCompactTitle: {
    fontWeight: 900,
    fontSize: 17,
    fontFamily: FONT_HEAD,
    color: INK_HEAD,
    lineHeight: 1.1,
    minWidth: 0,
    flex: "0 0 auto",
  },
  toolbarCompactVersion: {
    fontSize: 10,
    fontWeight: 800,
    fontFamily: FONT_HEAD,
    color: INK_SUB,
    letterSpacing: "0.08em",
    lineHeight: 1,
    opacity: 0.9,
  },
  statusCompact: { fontSize: 12, color: INK_SUB, maxWidth: 460, textAlign: "right", lineHeight: 1.35 },
  toolbarCompactStacked: {
    alignItems: "stretch",
    justifyContent: "flex-start",
    flexDirection: "column",
    gap: 8,
  },
  toolbarCompactPhone: { alignItems: "stretch" },
  compactHeaderActions: { display: "flex", gap: 8, flexWrap: "wrap", marginLeft: "auto" },
  compactHeaderActionsStacked: {
    marginLeft: 0,
    width: "100%",
    justifyContent: "flex-start",
    order: 2,
  },
  compactHeaderButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    background: "rgba(255,255,255,0.98)",
    color: INK_MAIN,
    border: "2px solid rgba(65,180,187,0.26)",
    borderRadius: 14,
    padding: "9px 12px",
    cursor: "pointer",
    fontFamily: FONT_BODY,
    boxShadow: "0 4px 12px rgba(65,180,187,0.06)",
    whiteSpace: "nowrap",
  },
  compactHeaderButtonActive: {
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    background: UNR_BLUE,
    color: "#ffffff",
    border: "2px solid rgba(65,180,187,0.98)",
    borderRadius: 14,
    padding: "9px 12px",
    cursor: "pointer",
    fontFamily: FONT_BODY,
    boxShadow: "0 8px 18px rgba(65,180,187,0.22)",
    whiteSpace: "nowrap",
  },
  compactHeaderButtonLabel: {
    fontSize: 13,
    lineHeight: 1,
    fontWeight: 700,
    letterSpacing: "0.01em",
  },
  statusCompactStacked: {
    width: "100%",
    maxWidth: "none",
    textAlign: "left",
    order: 3,
  },
  edgeHandle: {
    position: "fixed",
    top: "50%",
    transform: "translateY(-50%)",
    width: 16,
    height: 88,
    borderRadius: 999,
    border: "2px solid rgba(65,180,187,0.32)",
    background: "rgba(255,255,255,0.82)",
    boxShadow: "0 8px 22px rgba(65,180,187,0.12)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 45,
    padding: 0,
    cursor: "pointer",
    backdropFilter: "blur(8px)",
    WebkitBackdropFilter: "blur(8px)",
  },
  edgeHandleLeft: {
    left: -20,
    paddingLeft: "env(safe-area-inset-left)",
  },
  edgeHandleRight: {
    right: -20,
    paddingRight: "env(safe-area-inset-right)",
  },
  edgeHandleInlineSvgTab: {
    width: 68,
    height: 192,
    border: "none",
    background: "transparent",
    boxShadow: "none",
    overflow: "visible",
    backdropFilter: "none",
    WebkitBackdropFilter: "none",
  },
  edgeHandleActive: {
    opacity: 0.96,
  },
  edgeHandleGrip: {
    width: 3,
    height: 28,
    borderRadius: 999,
    background: "rgba(65,180,187,0.72)",
    display: "block",
  },
  edgeHandleRightGripMatchLeft: {
    position: "absolute",
    right: 30,
    top: "50%",
    transform: "translateY(-50%)",
    width: 3,
    height: 28,
    borderRadius: 999,
    background: "rgba(65,180,187,0.72)",
    display: "block",
    pointerEvents: "none",
  },
  edgeHandleInlineSvg: {
    width: "100%",
    height: "100%",
    display: "block",
    overflow: "visible",
  },
  edgeHandleInlineSvgActive: {
    opacity: 0.96,
  },
  edgeHandleInlineSvgMirror: {
    transform: "scaleX(-1)",
    transformOrigin: "center center",
  },
  edgeHandleLeftGripMatchRight: {
    position: "absolute",
    left: 30,
    top: "50%",
    transform: "translateY(-50%)",
    width: 3,
    height: 28,
    borderRadius: 999,
    background: "rgba(65,180,187,0.72)",
    display: "block",
    pointerEvents: "none",
  },
  quickToolbar: {
    display: "flex",
    gap: 6,
    flexWrap: "wrap",
    background: "rgba(255,255,255,0.96)",
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 16,
    padding: 8,
    boxShadow: "0 6px 18px rgba(65,180,187,0.05)",
  },
  quickToolbarCompact: {
    flexWrap: "wrap",
    overflowX: "visible",
    WebkitOverflowScrolling: "touch",
    alignItems: "flex-start",
  },
  quickTool: {
    width: 40,
    minWidth: 40,
    maxWidth: 40,
    height: 40,
    minHeight: 40,
    maxHeight: 40,
    aspectRatio: "1 / 1",
    flex: "0 0 40px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255,255,255,0.98)",
    color: INK_MAIN,
    border: "2px solid rgba(65,180,187,0.22)",
    borderRadius: 10,
    padding: 0,
    cursor: "pointer",
    fontFamily: FONT_BODY,
  },
  quickToolDisabled: {
    width: 40,
    minWidth: 40,
    maxWidth: 40,
    height: 40,
    minHeight: 40,
    maxHeight: 40,
    aspectRatio: "1 / 1",
    flex: "0 0 40px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255,255,255,0.98)",
    color: INK_MAIN,
    border: "2px solid rgba(65,180,187,0.22)",
    borderRadius: 10,
    padding: 0,
    cursor: "not-allowed",
    fontFamily: FONT_BODY,
    opacity: 0.42,
  },
  quickToolActive: {
    width: 40,
    minWidth: 40,
    maxWidth: 40,
    height: 40,
    minHeight: 40,
    maxHeight: 40,
    aspectRatio: "1 / 1",
    flex: "0 0 40px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: UNR_BLUE,
    color: "#fff",
    border: "2px solid rgba(65,180,187,0.98)",
    borderRadius: 10,
    padding: 0,
    cursor: "pointer",
    fontFamily: FONT_BODY,
    boxShadow: "0 6px 14px rgba(65,180,187,0.16)",
  },
  quickToolKey: {
    minWidth: 20,
    height: 20,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    background: "rgba(255,255,255,0.22)",
    fontFamily: FONT_HEAD,
    fontSize: 11,
    fontWeight: 800,
  },
  quickMarker: {
    width: 40,
    minWidth: 40,
    maxWidth: 40,
    height: 40,
    minHeight: 40,
    maxHeight: 40,
    aspectRatio: "1 / 1",
    flex: "0 0 40px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "rgba(255,255,255,0.98)",
    color: INK_MAIN,
    border: "2px solid rgba(65,180,187,0.22)",
    borderRadius: 10,
    padding: 0,
    cursor: "pointer",
    fontFamily: FONT_BODY,
  },
  quickMarkerActive: {
    width: 40,
    minWidth: 40,
    maxWidth: 40,
    height: 40,
    minHeight: 40,
    maxHeight: 40,
    aspectRatio: "1 / 1",
    flex: "0 0 40px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: UNR_BLUE,
    color: "#fff",
    border: "2px solid rgba(65,180,187,0.98)",
    borderRadius: 10,
    padding: 0,
    cursor: "pointer",
    fontFamily: FONT_BODY,
    boxShadow: "0 6px 14px rgba(65,180,187,0.16)",
  },
  quickMarkerGlyph: {
    width: 22,
    height: 22,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flex: "0 0 22px",
  },
  stageWrap: {
    flex: 1,
    minHeight: 0,
    background: "rgba(255,255,255,0.9)",
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 20,
    padding: 6,
    display: "flex",
    overflow: "hidden",
    boxShadow: "0 8px 24px rgba(65,180,187,0.06)",
  },
  stageWrapMobile: { marginBottom: 0 },
  stage: {
    position: "relative",
    width: "100%",
    height: "100%",
    minHeight: 420,
    borderRadius: 18,
    overflow: "hidden",
    background: "#eef7f8",
    touchAction: "none",
    userSelect: "none",
  },
  stageGrid: {
    position: "absolute",
    inset: 0,
    backgroundImage:
      "linear-gradient(to right, rgba(65,180,187,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(65,180,187,0.04) 1px, transparent 1px)",
    backgroundSize: `${(40 / DEFAULT_STAGE_W) * 100}% ${(40 / DEFAULT_STAGE_H) * 100}%`,
    pointerEvents: "none",
  },
  worldLayer: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "visible",
    pointerEvents: "none",
    transformOrigin: "0 0",
  },
  worldGrid: {
    position: "absolute",
    inset: 0,
    backgroundImage:
      "linear-gradient(to right, rgba(65,180,187,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(65,180,187,0.12) 1px, transparent 1px)",
    backgroundSize: "40px 40px",
    pointerEvents: "none",
  },
  overlaySvg: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "visible",
    pointerEvents: "none",
  },
  emptyStageMessage: {
    position: "absolute",
    left: 32,
    top: 32,
    color: INK_HEAD,
    pointerEvents: "none",
  },
  emptyStageTitle: {
    fontSize: 28,
    fontFamily: FONT_HEAD,
    fontWeight: 800,
    marginBottom: 8,
  },
  emptyStageSub: {
    fontSize: 14,
    color: INK_SUB,
  },
  sheetWrap: {
    flex: 1,
    minHeight: 0,
    background: "rgba(255,255,255,0.9)",
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 20,
    padding: 10,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  sheetCanvas: {
    width: "100%",
    maxWidth: DEFAULT_STAGE_W,
    aspectRatio: `${DEFAULT_STAGE_W} / ${DEFAULT_STAGE_H}`,
    borderRadius: 16,
    border: "2px solid rgba(65,180,187,0.24)",
    background: "#fffdfa",
    display: "block",
  },
  list: { display: "flex", flexDirection: "column", gap: 8, minWidth: 0 },
  item: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    background: "rgba(255,255,255,0.98)",
    color: INK_MAIN,
    border: "2px solid rgba(65,180,187,0.22)",
    borderRadius: 16,
    padding: 10,
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(65,180,187,0.05)",
    minWidth: 0,
  },
  dot: { width: 14, height: 14, borderRadius: 999, flex: "0 0 auto" },
  smallText: { fontSize: 12, color: INK_SUB, marginBottom: 4, overflowWrap: "anywhere", wordBreak: "break-word" },
  routeMetaText: { fontSize: 12, color: INK_SUB, marginTop: 2, overflowWrap: "anywhere", wordBreak: "break-word" },
  routeActiveBadge: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "2px 8px",
    borderRadius: 999,
    border: "2px solid rgba(65,180,187,0.28)",
    fontSize: 11,
    fontWeight: 800,
    lineHeight: 1.2,
    flex: "0 0 auto",
  },
  gradeRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  routeColorInline: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    flex: "0 0 auto",
  },
  collapsibleCardShell: {
    border: "2px solid rgba(65,180,187,0.24)",
    borderRadius: 18,
    background: "rgba(255,255,255,0.98)",
    boxShadow: "0 8px 24px rgba(65,180,187,0.06)",
    overflow: "hidden",
    marginBottom: 14,
  },
  collapsibleCardBar: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    padding: "12px 14px",
    border: "none",
    background: "linear-gradient(180deg, rgba(65,180,187,0.10) 0%, rgba(255,255,255,0.98) 100%)",
    cursor: "pointer",
    textAlign: "left",
  },
  collapsibleCardBarTitle: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  collapsibleCardKnob: {
    width: 10,
    height: 10,
    borderRadius: 999,
    background: UNR_BLUE,
    flex: "0 0 auto",
    boxShadow: "0 0 0 3px rgba(65,180,187,0.12)",
  },
  gradeAreaSettingsButton: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "12px 14px",
    borderRadius: 18,
    border: "1px solid rgba(65,180,187,0.18)",
    background: "linear-gradient(180deg, #ffffff 0%, #f8fdfd 100%)",
    boxShadow: "0 10px 24px rgba(47,59,64,0.08)",
    cursor: "pointer",
    textAlign: "left",
  },
  routeCardToggle: {
    marginLeft: "auto",
    minWidth: 18,
    height: 18,
    border: "none",
    background: "transparent",
    color: INK_HEAD,
    fontFamily: FONT_HEAD,
    fontSize: 20,
    fontWeight: 900,
    lineHeight: 1,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    flex: "0 0 auto",
    padding: 0,
    alignSelf: "center",
  },
  routeCardBarButton: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "10px 12px",
    borderRadius: 16,
    border: "none",
    background: "transparent",
    cursor: "pointer",
    textAlign: "left",
    marginBottom: 0,
  },
  routeCardSummary: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    padding: "0 12px 10px",
  },
  routeCardBody: {
    padding: "0 14px 14px",
    borderTop: "1px solid rgba(65,180,187,0.1)",
    background: "rgba(255,255,255,0.72)",
  },
  collapsibleCardBody: {
    padding: "0 14px 14px",
  },
  collapsibleChevron: {
    fontFamily: FONT_HEAD,
    fontWeight: 900,
    fontSize: 14,
    color: INK_HEAD,
    flex: "0 0 auto",
  },
  buttonSoftGradient: {
    border: "2px solid rgba(65,180,187,0.28)",
    background: "linear-gradient(180deg, rgba(65,180,187,0.14) 0%, rgba(255,255,255,0.98) 100%)",
    color: INK_HEAD,
    borderRadius: 12,
    padding: "10px 14px",
    fontWeight: 800,
    cursor: "pointer",
    boxShadow: "0 6px 18px rgba(65,180,187,0.08)",
  },
  buttonSoftGradientActive: {
    border: "1px solid rgba(65,180,187,0.30)",
    background: "linear-gradient(180deg, rgba(65,180,187,0.26) 0%, rgba(255,255,255,0.98) 100%)",
    color: INK_HEAD,
    borderRadius: 12,
    padding: "10px 14px",
    fontWeight: 900,
    cursor: "pointer",
    boxShadow: "0 8px 22px rgba(65,180,187,0.14)",
  },
  empty: { color: INK_SUB, fontSize: 13, padding: "10px 0" },
};
