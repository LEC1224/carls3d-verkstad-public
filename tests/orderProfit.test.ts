import { estimateOrderProfit } from "../src/lib/orderProfit";
import { notifyOrder } from "../src/lib/notify";

const shipment = { service: "PostNord Tracked Letter", postage: 121.60, shipping: 122, packagingGrams: 40, packedGrams: 200 };
const materials = [{ material: "PLA", gramsEach: 30, copies: 2 }, { material: "PETG", gramsEach: 25, copies: 4 }];
const originalEnv = { ...process.env };
const originalFetch = global.fetch;
afterEach(() => { process.env = { ...originalEnv }; global.fetch = originalFetch; });

test("uses Bambu four-refill costs with Swedish VAT and full postage even after a free-shipping coupon", () => {
  const estimate = estimateOrderProfit(100, shipment, materials);
  const filament = Math.round(((60 * 12.74 + 100 * 11.99) / 1000) * 1.25 / 1.19 * 11.232 * 100) / 100;
  expect(estimate).toMatchObject({ filamentSek: filament, electricitySek: 1.92, printHours: 8, postageSek: 121.6 });
  expect(estimate.estimatedProfitSek).toBeCloseTo(100 - filament - 1.92 - 121.6, 8);
  expect(estimate.estimatedProfitSek).toBeLessThan(0);
});

test("owner can use invoiced material costs and measured electricity settings", () => {
  Object.assign(process.env, { FILAMENT_PLA_SEK_PER_KG: "100", FILAMENT_PETG_SEK_PER_KG: "200",
    PRINT_GRAMS_PER_HOUR: "10", PRINTER_AVERAGE_WATTS: "150", ELECTRICITY_SEK_PER_KWH: "3" });
  const estimate = estimateOrderProfit(50, { ...shipment, postage: 0 }, materials);
  expect(estimate).toMatchObject({ filamentSek: 26, electricitySek: 7.2, printHours: 16, estimatedProfitSek: 16.8 });
});

test("the private Discord embed includes a zero or negative estimate; old orders still work", async () => {
  process.env.DISCORD_WEBHOOK = "https://example.invalid/mock-webhook";
  const fetchMock = jest.fn().mockResolvedValue({ ok: true });
  global.fetch = fetchMock;
  const sellerEstimate = estimateOrderProfit(0, shipment, materials);
  await notifyOrder({ id: 1, price: 0, sellerEstimate });
  await notifyOrder({ id: 2, price: 100 });
  const fields = (index: number) => JSON.parse(fetchMock.mock.calls[index][1].body).embeds[0].fields;
  expect(fields(0)).toContainEqual({ name: "Uppskattad vinst", value: expect.stringMatching(/^[−-].*,\d\d kr$/), inline: true });
  expect(fields(1).some((field: { name: string }) => field.name === "Uppskattad vinst")).toBe(false);
});
