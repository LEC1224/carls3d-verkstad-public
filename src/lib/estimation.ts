import fs from "fs";
import type { DimensionsMm } from "./delivery";
import { RequestError } from "./requestErrors";
import { openMesh, cross, dot, type Bounds, type Point3, type Triangle, type VisitTriangles } from "./meshReader";
import { estimateSupport } from "./supportEstimation";

type Segment2 = { x1: number; y1: number; x2: number; y2: number; length: number };
type MeshData = { triangles: Triangle[]; triangleCount: number; bounds: Bounds; volumeMm3: number; visitTriangles: VisitTriangles };

type ModelEstimate = {
  volumeMm3: number;
  modelGrams: number;
  source: "pseudo" | "volume";
  fallbackReason?: string;
  layerCount?: number;
  layerHeight?: number;
  xyStep?: number;
  wallCount?: number;
  topBottomLayers?: number;
  infillDensity?: number;
  shellVolumeMm3?: number;
  solidVolumeMm3?: number;
  infillVolumeMm3?: number;
  shellFactor?: number;
  solidFactor?: number;
};

export type VolumeResult = ModelEstimate & {
  dimensionsMm: DimensionsMm;
  grams: number; // Billable per copy, after applying the minimum.
  filamentGrams: number; // Physical consumption including removable support.
  supportGrams: number | null;
  buildDirection: Point3 | null;
};

const DEFAULT_FILL_FACTOR = Number(process.env.FILL_FACTOR || "0.25");
const MIN_GRAMS_PER_FILE = Number(process.env.MIN_GRAMS_PER_FILE || "5");
const DEFAULT_LAYER_HEIGHT_MM = Number(process.env.QUOTE_LAYER_HEIGHT_MM || "0.2");
const DEFAULT_LINE_WIDTH_MM = Number(process.env.QUOTE_LINE_WIDTH_MM || "0.45");
const DEFAULT_WALL_COUNT = Number(process.env.QUOTE_WALL_COUNT || "2");
const DEFAULT_TOP_BOTTOM_LAYERS = Number(process.env.QUOTE_TOP_BOTTOM_LAYERS || "5");
const DEFAULT_INFILL_DENSITY = Number(process.env.QUOTE_INFILL_DENSITY || "0.15");
const TARGET_TOTAL_CELLS = Number(process.env.QUOTE_TARGET_TOTAL_CELLS || "12000000");
const DEFAULT_SHELL_FACTOR = Number(process.env.QUOTE_SHELL_FACTOR || "0.9");
const DEFAULT_SOLID_FACTOR = Number(process.env.QUOTE_SOLID_FACTOR || "0.88");
const LARGE_PART_RESOLUTION_FACTOR = Number(process.env.QUOTE_LARGE_PART_RESOLUTION_FACTOR || "0.85");
const MAX_LAYER_COUNT = Number(process.env.QUOTE_MAX_LAYER_COUNT || "2500");
const MAX_LAYER_CELLS = Number(process.env.QUOTE_MAX_LAYER_CELLS || "1000000");
const MAX_TRIANGLES = Number(process.env.QUOTE_MAX_TRIANGLES || "300000");

const DENSITY_G_CM3: Record<string, number> = {
  PLA: 1.24,
  PETG: 1.27,
  ABS: 1.04,
  ASA: 1.07,
  TPU: 1.21,
};

function triSignedVolume(tri: Triangle) {
  return dot(tri.a, cross(tri.b, tri.c)) / 6.0;
}

function triangleArea2D(seg: Segment2) {
  return seg.length;
}

function makeEmptyBounds(): Bounds {
  return {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    minZ: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
    maxZ: Number.NEGATIVE_INFINITY,
  };
}

function expandBounds(bounds: Bounds, p: Point3) {
  if (p.x < bounds.minX) bounds.minX = p.x;
  if (p.y < bounds.minY) bounds.minY = p.y;
  if (p.z < bounds.minZ) bounds.minZ = p.z;
  if (p.x > bounds.maxX) bounds.maxX = p.x;
  if (p.y > bounds.maxY) bounds.maxY = p.y;
  if (p.z > bounds.maxZ) bounds.maxZ = p.z;
}

