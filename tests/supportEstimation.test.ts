import fs from "fs";
import os from "os";
import path from "path";
import { estimateFromFile } from "../src/lib/estimation";
import { openMesh, type Point3, type Triangle } from "../src/lib/meshReader";
import { makeBoxFixture } from "./helpers/meshFixtures";

type Cell = (x: number, y: number, z: number) => boolean;
const frame: Cell = (x, y, z) => Number(x !== 1) + Number(y !== 1) + Number(z !== 1) >= 2;
const pedestal: Cell = (x, y, z) => z === 2 || (x === 1 && y === 1);
let directory: string;
beforeAll(() => { directory = fs.mkdtempSync(path.join(os.tmpdir(), "carls3d-support-")); });
afterAll(() => {
  if (path.dirname(directory) !== path.resolve(os.tmpdir())) throw new Error("Unexpected test directory");
  fs.rmSync(directory, { recursive: true, force: true });
});

// Build a closed solid from adjoining cubes, emitting only its exterior faces.
function writeShape(file: string, filled: Cell, size: number, rotate = false, reverse = false) {
  const vertices: Point3[] = [];
  function occupied(x: number, y: number, z: number) {
    return [x, y, z].every(v => v >= 0 && v < 3) && filled(x, y, z);
  }
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) {
    if (!occupied(x, y, z)) continue;
    for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
      const neighbor = [x, y, z];
      neighbor[axis] += sign;
      if (occupied(neighbor[0], neighbor[1], neighbor[2])) continue;
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => {
        const p = [x, y, z];
        p[axis] += sign === 1 ? 1 : 0;
        p[(axis + 1) % 3] += u;
        p[(axis + 2) % 3] += v;
        const [px, py, pz] = p.map(n => size * n);
        if (!rotate) return { x: px, y: py, z: pz };
        const h = Math.sin(0.37) * py + Math.cos(0.37) * pz;
        return { x: Math.cos(0.23) * px + Math.sin(0.23) * h - 110, y: Math.cos(0.37) * py - Math.sin(0.37) * pz + 70,
          z: -Math.sin(0.23) * px + Math.cos(0.23) * h - 45 };
      });
      if ((sign === -1) !== reverse) corners.reverse();
      vertices.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
    }
  }
  const filename = path.join(directory, file);
  if (file.endsWith(".obj")) {
    const lines = vertices.map(p => `v ${p.x} ${p.y} ${p.z}`);
    for (let i = 0; i < vertices.length; i += 3) lines.push(`f ${i + 1} ${i + 2} ${i + 3}`);
    fs.writeFileSync(filename, lines.join("\n"));
  } else {
    const count = vertices.length / 3;
    const binary = Buffer.alloc(84 + count * 50);
    binary.writeUInt32LE(count, 80);
    vertices.forEach((p, i) => {
      const off = 84 + Math.floor(i / 3) * 50 + 12 + i % 3 * 12;
      binary.writeFloatLE(p.x, off); binary.writeFloatLE(p.y, off + 4); binary.writeFloatLE(p.z, off + 8);
    });
    fs.writeFileSync(filename, binary);
  }
  return filename;
}

test("turns an upside-down pedestal onto its broad base without charging for its uploaded overhangs", () => {
  const result = estimateFromFile(writeShape("stand.stl", pedestal, 5), "PLA");
  expect(result.buildDirection?.z).toBe(-1);
  expect(result.supportGrams).toBe(0);
  expect(result.filamentGrams).toBe(result.modelGrams);
});

test("finds a stable face on a tilted, translated model with reversed winding", () => {
  const result = estimateFromFile(writeShape("tilted.obj", pedestal, 5, true, true), "PETG");
  expect(result.supportGrams).toBe(0);
  const { x, y, z } = result.buildDirection!;
  expect(Math.max(Math.abs(x), Math.abs(y), Math.abs(z))).toBeLessThan(0.999);
});

test("prices sparse supports in the open frame from its lower rails to the undersides of its upper rails", () => {
  const size = 14;
  const result = estimateFromFile(writeShape("frame.stl", frame, size), "PLA");
  // Four horizontal rails, each with a square opening underneath. There is a
  // 0.2 mm release gap and two denser 0.2 mm interface layers at each end.
  const expected = 4 * size ** 2 * ((size - 1.2) * 0.45 / 2.95 + 0.8 * 0.45 / 0.95) / 1000 * 1.24;
  expect(result.supportGrams).toBeGreaterThan(expected * 0.9);
  expect(result.supportGrams).toBeLessThan(expected * 1.1);
  expect(result.filamentGrams).toBe(result.modelGrams + result.supportGrams);
  expect(result.grams).toBe(result.filamentGrams);
});

