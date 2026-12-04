import { cross, dot, type Bounds, type Point3, type VisitTriangles } from "./meshReader";

type Crossing = { z: number; slopeSquared: number; winding: number };
type Projection = {
  columns: Crossing[][]; nx: number; ny: number; stepX: number; stepY: number; minZ: number; maxZ: number;
  fitsPrinter: boolean;
};
type Placement = { volumeMm3: number; up: Point3; stable: boolean; fitsPrinter: boolean; contactArea: number };
type FootprintBand = { minX: number; maxX: number; minY: number; maxY: number };

// The workshop's P1S process supports undersides up to 30° from horizontal.
const MAX_OVERHANG_SLOPE_SQUARED = Math.tan(Math.PI / 6) ** 2;
const MAX_FACE_AXES = 8;
const MAX_CROSSINGS = 200_000;
const FIT_TOLERANCE_MM = 1e-5;
const gridFull = Symbol("support projection full");
const X = { x: 1, y: 0, z: 0 }, Y = { x: 0, y: 1, z: 0 }, Z = { x: 0, y: 0, z: 1 };

function scale(p: Point3, factor: number): Point3 {
  return { x: p.x * factor, y: p.y * factor, z: p.z * factor };
}

// Usable P1S dimensions from pack_plates in scripts/build_order_3mf.py. The
// shorter side can face the excluded corner when turning a part on the plate.
function fitsPlate(width: number, depth: number) {
  return Math.max(width, depth) <= 246 + FIT_TOLERANCE_MM && Math.min(width, depth) <= 228 + FIT_TOLERANCE_MM;
}

function fitsTurnedPlate(bands: FootprintBand[]) {
  for (let angle = 0; angle < 90; angle += 5) {
    const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const band of bands) {
      if (!band) continue;
      minX = Math.min(minX, band.minX * c - band.maxY * s);
      maxX = Math.max(maxX, band.maxX * c - band.minY * s);
      minY = Math.min(minY, band.minX * s + band.minY * c);
      maxY = Math.max(maxY, band.maxX * s + band.maxY * c);
    }
    if (fitsPlate(maxX - minX, maxY - minY)) return true;
  }
  return false;
}

// Group parallel facets by area so tessellating one flat face into thousands of
// triangles doesn't change its importance. Keep a real face normal in each bin.
function faceAxes(visitTriangles: VisitTriangles) {
  const bins = new Map<number, { axis: Point3; area: number; largest: number }>();
  const bin = (v: number) => Math.round(v * 16) + 16;
  visitTriangles(({ a, b, c }) => {
    const normal = cross({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z });
    const area = Math.sqrt(dot(normal, normal)); // Twice the area, sufficient for ranking.
    if (!area || !Number.isFinite(area)) return;
    const dominant = Math.max(Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z));
    const component = Math.abs(normal.x) === dominant ? normal.x : Math.abs(normal.y) === dominant ? normal.y : normal.z;
    const axis = scale(normal, Math.sign(component) / area);
    const key = (bin(axis.x) * 33 + bin(axis.y)) * 33 + bin(axis.z);
    const existing = bins.get(key);
    if (!existing) bins.set(key, { axis, area, largest: area });
    else {
      existing.area += area;
      if (area > existing.largest) { existing.axis = axis; existing.largest = area; }
    }
  });
  return [...bins.values()].sort((a, b) => b.area - a.area).map(bin => bin.axis);
}

// Only transitions between air and material can start or stop support. Signed
// crossings merge intersecting shells and preserve oppositely wound cavities.
// With inconsistent normals, retain the even/odd sections of the sorted ray.
function mergeSolidSections(hits: Crossing[]) {
  hits.sort((a, b) => a.z - b.z);
  if (hits.length <= 2 || hits.reduce((sum, hit) => sum + hit.winding, 0) !== 0) return;
  let winding = 0, write = 0, i = 0;
  while (i < hits.length) {
    const surface = hits[i], wasAir = winding === 0;
    do { winding += hits[i++].winding; }
    while (i < hits.length && hits[i].z - surface.z < 1e-6);
    if (wasAir !== (winding === 0)) hits[write++] = surface;
  }
  hits.length = write;
}