function readMesh(filePath: string): MeshData {
  const mesh = openMesh(filePath, fs.readFileSync(filePath));
  const bounds = makeEmptyBounds();
  const triangles: Triangle[] = [];
  const retain = mesh.knownTriangleCount == null || mesh.knownTriangleCount <= MAX_TRIANGLES;
  let triangleCount = 0;
  let volumeMm3 = 0;
  mesh.visit(triangle => {
    triangleCount++;
    volumeMm3 += triSignedVolume(triangle);
    if (retain && triangleCount <= MAX_TRIANGLES) triangles.push(triangle);
    else if (triangles.length) triangles.length = 0;
  }, vertex => expandBounds(bounds, vertex));
  const empty = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
  // Large meshes can still be projected for support directly from their source bytes.
  const visitTriangles: VisitTriangles = triangles.length ? emit => triangles.forEach(emit) : mesh.visit;
  return { triangles, triangleCount, visitTriangles, volumeMm3: Math.abs(volumeMm3), bounds: Number.isFinite(bounds.minX) ? bounds : empty };
}

function estimateGridStep(bounds: Bounds, layerCount: number) {
  const width = Math.max(bounds.maxX - bounds.minX, DEFAULT_LINE_WIDTH_MM);
  const depth = Math.max(bounds.maxY - bounds.minY, DEFAULT_LINE_WIDTH_MM);
  const adaptive = Math.sqrt((width * depth * Math.max(layerCount, 1)) / Math.max(TARGET_TOTAL_CELLS, 1));
  const largePartFactor = width * depth > 40000 ? LARGE_PART_RESOLUTION_FACTOR : 1;
  return Math.max(DEFAULT_LINE_WIDTH_MM * 0.75, (width / 320) * largePartFactor, (depth / 320) * largePartFactor, adaptive * largePartFactor);
}

function segmentAtZ(tri: Triangle, z: number): Segment2 | null {
  const pts: Array<{ x: number; y: number }> = [];
  const eps = 1e-9;
  const edges: Array<[Point3, Point3]> = [
    [tri.a, tri.b],
    [tri.b, tri.c],
    [tri.c, tri.a],
  ];

  for (const [p1, p2] of edges) {
    const dz = p2.z - p1.z;
    if (Math.abs(dz) < eps) continue;
    const t = (z - p1.z) / dz;
    if (t < 0 || t >= 1) continue;
    const x = p1.x + (p2.x - p1.x) * t;
    const y = p1.y + (p2.y - p1.y) * t;
    if (!pts.some((p) => Math.abs(p.x - x) < eps && Math.abs(p.y - y) < eps)) {
      pts.push({ x, y });
    }
  }

  if (pts.length !== 2) return null;
  const dx = pts[1].x - pts[0].x;
  const dy = pts[1].y - pts[0].y;
  const length = Math.hypot(dx, dy);
  return length > eps ? { x1: pts[0].x, y1: pts[0].y, x2: pts[1].x, y2: pts[1].y, length } : null;
}

function createLayerSegmentBuilder(triangles: Triangle[]) {
  // Sweep upward through the mesh. Typed arrays bound the index to 32 bytes per triangle;
  // the active linked list avoids allocating a triangle list for every layer.
  const minZs = new Float64Array(triangles.length);
  const maxZs = new Float64Array(triangles.length);
  const indices = new Uint32Array(triangles.length);
  let count = 0;
  for (let index = 0; index < triangles.length; index++) {
    const triangle = triangles[index];
    minZs[index] = Math.min(triangle.a.z, triangle.b.z, triangle.c.z);
    maxZs[index] = Math.max(triangle.a.z, triangle.b.z, triangle.c.z);
    if (maxZs[index] > minZs[index]) indices[count++] = index;
  }
  const starts = indices.subarray(0, count).sort((a, b) => minZs[a] - minZs[b]);
  const ends = starts.slice().sort((a, b) => maxZs[a] - maxZs[b]);
  const next = new Int32Array(triangles.length).fill(-1);
  const previous = new Int32Array(triangles.length).fill(-1);
  let head = -1;
  let nextStart = 0;
  let nextEnd = 0;

  return (z: number) => {
    while (nextStart < starts.length && minZs[starts[nextStart]] <= z) {
      const index = starts[nextStart++];
      next[index] = head;
      if (head !== -1) previous[head] = index;
      head = index;
    }
    while (nextEnd < ends.length && maxZs[ends[nextEnd]] <= z) {
      const index = ends[nextEnd++];
      if (previous[index] === -1) head = next[index];
      else next[previous[index]] = next[index];
      if (next[index] !== -1) previous[next[index]] = previous[index];
    }
    const segments: Segment2[] = [];
    let perimeter = 0;
    for (let index = head; index !== -1; index = next[index]) {
      const segment = segmentAtZ(triangles[index], z);
      if (!segment) continue;
      segments.push(segment);
      perimeter += triangleArea2D(segment);
    }
    return { segments, perimeter };
  };
}

