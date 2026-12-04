import { quoteDelivery, type ParcelItem } from "./delivery";

export const MATERIAL_COST_PER_GRAM: Record<string, number> = {
  PLA: 0.5,
  PETG: 0.5,
  ABS: 1,
  ASA: 1,
  TPU: 3,
};

export type CartEntry = ParcelItem & {
  index: number;
  name: string;
  material: string;
  color: string;
  billableGramsEach?: number;
  supportGramsEach?: number | null;
};

export function priceCartBreakdown(entries: CartEntry[], uniqueFileCount: number, delivery = quoteDelivery(entries, "shipping", "SE")) {
  let materialCost = 0;
  const items: Array<{
    index: number; name: string; material: string; color: string; copies: number;
    gramsEach: number; supportGramsEach: number | null; billableGramsEach: number; gramsTotal: number; perGram: number; materialCost: number;
  }> = [];

  let totalGrams = 0;

  for (const it of entries) {
    const mat = (it.material || "PLA").toUpperCase();
    const perGram = MATERIAL_COST_PER_GRAM[mat] ?? MATERIAL_COST_PER_GRAM["PLA"];
    const billableGrams = it.billableGramsEach ?? (it.gramsEach + (it.supportGramsEach ?? 0));
    const gramsTotal = it.gramsEach * it.copies;
    const cost = Math.round(billableGrams * perGram) * it.copies;

    totalGrams += gramsTotal;
    materialCost += cost;

    items.push({
      index: it.index,
      name: it.name,
      material: mat,
      color: it.color,
      copies: it.copies,
      gramsEach: Math.round(it.gramsEach),
      supportGramsEach: it.supportGramsEach ?? null,
      billableGramsEach: Math.round(billableGrams),
      gramsTotal: Math.round(gramsTotal),
      perGram,
      materialCost: cost,
    });
  }
  
  const baseFee = Number(process.env.START_FEE || 50);

  const fileFee = Math.max(uniqueFileCount - 1, 0) * 10;
  const { shipping, service, packagingGrams, packedGrams } = delivery;
  const total = baseFee + materialCost + fileFee + shipping;

  return {
    grams: Math.ceil(totalGrams),
    packagingGrams,
    packedGrams,
    service,
    materialCost,
    fileFee,
    baseFee,
    shipping,
    total,
    items,
  };
}