// Intersect the mesh with a grid of vertical rays. Half-open scanlines give a
// shared triangle edge to exactly one face.
function project(visitTriangles: VisitTriangles, bounds: Bounds, up: Point3, lineWidth: number, gridSize: number): Projection | null {
  const horizontal = cross(Math.abs(up.z) > 0.9 ? Y : Z, up);
  const right = scale(horizontal, 1 / Math.sqrt(dot(horizontal, horizontal)));
  const back = cross(up, right);
  const width = bounds.maxX - bounds.minX, depth = bounds.maxY - bounds.minY, height = bounds.maxZ - bounds.minZ;
  const extent = (p: Point3) => Math.abs(p.x) * width + Math.abs(p.y) * depth + Math.abs(p.z) * height;
  const spanX = extent(right), spanY = extent(back);
  if (!(spanX > 0 && spanY > 0 && Number.isFinite(spanX) && Number.isFinite(spanY))) return null;
  const nx = Math.max(1, Math.min(gridSize, Math.ceil(spanX / lineWidth)));
  const ny = Math.max(1, Math.min(gridSize, Math.ceil(spanY / lineWidth)));
  const stepX = spanX / nx, stepY = spanY / ny;
  const cx = bounds.minX + width / 2, cy = bounds.minY + depth / 2, cz = bounds.minZ + height / 2;
  // Only collect the footprint for parts whose bounding box might exceed the
  // plate. A box around each row of vertices bounds all in-plane rotations.
  const bands: FootprintBand[] | null = fitsPlate(spanX, spanY) ? null : new Array(ny);
  function local(p: Point3) {
    const x = p.x - cx, y = p.y - cy, z = p.z - cz;
    const u = x * right.x + y * right.y + z * right.z, v = x * back.x + y * back.y + z * back.z;
    const row = v / stepY + ny / 2;
    if (bands) {
      const index = Math.max(0, Math.min(ny - 1, Math.floor(row)));
      const band = bands[index];
      if (!band) bands[index] = { minX: u, maxX: u, minY: v, maxY: v };
      else {
        band.minX = Math.min(band.minX, u); band.maxX = Math.max(band.maxX, u);
        band.minY = Math.min(band.minY, v); band.maxY = Math.max(band.maxY, v);
      }
    }
    return { x: u / stepX + nx / 2, y: row, z: x * up.x + y * up.y + z * up.z };
  }
  let minZ = Infinity, maxZ = -Infinity, crossings = 0;
  const columns = Array.from({ length: nx * ny }, (): Crossing[] => []);
  visitTriangles(triangle => {
    const p = local(triangle.a), q = local(triangle.b), r = local(triangle.c);
    let a = p, b = q, c = r;
    minZ = Math.min(minZ, a.z, b.z, c.z);
    maxZ = Math.max(maxZ, a.z, b.z, c.z);
    if (a.y > b.y) [a, b] = [b, a];
    if (b.y > c.y) [b, c] = [c, b];
    if (a.y > b.y) [a, b] = [b, a];
    const first = Math.max(0, Math.ceil(a.y - 0.5)), end = Math.min(ny, Math.ceil(c.y - 0.5));
    if (first >= end) return;
    const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
    const dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z;
    const det = bx * dy - by * dx;
    if (Math.abs(det) < 1e-12) return;
    const winding = Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    const dzdx = (bz * dy - dz * by) / det, dzdy = (bx * dz - dx * bz) / det;
    const slopeSquared = (dzdx / stepX) ** 2 + (dzdy / stepY) ** 2;
    for (let row = first; row < end; row++) {
      const y = row + 0.5;
      const x1 = a.x + dx * (y - a.y) / dy;
      const x2 = y < b.y ? a.x + bx * (y - a.y) / by : b.x + (c.x - b.x) * (y - b.y) / (c.y - b.y);
      const left = Math.max(0, Math.ceil(Math.min(x1, x2) - 0.5));
      const limit = Math.min(nx, Math.ceil(Math.max(x1, x2) - 0.5));
      crossings += Math.max(0, limit - left);
      if (crossings > MAX_CROSSINGS) throw gridFull;
      for (let col = left; col < limit; col++) {
        columns[row * nx + col].push({ z: a.z + (col + 0.5 - a.x) * dzdx + (y - a.y) * dzdy, slopeSquared, winding });
      }
    }
  });
  let open = 0, closed = 0;
  for (const hits of columns) {
    if (!hits.length) continue;
    if (hits.length % 2) { hits.length = 0; open++; }
    else { mergeSolidSections(hits); if (hits.length) closed++; }
  }
  if (!closed || open > closed * 0.05 || !(maxZ > minZ)) return null;
  const fitsPrinter = maxZ - minZ <= 250 + FIT_TOLERANCE_MM && (!bands || fitsTurnedPlate(bands));
  return { columns, nx, ny, stepX, stepY, minZ, maxZ, fitsPrinter };
}

// Even a printable slope needs an anchor if it starts at a tip in midair.
// Look for an adjacent section that was already growing from a lower layer.
function startsInAir(grid: Projection, col: number, row: number, underside: number, signedLayer: number) {
  const sign = Math.sign(signedLayer);
  for (let y = Math.max(0, row - 1); y <= Math.min(grid.ny - 1, row + 1); y++) {
    for (let x = Math.max(0, col - 1); x <= Math.min(grid.nx - 1, col + 1); x++) {
      if (x === col && y === row) continue;
      const hits = grid.columns[y * grid.nx + x];
      for (let i = 0; i < hits.length; i += 2) {
        const bottom = sign > 0 ? hits[i].z : hits[i + 1].z;
        const top = sign > 0 ? hits[i + 1].z : hits[i].z;
        if (sign * (underside - bottom) > 1e-6 && sign * (top - underside + signedLayer) >= 0) return false;
      }
    }
  }
  return true;
}

