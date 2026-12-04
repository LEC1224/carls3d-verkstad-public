import type { quoteDelivery } from "./delivery";

type Consumption = { material: string; gramsEach: number; supportGramsEach?: number | null; copies: number };
type Shipment = ReturnType<typeof quoteDelivery>;

// Bambu Lab EU store, checked 2026-12-01. 1 kg refill, four-roll tier for PLA/PETG.
// The EU storefront displays German VAT before recalculating it for the destination.
const euroPerKg: Record<string, number> = { PLA: 12.74, PETG: 11.99, ABS: 16.99, ASA: 14.99, TPU: 20.99 };
const sekPerEuro = 11.232; // ECB reference rate, 2026-11-30.

function setting(name: string, fallback: number, allowZero = false) {
  const raw = process.env[name]?.trim();
  const value = Number(raw);
  return raw && Number.isFinite(value) && (allowZero ? value >= 0 : value > 0) ? value : fallback;
}

function toOre(value: number) {
  return Math.round(value * 100);
}

/** Snapshot costs when the order is placed so queued notifications use the same estimate. */
export function estimateOrderProfit(revenueSek: number, shipment: Shipment, items: readonly Consumption[]) {
  const averageWatts = setting("PRINTER_AVERAGE_WATTS", 120);
  const gramsPerHour = setting("PRINT_GRAMS_PER_HOUR", 20);
  const electricitySekPerKwh = setting("ELECTRICITY_SEK_PER_KWH", 2, true);
  let totalGrams = 0;
  let filamentCost = 0;
  for (const item of items) {
    const grams = (item.gramsEach + (item.supportGramsEach ?? 0)) * item.copies;
    const defaultSekPerKg = euroPerKg[item.material] / 1.19 * 1.25 * sekPerEuro;
    const sekPerKg = setting(`FILAMENT_${item.material}_SEK_PER_KG`, defaultSekPerKg);
    totalGrams += grams;
    filamentCost += grams / 1000 * sekPerKg;
  }
  const hours = totalGrams / gramsPerHour;
  const filamentOre = toOre(filamentCost);
  const electricityOre = toOre(hours * averageWatts / 1000 * electricitySekPerKwh);
  return {
    estimatedProfitSek: (toOre(revenueSek) - filamentOre - electricityOre - toOre(shipment.postage)) / 100,
    filamentSek: filamentOre / 100,
    electricitySek: electricityOre / 100,
    postageSek: shipment.postage,
    deliveryService: shipment.service,
    packedGrams: shipment.packedGrams,
    packagingGrams: shipment.packagingGrams,
    printHours: Math.round(hours * 100) / 100,
    averageWatts,
    electricitySekPerKwh,
  };
}

export type SellerEstimate = ReturnType<typeof estimateOrderProfit>;

export function formatProfit(estimate: SellerEstimate) {
  return estimate.estimatedProfitSek.toLocaleString("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr";
}
