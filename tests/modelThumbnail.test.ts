import { openMesh } from "../src/lib/meshReader";
import { rasterizeThumbnail, THUMBNAIL_SIZE } from "../src/lib/thumbnailRaster";
import { makeBoxFixture } from "./helpers/meshFixtures";

test("the three supported mesh encodings produce the same isometric thumbnail", () => {
  const obj = "v 0 0 0\nv 4 0 0\nv 0 2 3\nf -3//1 -2//1 -1//1";
  const ascii = "solid s\nfacet normal 0 0 0\nouter loop\nvertex 0 0 0\nvertex 4 0 0\nvertex 0 2 3\nendloop\nendfacet\nendsolid s";
  const binary = Buffer.alloc(134);
  binary.write("solid s");
  binary.writeUInt32LE(1, 80);
  [0, 0, 0, 4, 0, 0, 0, 2, 3].forEach((value, i) => binary.writeFloatLE(value, 96 + i * 4));
  const expected = rasterizeThumbnail(openMesh("part.stl", binary));
  expect(Buffer.from(rasterizeThumbnail(openMesh("part.STL", Buffer.from(ascii)))).equals(expected)).toBe(true);
  expect(Buffer.from(rasterizeThumbnail(openMesh("part.obj", Buffer.from(obj)))).equals(expected)).toBe(true);
  expect(expected.some(shade => shade > 0)).toBe(true);
});

test("a solid has three lit faces, a transparent margin and stable occlusion in either face order", () => {
  const source = openMesh("box.stl", makeBoxFixture(2, [10, 10, 10]));
  const light = rasterizeThumbnail(source);
  expect(light).toHaveLength(THUMBNAIL_SIZE ** 2);
  expect(light.subarray(0, THUMBNAIL_SIZE).every(pixel => pixel === 0)).toBe(true);
  expect(new Set(light).size).toBe(4);
  const reversed = rasterizeThumbnail({ visit(emit) {
    const triangles: Parameters<typeof emit>[0][] = [];
    source.visit(tri => triangles.push(tri));
    triangles.reverse().forEach(({ a, b, c }) => emit({ a, b: c, c: b }));
  } });
  // Shared-edge pixels can be covered by either of two equally close faces.
  expect(light.filter((pixel, i) => pixel !== reversed[i]).length).toBeLessThan(THUMBNAIL_SIZE);
});

test("a point-only OBJ cannot produce a misleading thumbnail", () => {
  expect(() => rasterizeThumbnail(openMesh("points.obj", Buffer.from("v 1 2 3\np 1")))).toThrow();
});

test("a sheet seen edge-on has a visible silhouette from an alternate isometric corner", () => {
  const sheet = openMesh("sheet.obj", Buffer.from("v 0 0 0\nv 5 -5 0\nv 0 0 5\nf 1 2 3"));
  expect(rasterizeThumbnail(sheet).filter(pixel => pixel > 0).length).toBeGreaterThan(1000);
});
