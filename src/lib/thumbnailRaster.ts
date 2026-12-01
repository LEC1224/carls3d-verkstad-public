import type { Point3, TriangleSource } from "./meshReader";

export const THUMBNAIL_SIZE = 176;
const invRoot2 = 1 / Math.sqrt(2);
const invRoot6 = 1 / Math.sqrt(6);

// Orthographic view from (1, -1, 1), with the print's Z axis pointing up.
function project(p: Point3) {
  return { x: (p.x + p.y) * invRoot2, y: (p.x - p.y - 2 * p.z) * invRoot6, depth: p.x - p.y + p.z };
}

function renderProjection(mesh: TriangleSource): Uint8Array {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let projectedWork = 0;
  mesh.visit(({ a, b, c }) => {
    const p = project(a), q = project(b), r = project(c);
    const left = Math.min(p.x, q.x, r.x), right = Math.max(p.x, q.x, r.x);
    const top = Math.min(p.y, q.y, r.y), bottom = Math.max(p.y, q.y, r.y);
    minX = Math.min(minX, left); maxX = Math.max(maxX, right);
    minY = Math.min(minY, top); maxY = Math.max(maxY, bottom);
    projectedWork += (right - left) * (bottom - top);
  });
  const size = THUMBNAIL_SIZE;
  const extent = Math.max(maxX - minX, maxY - minY);
  if (!Number.isFinite(extent) || extent <= 0) throw new Error("Empty projection");
  const scale = size * 0.84 / extent;
  const offsetX = (size - (maxX - minX) * scale) / 2;
  const offsetY = (size - (maxY - minY) * scale) / 2;
  const light = new Uint8Array(size * size); // Zero is transparent. The other values encode surface lighting.
  const depth = new Float64Array(size * size).fill(-Infinity);
  // Only highly overlapping geometry needs sampling at this resolution.
  const stride = Math.max(1, Math.ceil(projectedWork * scale * scale / 24_000_000));
  let index = 0;
  mesh.visit(({ a, b, c }) => {
    if (index++ % stride) return;
    const p = project(a), q = project(b), r = project(c);
    const x = (p.x - minX) * scale + offsetX, y = (p.y - minY) * scale + offsetY;
    const ux = (q.x - p.x) * scale, uy = (q.y - p.y) * scale;
    const vx = (r.x - p.x) * scale, vy = (r.y - p.y) * scale;
    const area = ux * vy - uy * vx;
    if (Math.abs(area) < 1e-12) return;
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
    const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
    // Orient the normal toward the camera so reversed winding also renders correctly.
    const facing = Math.sign(nx - ny + nz);
    const lambert = facing * (-0.28 * nx - 0.50 * ny + 0.82 * nz) / Math.hypot(nx, ny, nz);
    const shade = 1 + Math.round(254 * Math.max(0, Math.min(1, lambert)));
    const left = Math.max(0, Math.ceil(x + Math.min(0, ux, vx) - 0.5));
    const right = Math.min(size - 1, Math.floor(x + Math.max(0, ux, vx) - 0.5));
    const top = Math.max(0, Math.ceil(y + Math.min(0, uy, vy) - 0.5));
    const bottom = Math.min(size - 1, Math.floor(y + Math.max(0, uy, vy) - 0.5));
    for (let row = top; row <= bottom; row++) {
      const dy = row + 0.5 - y;
      let u = ((left + 0.5 - x) * vy - dy * vx) / area;
      let v = (dy * ux - (left + 0.5 - x) * uy) / area;
      for (let col = left; col <= right; col++, u += vy / area, v -= uy / area) {
        if (u < -1e-8 || v < -1e-8 || u + v > 1 + 1e-8) continue;
        const z = p.depth + u * (q.depth - p.depth) + v * (r.depth - p.depth);
        const pixel = row * size + col;
        if (z > depth[pixel]) { depth[pixel] = z; light[pixel] = shade; }
      }
    }
  });
  return light;
}

export function rasterizeThumbnail(mesh: TriangleSource): Uint8Array {
  // A printable sheet can be edge-on from one isometric corner. Try the next
  // corner only if the first image would be completely transparent.
  const rotate = (p: Point3): Point3 => ({ x: -p.y, y: p.x, z: p.z });
  let view = mesh;
  for (let turn = 0; turn < 3; turn++) {
    const light = renderProjection(view);
    if (light.some(Boolean)) return light;
    const previous = view;
    view = { visit: emit => previous.visit(({ a, b, c }) => emit({ a: rotate(a), b: rotate(b), c: rotate(c) })) };
  }
  throw new Error("No visible faces");
}
