import fs from "fs";
import path from "path";
import os from "os";
import { readPalette, saveColor } from "../src/lib/colorCatalog";
import { availableColors, ALL_COLORS } from "../src/lib/colors";
import { validateAvailableColors } from "../src/lib/inventory";

let directory: string;
beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "palette-"));
  jest.spyOn(process, "cwd").mockReturnValue(directory);
});
afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const glitz = { label: " Glitz Sapphire ", hex: "#123ABC", finish: "glitter", materials: ["PETG"] };

test("edits preserve ids, initial availability, ordering and per-material stock", async () => {
  const created = saveColor(glitz, true);
  expect(created).toMatchObject({ label: "Glitz Sapphire", hex: "#123abc" });
  const petg = [{ material: "PETG", color: "red", available: false }];
  expect(availableColors(readPalette(), petg, "PETG")).toEqual([created]);
  expect(availableColors(readPalette(), [], "PLA")).toEqual(ALL_COLORS);
  const updated = saveColor({ ...created, label: "Safir", finish: "matte", materials: ["PLA"] }, false);
  expect(updated.value).toBe(created.value);
  expect(availableColors(readPalette(), petg, "PETG")).toEqual([updated]);
  const stock = [...petg, { material: "PETG", color: created.value, available: false },
    { material: "PLA", color: created.value, available: true }];
  expect(availableColors(readPalette(), stock, "PETG")).toEqual([]);
  const db = { inventory: { findMany: async () => stock } } as any;
  const item = { material: "PLA", color: created.value };
  await expect(validateAvailableColors(db, [item])).resolves.toEqual([updated]);
  await expect(validateAvailableColors(db, [{ ...item, colorRevision: created.revision }])).rejects.toMatchObject({ statusCode: 409 });
  await expect(validateAvailableColors(db, [{ ...item, material: "PETG" }])).rejects.toMatchObject({ code: "COLOR_UNAVAILABLE" });
});

test("built-in colors are editable without mutating defaults and conflicting edits fail", () => {
  const gold = ALL_COLORS.find(c => c.value === "gold");
  const saved = saveColor({ ...gold, label: "Silkesguld", finish: "silk" }, false);
  expect(readPalette().find(c => c.value === "gold")).toEqual(saved);
  expect(gold.label).toBe("Guld");
  expect(() => saveColor(gold, false)).toThrow(/ändrats/);
  expect(() => saveColor({ ...glitz, label: " SILKESGULD " }, true)).toThrow(/redan/);
  expect(() => saveColor({ ...glitz, value: "nonexistent" }, false)).toThrow(/finns inte/);
});

test.each([{ label: " " }, { label: "vIt" }, { hex: "blue" }, { hex: "#abcdef00" },
  { finish: "constructor" }, { materials: ["invalid"] }, { label: "x".repeat(61) }])("rejects invalid input %p", change => {
  expect(() => saveColor({ ...glitz, ...change }, true)).toThrow();
  expect(readPalette()).toEqual(ALL_COLORS);
});
