import { RequestError } from "./requestErrors";

export type Point3 = { x: number; y: number; z: number };
export type Triangle = { a: Point3; b: Point3; c: Point3 };
export type Bounds = { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
type VisitTriangle = (triangle: Triangle) => void;
export type VisitTriangles = (emit: VisitTriangle) => void;
type VisitVertex = (point: Point3) => void;

export type TriangleSource = {
  knownTriangleCount?: number;
  visit: (triangle: VisitTriangle, vertex?: VisitVertex) => void;
};

export function dot(a: Point3, b: Point3) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Point3, b: Point3): Point3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

function point(x: number, y: number, z: number): Point3 {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    throw new RequestError("3D-filen innehåller ogiltiga koordinater. Exportera modellen igen och försök på nytt.");
  }
  return { x, y, z };
}

function binaryStl(view: DataView, count: number): TriangleSource {
  if (84 + count * 50 !== view.byteLength) {
    throw new RequestError("STL-filen är skadad eller ofullständig. Exportera modellen igen och försök på nytt.");
  }
  function readPoint(offset: number) {
    return point(view.getFloat32(offset, true), view.getFloat32(offset + 4, true), view.getFloat32(offset + 8, true));
  }
  return { knownTriangleCount: count, visit(triangle, vertex) {
    for (let offset = 84; offset < view.byteLength; offset += 50) {
      const a = readPoint(offset + 12), b = readPoint(offset + 24), c = readPoint(offset + 36);
      vertex?.(a); vertex?.(b); vertex?.(c);
      triangle({ a, b, c });
    }
  } };
}

function asciiStl(text: string): TriangleSource {
  return { visit(triangle, vertex) {
    const corners: Point3[] = [];
    for (const [line] of text.matchAll(/[^\r\n]+/g)) {
      const match = line.trim().match(/^vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/i);
      if (!match) continue;
      corners.push(point(Number(match[1]), Number(match[2]), Number(match[3])));
      if (corners.length === 3) {
        const [a, b, c] = corners;
        vertex?.(a); vertex?.(b); vertex?.(c);
        triangle({ a, b, c });
        corners.length = 0;
      }
    }
  } };
}

function obj(text: string): TriangleSource {
  return { visit(triangle, vertex) {
    const positions: Point3[] = [];
    for (const [raw] of text.matchAll(/[^\r\n]+/g)) {
      const line = raw.trim();
      if (/^v\s/.test(line)) {
        const [, x, y, z] = line.split(/\s+/, 4);
        const p = point(Number(x), Number(y), Number(z));
        positions.push(p);
        vertex?.(p);
      } else if (/^f\s/.test(line)) {
        let a: Point3 | undefined, b: Point3 | undefined;
        let corner = 0;
        for (const [token] of line.slice(1).matchAll(/\S+/g)) {
          if (token.startsWith("#")) break;
          const index = parseInt(token, 10);
          const c = positions[index > 0 ? index - 1 : positions.length + index];
          if (corner === 0) a = c;
          else if (corner >= 2 && a && b && c) triangle({ a, b, c });
          b = c;
          corner++;
        }
      }
    }
  } };
}

// Keep the bytes for binary STL. Both passes of a thumbnail can visit a large mesh
// without expanding it into a second array of vertices or retaining its triangles.
export function openMesh(name: string, bytes: Uint8Array): TriangleSource {
  const decoder = new TextDecoder();
  if (/\.stl$/i.test(name)) {
    if (bytes.length >= 84) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const count = view.getUint32(80, true);
      if (84 + count * 50 === bytes.length || !/^\s*solid\b/i.test(decoder.decode(bytes.subarray(0, 80)))) {
        return binaryStl(view, count);
      }
    }
    return asciiStl(decoder.decode(bytes));
  }
  if (/\.obj$/i.test(name)) return obj(decoder.decode(bytes));
  return { knownTriangleCount: 0, visit() {} };
}
