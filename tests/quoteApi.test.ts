jest.mock("../src/lib/prisma", () => ({ prisma: { inventory: { findMany: jest.fn(async () => []) } } }));
jest.mock("../src/lib/uploads");
jest.mock("../src/lib/estimation");
jest.mock("../src/lib/priceCalculationLog", () => ({ logPriceCalculation: jest.fn() }));

import handler from "../src/pages/api/quote";
import { parseUpload, uploadedFiles } from "../src/lib/uploads";
import { estimateFromFile } from "../src/lib/estimation";
import { RequestError } from "../src/lib/requestErrors";

const parse = parseUpload as jest.Mock;
const fileList = uploadedFiles as jest.Mock;
const estimate = estimateFromFile as jest.Mock;

function response() {
  const res = { status: jest.fn(), json: jest.fn(), setHeader: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  fileList.mockReturnValue([{ filepath: "test.stl", originalFilename: "part.stl" }]);
  estimate.mockReturnValue({ source: "pseudo", grams: 10, filamentGrams: 10, modelGrams: 10, supportGrams: 0, volumeMm3: 1000, dimensionsMm: [10, 10, 10] });
});
afterEach(() => { jest.restoreAllMocks(); });

test("invalid metadata returns 400 and always cleans uploaded files", async () => {
  const cleanup = jest.fn(async () => {});
  parse.mockResolvedValue({ fields: { itemsMeta: ["broken"] }, files: {}, cleanup });
  const res = response();
  await handler({ method: "POST" } as any, res as any);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(estimate).not.toHaveBeenCalled();
});

test("estimation failure cleans files and preserves actionable client errors", async () => {
  const cleanup = jest.fn(async () => {});
  parse.mockResolvedValue({ fields: { itemsMeta: ['[{"copies":1}]'] }, files: {}, cleanup });
  estimate.mockImplementation(() => { throw new RequestError("Ogiltig modell"); });
  const res = response();
  await handler({ method: "POST" } as any, res as any);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith({ error: "Ogiltig modell" });
  expect(cleanup).toHaveBeenCalledTimes(1);
});

test("pickup quotes retain the existing price breakdown and clean temporary files", async () => {
  const cleanup = jest.fn(async () => {});
  parse.mockResolvedValue({ fields: { itemsMeta: ['[{"copies":2,"material":"PETG","color":"black"}]'], deliveryMethod: ["pickup"] }, files: {}, cleanup });
  const res = response();
  await handler({ method: "POST" } as any, res as any);
  expect(res.status).toHaveBeenCalledWith(200);
  expect(res.json).toHaveBeenCalledWith({ breakdown: expect.objectContaining({ shipping: 0, materialCost: 10, total: 60 }) });
  expect(cleanup).toHaveBeenCalledTimes(1);
});

test("a mixed cart bills supports for each applicable copy and ships only the finished models", async () => {
  const items = [{ copies: 3, material: "TPU", color: "black" }, { copies: 2, material: "PLA", color: "white" }];
  parse.mockResolvedValue({ fields: { itemsMeta: JSON.stringify(items) }, files: {}, cleanup: jest.fn(async () => {}) });
  fileList.mockReturnValue([{ filepath: "frame.stl" }, { filepath: "stand.stl" }]);
  estimate.mockReturnValueOnce({ modelGrams: 10, supportGrams: 4.5, filamentGrams: 14.5, grams: 14.5, dimensionsMm: [20, 20, 20] });
  const res = response();
  await handler({ method: "POST" } as any, res as any);
  expect(res.status).toHaveBeenCalledWith(200);
  const { breakdown } = res.json.mock.calls[0][0];
  expect(breakdown.packedGrams).toBe(50 + breakdown.packagingGrams);
  expect(breakdown).toMatchObject({ grams: 50, materialCost: 142, items: [
    { name: "frame.stl", copies: 3, supportGramsEach: 4.5, materialCost: 132 },
    { name: "stand.stl", copies: 2, supportGramsEach: 0, materialCost: 10 },
  ] });
});

test.each([Infinity, 8_370_000_000])("unpersistable model pricing %p returns a client error instead of a successful invalid quote", async (grams) => {
  const cleanup = jest.fn(async () => {});
  parse.mockResolvedValue({ fields: { itemsMeta: ['[{"copies":1,"material":"PLA","color":"white"}]'] }, files: {}, cleanup });
  estimate.mockReturnValue({ source: "volume", grams, modelGrams: grams, supportGrams: 0, filamentGrams: grams, volumeMm3: 27_000_000_000_000, dimensionsMm: [30000, 30000, 30000] });
  const res = response();
  await handler({ method: "POST" } as any, res as any);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json.mock.calls[0][0].error).toMatch(Number.isFinite(grams) ? /20 kg/ : /giltigt pris/);
  expect(cleanup).toHaveBeenCalledTimes(1);
});

test("the minimum billable mass does not make tiny prints exceed the international weight limit", async () => {
  const cleanup = jest.fn(async () => {});
  parse.mockResolvedValue({ fields: { country: "DK", itemsMeta: ['[{"copies":500,"material":"PLA","color":"white"}]'] }, files: {}, cleanup });
  estimate.mockReturnValue({ grams: 6, modelGrams: 0.5, supportGrams: 0, filamentGrams: 0.5, dimensionsMm: [8, 8, 8] });
  const res = response();
  await handler({ method: "POST" } as any, res as any);
  expect(res.status).toHaveBeenCalledWith(200);
  const { breakdown } = res.json.mock.calls[0][0];
  expect(breakdown.packedGrams).toBe(250 + breakdown.packagingGrams);
  expect(breakdown.grams).toBe(250);
  expect(breakdown.items[0].billableGramsEach).toBe(6);
  expect(breakdown.materialCost).toBe(1500);
});
