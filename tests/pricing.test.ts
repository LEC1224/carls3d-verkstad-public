import { normalizeDeliveryMethod, postageForParcel, postNordTariff, quoteDelivery } from "../src/lib/delivery";
import { quoteFixedProduct } from "../src/lib/fixedProducts";
import { applyFixedCoupon } from "../src/lib/coupons";

const smallBox = [150, 100, 50] as const;
beforeEach(() => { jest.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 11, 1)); });
afterEach(() => jest.restoreAllMocks());

test.each([
  [1, 61], [250, 61], [251, 69], [500, 69], [501, 84], [1000, 84], [1001, 124], [2000, 124],
  [2001, 160], [3000, 160], [3001, 190], [5000, 190], [5001, 245], [10000, 245],
  [10001, 295], [15000, 295], [15001, 345], [20000, 345],
])("a domestic parcel of %i g costs %i kr", (grams, postage) => {
  expect(postageForParcel(grams, smallBox, "SE")).toEqual({
    postage, service: grams <= 2000 ? "PostNord Home Small Prio" : "PostNord Service Point",
  });
});

test.each([
  [250, 152, 121.60], [251, 218, 174.40], [1000, 218, 174.40], [1001, 297, 237.60], [2000, 297, 237.60],
])("Tracked Letter uses the applicable VAT zone at %i g", (grams, eu, nonEU) => {
  expect(postageForParcel(grams, smallBox, "Danmark")).toEqual({ service: "PostNord Tracked Letter", postage: eu });
  for (const country of ["IS", "NO", "CH"]) expect(postageForParcel(grams, smallBox, country).postage).toBe(nonEU);
});

test("the published tariff changes at Swedish midnight, including Tracked Letter coverage", () => {
  expect(postNordTariff(Date.parse("2026-12-31T23:59:59+01:00"))).toBe("2026");
  expect(postNordTariff(Date.parse("2027-01-01T00:00:00+01:00"))).toBe("2027");
  for (const [country, zip] of [["LI", "9490"], ["FI", "AX-22100"], ["ES", "35001"], ["ES", "38001"]]) {
    expect(() => postageForParcel(250, smallBox, country, zip, "2026")).toThrow("1 januari 2027");
    expect(postageForParcel(250, smallBox, country, zip, "2027").postage).toBe(124);
  }
  expect(postageForParcel(2000, smallBox, "DK", "", "2027").postage).toBe(303);
  expect(postageForParcel(1000, smallBox, "SE", "", "2027").postage).toBe(85);
});
test("enforces packed weight and size limits and charges the domestic size supplement", () => {
  expect(() => postageForParcel(20001, smallBox, "SE")).toThrow("20 kg");
  expect(() => postageForParcel(2000.01, smallBox, "DK")).toThrow("2 kg");
  expect(postageForParcel(250, [340, 240, 70], "SE").postage).toBe(61);
  expect(postageForParcel(250, [340, 240, 71], "SE").postage).toBe(76);
  expect(() => postageForParcel(100, [500, 300, 101], "DK")).toThrow("mått");
  expect(() => postageForParcel(2001, [1501, 100, 100], "SE")).toThrow("mått");
});

test("envelope size, copies and unrounded model weight contribute to postage", () => {
  const part = { gramsEach: 100.2, copies: 1, dimensionsMm: smallBox };
  const small = quoteDelivery([part], "shipping", "SE");
  const bulky = quoteDelivery([{ ...part, dimensionsMm: [150, 150, 150] }], "shipping", "SE");
  const copies = quoteDelivery([{ ...part, copies: 2 }], "shipping", "SE");
  expect(bulky.packagingGrams).toBeGreaterThan(small.packagingGrams);
  expect(copies.packagingGrams).toBeGreaterThan(small.packagingGrams);
  const atLimit = { ...part, gramsEach: 2000 - small.packagingGrams };
  expect(quoteDelivery([atLimit], "shipping", "DK").packedGrams).toBe(2000);
  expect(() => quoteDelivery([{ ...atLimit, gramsEach: atLimit.gramsEach + 0.1 }], "shipping", "DK")).toThrow("2 kg");
});

test("fixed products use the shared tariff, pickup excludes postage even for a large order", () => {
  expect(quoteFixedProduct("lithophane", 1, "pickup", "").total).toBe(440);
  expect(quoteFixedProduct("minecraft-torch", 2, "pickup", "").total).toBe(440);
  expect(quoteFixedProduct("minecraft-torch", 999, "pickup", "").delivery.postage).toBe(0);
  expect(() => quoteFixedProduct("minecraft-torch", 5, "shipping", "DK")).toThrow("2 kg");
  const torch = quoteFixedProduct("minecraft-torch", 1, "shipping", "DK");
  expect(torch.total).toBe(240 + 218);
  const freePost = { code: "FRAKT", overallPercent: 0, plasticPercent: 0, removeStartFee: false, removeExtraFileFee: false, removeShipping: true };
  expect(applyFixedCoupon(torch.total, freePost, { shipping: torch.delivery.shipping }).price).toBe(240);
});

test("unknown delivery values safely default to shipping", () => {
  expect(normalizeDeliveryMethod("pickup")).toBe("pickup");
  expect(normalizeDeliveryMethod("anything-else")).toBe("shipping");
});