// The projected center of mass must lie inside the convex hull of the first
// layer's contact patches. Chords between bed rows span that hull at centerY.
function balancesOnBed(left: Float64Array, right: Float64Array, centerX: number, centerY: number) {
  let minX = Infinity, maxX = -Infinity;
  for (let low = 0; low < left.length && low <= centerY; low++) {
    if (!Number.isFinite(left[low])) continue;
    for (let high = Math.ceil(centerY); high < left.length; high++) {
      if (!Number.isFinite(left[high])) continue;
      const t = high === low ? 0 : (centerY - low) / (high - low);
      minX = Math.min(minX, left[low] + (left[high] - left[low]) * t);
      maxX = Math.max(maxX, right[low] + (right[high] - right[low]) * t);
    }
  }
  return centerX >= minX && centerX <= maxX;
}

function score(grid: Projection, up: Point3, sign: 1 | -1, layer: number, lineWidth: number): Placement | null {
  const bed = sign === 1 ? grid.minZ : grid.maxZ;
  // Effective extrusion fractions for sparse support and the two denser layers
  // at each model contact, using the profile's 2.5 mm and 0.5 mm spacings.
  const fill = lineWidth / (lineWidth + 2.5), interfaceFill = lineWidth / (lineWidth + 0.5);
  let supportHeight = 0, contact = 0, footprint = 0, thicknessSum = 0, momentX = 0, momentY = 0;
  const left = new Float64Array(grid.ny + 1).fill(Infinity);
  const right = new Float64Array(grid.ny + 1).fill(-Infinity);
  for (let index = 0; index < grid.columns.length; index++) {
    const hits = grid.columns[index];
    if (!hits.length) continue;
    const x = index % grid.nx, y = Math.floor(index / grid.nx);
    footprint++;
    let landing = bed;
    const first = sign === 1 ? 0 : hits.length - 1;
    if (Math.abs(hits[first].z - bed) <= layer) {
      contact++;
      for (let edge = y; edge <= y + 1; edge++) {
        left[edge] = Math.min(left[edge], x);
        right[edge] = Math.max(right[edge], x + 1);
      }
    }
    for (let i = first; i >= 0 && i < hits.length; i += 2 * sign) {
      const underside = hits[i], top = hits[i + sign].z;
      const thickness = sign * (top - underside.z);
      if (thickness <= 0) continue;
      thicknessSum += thickness;
      momentX += x * thickness; momentY += y * thickness;
      const modelContacts = landing === bed ? 1 : 2;
      const gap = sign * (underside.z - landing) - modelContacts * layer;
      landing = top;
      if (gap <= 1e-6) continue;
      if (underside.slopeSquared > MAX_OVERHANG_SLOPE_SQUARED && !startsInAir(grid, x, y, underside.z, sign * layer)) continue;
      const contactHeight = Math.min(gap, 2 * modelContacts * layer);
      supportHeight += (gap - contactHeight) * fill + contactHeight * interfaceFill;
    }
  }
  if (!(thicknessSum > 0) || !Number.isFinite(thicknessSum)) return null;
  const stable = contact >= 0.02 * footprint && balancesOnBed(left, right, momentX / thicknessSum + 0.5, momentY / thicknessSum + 0.5);
  const area = grid.stepX * grid.stepY;
  return { volumeMm3: supportHeight * area, up: scale(up, sign), stable, fitsPrinter: grid.fitsPrinter, contactArea: contact * area };
}

function betterPlacement(pose: Placement, previous: Placement | null) {
  if (!previous) return true;
  if (pose.fitsPrinter !== previous.fitsPrinter) return pose.fitsPrinter;
  if (pose.stable !== previous.stable) return pose.stable;
  if (pose.volumeMm3 !== previous.volumeMm3) return pose.volumeMm3 < previous.volumeMm3;
  return pose.contactArea > previous.contactArea;
}

export function estimateSupport(visitTriangles: VisitTriangles, bounds: Bounds, layer: number, lineWidth: number): Placement | null {
  let best: Placement | null = null;
  function evaluate(axis: Point3) {
    for (const resolution of [64, 24]) {
      let grid: Projection | null;
      try { grid = project(visitTriangles, bounds, axis, lineWidth, resolution); }
      catch (error) { if (error === gridFull) continue; throw error; }
      if (!grid) return;
      for (const sign of [1, -1] as const) {
        const pose = score(grid, axis, sign, layer, lineWidth);
        if (pose && betterPlacement(pose, best)) best = pose;
      }
      return;
    }
  }
  const axes = [Z, X, Y];
  for (const axis of axes) {
    evaluate(axis);
    if (best?.fitsPrinter && best.stable && best.volumeMm3 === 0) return best;
  }
  for (const axis of faceAxes(visitTriangles)) {
    if (axes.some(other => Math.abs(dot(axis, other)) > 1 - 1e-8)) continue;
    axes.push(axis);
    evaluate(axis);
    if ((best?.fitsPrinter && best.stable && best.volumeMm3 === 0) || axes.length >= 3 + MAX_FACE_AXES) break;
  }
  // Only report a support-free print when a stable placement fits the printer.
  return best?.volumeMm3 === 0 && !(best.stable && best.fitsPrinter) ? null : best;
}