function rasterizeLayer(segments: Segment2[], bounds: Bounds, step: number, nx: number, ny: number) {
  const occ = new Uint8Array(nx * ny);
  let occupied = 0;

  for (let row = 0; row < ny; row++) {
    const y = bounds.minY + (row + 0.5) * step;
    const xs: number[] = [];

    for (const seg of segments) {
      const minY = Math.min(seg.y1, seg.y2);
      const maxY = Math.max(seg.y1, seg.y2);
      const dy = seg.y2 - seg.y1;
      if (Math.abs(dy) < 1e-9 || y < minY || y >= maxY) continue;
      const t = (y - seg.y1) / dy;
      xs.push(seg.x1 + (seg.x2 - seg.x1) * t);
    }

    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const start = Math.min(xs[i], xs[i + 1]);
      const end = Math.max(xs[i], xs[i + 1]);
      const colStart = Math.max(0, Math.ceil((start - bounds.minX) / step - 0.5));
      const colEnd = Math.min(nx - 1, Math.floor((end - bounds.minX) / step - 0.5));
      for (let col = colStart; col <= colEnd; col++) {
        const idx = row * nx + col;
        if (!occ[idx]) {
          occ[idx] = 1;
          occupied++;
        }
      }
    }
  }

  return { occ, areaMm2: occupied * step * step };
}

function erodeMask(src: Uint8Array, nx: number, ny: number, iterations: number) {
  let current = src.slice();
  for (let iter = 0; iter < iterations; iter++) {
    const next = new Uint8Array(nx * ny);
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const idx = y * nx + x;
        if (!current[idx]) continue;
        let keep = 1;
        for (let oy = -1; oy <= 1 && keep; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (!current[(y + oy) * nx + (x + ox)]) {
              keep = 0;
              break;
            }
          }
        }
        if (keep) next[idx] = 1;
      }
    }
    current = next;
  }
  return current;
}

function estimateVolumeFallback(mesh: MeshData, density: number, fallbackReason: string): ModelEstimate {
  const gramsSolid = (mesh.volumeMm3 / 1000.0) * density;
  return {
    volumeMm3: mesh.volumeMm3,
    modelGrams: gramsSolid * DEFAULT_FILL_FACTOR,
    source: "volume",
    fallbackReason,
    infillDensity: DEFAULT_FILL_FACTOR,
  };
}