test("the workshop's automatic support profile also consumes some filament under short frame openings", () => {
  const result = estimateFromFile(writeShape("bridge.stl", frame, 5), "PLA");
  expect(result.supportGrams).toBeGreaterThan(0);
  expect(result.supportGrams).toBeLessThan(1);
  expect(result.filamentGrams).toBeLessThan(5);
  expect(result.grams).toBe(5);
});

test("chooses a placement that fits the P1S when the uploaded model is too tall", () => {
  const filename = path.join(directory, "tall.stl");
  fs.writeFileSync(filename, makeBoxFixture(1, [10, 10, 270]));
  const result = estimateFromFile(filename, "PLA");
  expect(result.buildDirection?.z).toBe(0);
  expect(result.supportGrams).toBe(0);
});

test("a point that starts in midair needs an anchor even when all its sides are printable slopes", () => {
  const triangles: Triangle[] = [];
  openMesh("base.stl", makeBoxFixture(1, [20, 20, 20])).visit(tri => triangles.push(tri));
  // An octahedron beside and above the base in all three coordinate directions.
  for (const dx of [-5, 5]) for (const dy of [-5, 5]) for (const dz of [-5, 5]) {
    const a = { x: 30 + dx, y: 33, z: 40 }, b = { x: 30, y: 33 + dy, z: 40 }, c = { x: 30, y: 33, z: 40 + dz };
    triangles.push(dx * dy * dz > 0 ? { a, b, c } : { a, b: c, c: b });
  }
  const facets = triangles.map(({ a, b, c }) => ["facet normal 0 0 0", "outer loop",
    ...[a, b, c].map(p => `vertex ${p.x} ${p.y} ${p.z}`), "endloop", "endfacet"].join("\n"));
  const filename = path.join(directory, "island.stl");
  fs.writeFileSync(filename, ["solid island", ...facets, "endsolid island"].join("\n"));
  expect(estimateFromFile(filename, "PLA").supportGrams).toBeGreaterThan(0);
});

test("marks an open sheet as unassessed rather than deciding that it needs no support", () => {
  const filename = path.join(directory, "sheet.obj");
  fs.writeFileSync(filename, "v 0 0 0\nv 5 0 0\nv 0 5 0\nf 1 2 3\n");
  expect(estimateFromFile(filename, "PLA")).toMatchObject({ supportGrams: null, buildDirection: null, grams: 5 });
});

test("internal shells merged into a solid do not create a fictitious support gap", () => {
  const outer = makeBoxFixture(1, [30, 30, 30]);
  const inner = makeBoxFixture(1, [20, 20, 20]);
  for (let off = 84; off < inner.length; off += 50) {
    for (let coord = off + 12; coord < off + 48; coord += 4) inner.writeFloatLE(inner.readFloatLE(coord) + 5, coord);
  }
  function nested() {
    const file = path.join(directory, "nested.stl");
    const binary = Buffer.concat([outer, inner.subarray(84)]);
    binary.writeUInt32LE(24, 80);
    fs.writeFileSync(file, binary);
    return estimateFromFile(file, "PLA");
  }
  expect(nested().supportGrams).toBe(0);
  for (let off = 84; off < inner.length; off += 50) {
    const b = Buffer.from(inner.subarray(off + 24, off + 36));
    inner.copy(inner, off + 24, off + 36, off + 48);
    b.copy(inner, off + 36);
  }
  expect(nested().supportGrams).toBeGreaterThan(0);
});

test("the triangle-limited volume fallback still measures the actual rotated mesh for support", () => {
  const limit = process.env.QUOTE_MAX_TRIANGLES;
  process.env.QUOTE_MAX_TRIANGLES = "1";
  try {
    jest.isolateModules(() => {
      const { estimateFromFile: estimate } = require("../src/lib/estimation");
      const plain = estimate(writeShape("plain-frame.stl", frame, 14), "PLA");
      const rotated = estimate(writeShape("rotated-frame.stl", frame, 14, true, true), "ABS");
      expect(rotated.source).toBe("volume");
      expect(plain.supportGrams).toBeGreaterThan(0);
      expect(rotated.supportGrams / plain.supportGrams).toBeCloseTo(1.04 / 1.24, 1);
      expect(rotated.grams).toBe(rotated.modelGrams + rotated.supportGrams);
    });
  } finally {
    if (limit === undefined) delete process.env.QUOTE_MAX_TRIANGLES;
    else process.env.QUOTE_MAX_TRIANGLES = limit;
  }
});