function estimatePseudoSlice(mesh: MeshData, density: number): ModelEstimate | null {
  if (mesh.triangleCount > MAX_TRIANGLES) return estimateVolumeFallback(mesh, density, "pseudo_skipped_too_many_triangles");
  if (mesh.triangles.length === 0) return null;
  const height = mesh.bounds.maxZ - mesh.bounds.minZ;
  if (height <= 0) return null;

  const layerCount = Math.max(1, Math.ceil(height / DEFAULT_LAYER_HEIGHT_MM));
  const xyStep = estimateGridStep(mesh.bounds, layerCount);
  const width = Math.max(mesh.bounds.maxX - mesh.bounds.minX, xyStep);
  const depth = Math.max(mesh.bounds.maxY - mesh.bounds.minY, xyStep);
  const nx = Math.max(1, Math.ceil(width / xyStep));
  const ny = Math.max(1, Math.ceil(depth / xyStep));
  if (layerCount > MAX_LAYER_COUNT) return estimateVolumeFallback(mesh, density, "pseudo_skipped_too_many_layers");
  if (nx * ny > MAX_LAYER_CELLS) return estimateVolumeFallback(mesh, density, "pseudo_skipped_grid_too_dense");
  const erosionSteps = Math.max(1, Math.round((DEFAULT_WALL_COUNT * DEFAULT_LINE_WIDTH_MM) / xyStep));

  const occupancies: Uint8Array[] = [];
  const buildLayerSegments = createLayerSegmentBuilder(mesh.triangles);
  for (let layer = 0; layer < layerCount; layer++) {
    const z = Math.min(mesh.bounds.maxZ - 1e-6, mesh.bounds.minZ + (layer + 0.5) * DEFAULT_LAYER_HEIGHT_MM);
    const { segments } = buildLayerSegments(z);
    occupancies.push(rasterizeLayer(segments, mesh.bounds, xyStep, nx, ny).occ);
  }

  let shellVolumeMm3 = 0;
  let solidVolumeMm3 = 0;
  let infillVolumeMm3 = 0;
  const voxelVolume = xyStep * xyStep * DEFAULT_LAYER_HEIGHT_MM;

  for (let layer = 0; layer < layerCount; layer++) {
    const occ = occupancies[layer];
    const core = erodeMask(occ, nx, ny, erosionSteps);

    for (let idx = 0; idx < occ.length; idx++) {
      if (!occ[idx]) continue;
      if (!core[idx]) {
        shellVolumeMm3 += voxelVolume;
        continue;
      }

      let isSolid = false;
      for (let d = 1; d <= DEFAULT_TOP_BOTTOM_LAYERS && !isSolid; d++) {
        const below = layer - d;
        const above = layer + d;
        if (below < 0 || !occupancies[below][idx] || above >= layerCount || !occupancies[above][idx]) {
          isSolid = true;
        }
      }

      if (isSolid) solidVolumeMm3 += voxelVolume;
      else infillVolumeMm3 += voxelVolume * DEFAULT_INFILL_DENSITY;
    }
  }

  shellVolumeMm3 *= DEFAULT_SHELL_FACTOR;
  solidVolumeMm3 *= DEFAULT_SOLID_FACTOR;
  const pseudoVolumeMm3 = shellVolumeMm3 + solidVolumeMm3 + infillVolumeMm3;
  return {
    volumeMm3: mesh.volumeMm3,
    modelGrams: (pseudoVolumeMm3 / 1000.0) * density,
    source: "pseudo",
    layerCount,
    layerHeight: DEFAULT_LAYER_HEIGHT_MM,
    xyStep,
    wallCount: DEFAULT_WALL_COUNT,
    topBottomLayers: DEFAULT_TOP_BOTTOM_LAYERS,
    infillDensity: DEFAULT_INFILL_DENSITY,
    shellVolumeMm3,
    solidVolumeMm3,
    infillVolumeMm3,
    shellFactor: DEFAULT_SHELL_FACTOR,
    solidFactor: DEFAULT_SOLID_FACTOR,
  };
}

export function estimateFromFile(filePath: string, material: string): VolumeResult {
  const mesh = readMesh(filePath);
  if (!mesh.triangleCount || !Number.isFinite(mesh.volumeMm3)) {
    throw new RequestError("Kunde inte läsa någon giltig 3D-modell ur filen. Exportera den som STL eller OBJ och försök igen.");
  }
  const { minX, minY, minZ, maxX, maxY, maxZ } = mesh.bounds;
  const dimensionsMm: DimensionsMm = [maxX - minX, maxY - minY, maxZ - minZ];
  const density = DENSITY_G_CM3[(material || "PLA").toUpperCase()] ?? DENSITY_G_CM3.PLA;
  let model: ModelEstimate | null = null;
  try {
    model = estimatePseudoSlice(mesh, density);
  } catch (error) {
    console.error("Pseudo slicer failed, falling back to volume estimate:", error);
  }
  model ??= estimateVolumeFallback(mesh, density, "pseudo_slicer_failed");
  let support: ReturnType<typeof estimateSupport> = null;
  try {
    support = estimateSupport(mesh.visitTriangles, mesh.bounds, DEFAULT_LAYER_HEIGHT_MM, DEFAULT_LINE_WIDTH_MM);
  } catch (error) {
    console.error("Could not estimate support for the model:", error);
  }
  const supportGrams = support ? support.volumeMm3 / 1000 * density : null;
  const modelGrams = model.modelGrams <= 0 ? MIN_GRAMS_PER_FILE : model.modelGrams;
  const filamentGrams = modelGrams + (supportGrams ?? 0);
  return { ...model, dimensionsMm, modelGrams, supportGrams, buildDirection: support?.up ?? null,
    filamentGrams, grams: Math.max(filamentGrams, MIN_GRAMS_PER_FILE) };
}
