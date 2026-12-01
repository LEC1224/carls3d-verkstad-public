import { shippingCountry } from "./countries";
import { RequestError } from "./requestErrors";

export type DeliveryMethod = "shipping" | "pickup";
export type DimensionsMm = readonly [number, number, number];
export type ParcelItem = { gramsEach: number; copies: number; dimensionsMm: DimensionsMm };

export function normalizeDeliveryMethod(value: unknown): DeliveryMethod {
  return String(value).trim().toLowerCase() === "pickup" ? "pickup" : "shipping";
}

// PostNord online, effective 2026-05-04. Amounts are the sender's price in SEK.
// https://www.postnord.se/privat/priser-och-villkor/prislistor-privatkunder/
// The published 2027 list takes effect at midnight in Sweden.
export type PostNordTariff = "2026" | "2027";
export function postNordTariff(now = Date.now()): PostNordTariff {
  return now < Date.UTC(2026, 11, 31, 23) ? "2026" : "2027";
}
const tariffs = {
  "2026": {
    homeSmall: [[250, 61], [500, 69], [1000, 84], [2000, 124]],
    trackedEU: [[250, 152], [1000, 218], [2000, 297]],
    trackedOutsideEU: [[250, 121.60], [1000, 174.40], [2000, 237.60]],
  },
  "2027": {
    homeSmall: [[250, 66], [500, 73], [1000, 85], [2000, 125]],
    trackedEU: [[250, 155], [1000, 222], [2000, 303]],
    trackedOutsideEU: [[250, 124], [1000, 177.60], [2000, 242.40]],
  },
} as const;
const servicePoint = [[3000, 160], [5000, 190], [10000, 245], [15000, 295], [20000, 345]] as const;
const outsideEUVat = new Set(["IS", "LI", "NO", "CH", "AX", "IC"]);

export function postalArea(code: string, postalCode: string) {
  const zip = postalCode.toUpperCase().replace(/[\s-]/g, "");
  if (code === "FI" && /^(?:AX|FI)?22\d{3}$/.test(zip)) return "AX";
  if (code === "ES" && /^(?:ES)?(?:35|38)\d{3}$/.test(zip)) return "IC";
  return code;
}

export function trackedLetterRestriction(area: string, tariff: PostNordTariff) {
  const excluded: Record<string, string> = { LI: "Liechtenstein", AX: "Åland", IC: "Kanarieöarna" };
  if (tariff === "2026" && excluded[area]) return "PostNord erbjuder Tracked Letter till " + excluded[area] + " från den 1 januari 2027.";
  return "";
}

export function postageForParcel(grams: number, [length, width, height]: DimensionsMm, country: string, postalCode = "", tariff: PostNordTariff = postNordTariff()) {
  const { code } = shippingCountry(country);
  const area = postalArea(code, postalCode);
  const restriction = trackedLetterRestriction(area, tariff);
  if (restriction) throw new RequestError(restriction);
  const domestic = code === "SE";
  if (!Number.isFinite(grams) || grams < 0 || ![length, width, height].every(n => Number.isFinite(n) && n > 0)) {
    throw new RequestError("Kunde inte beräkna ett giltigt pris för paketet.", 400, "PRICE_OUT_OF_RANGE");
  }
  if (grams > (domestic ? 20000 : 2000)) {
    throw new RequestError(domestic
      ? "Paketet väger över 20 kg med emballage. Minska antalet delar eller välj avhämtning."
      : "Vid leverans utanför Sverige får paketet väga högst 2 kg med emballage. Minska antalet delar eller välj avhämtning.");
  }
  const small = grams <= 2000;
  if (small ? length > 600 || length + width + height > 900 : length > 1500 || length + 2 * (width + height) > 3000) {
    throw new RequestError("Paketets uppskattade mått med emballage är för stora för frakttjänsten. Minska antalet delar eller välj avhämtning.");
  }
  const { homeSmall, trackedEU, trackedOutsideEU } = tariffs[tariff];
  const domesticBands = small ? homeSmall : servicePoint;
  const internationalBands = outsideEUVat.has(area) ? trackedOutsideEU : trackedEU;
  const bands = domestic ? domesticBands : internationalBands;
  const [, rate] = bands.find(([limit]) => grams <= limit)!;
  let surcharge = 0;
  if (domestic && small && (length > 340 || width > 240 || height > 70)) surcharge = 15;
  if (domestic && !small && (length > 1200 || width > 600)) surcharge = 140;
  const service = !domestic ? "PostNord Tracked Letter" : small ? "PostNord Home Small Prio" : "PostNord Service Point";
  return { service, postage: rate + surcharge };
}

function surfaceArea([a, b, c]: DimensionsMm) {
  return 2 * (a * b + a * c + b * c);
}

function sortedSides(a: number, b: number, c: number): DimensionsMm {
  return [a, b, c].sort((x, y) => y - x) as [number, number, number];
}

// Keep each copy whole. Choose the grid of copies that uses the least cardboard.
function packCopies({ dimensionsMm: [x, y, z], copies }: ParcelItem): DimensionsMm {
  let best = sortedSides(x, y, z * copies);
  let bestArea = surfaceArea(best);
  for (let columns = 1; columns <= copies; columns++) {
    const remaining = Math.ceil(copies / columns);
    for (let rows = 1; rows <= remaining; rows++) {
      const box = sortedSides(x * columns, y * rows, z * Math.ceil(remaining / rows));
      const area = surfaceArea(box);
      if (area < bestArea || (area === bestArea && box[0] < best[0])) {
        best = box;
        bestArea = area;
      }
    }
  }
  return best;
}

function combineBoxes(a: DimensionsMm, b: DimensionsMm): DimensionsMm {
  const [x, y, z] = a.map((side, i) => Math.max(side, b[i]));
  const options = [sortedSides(a[0] + b[0], y, z), sortedSides(x, a[1] + b[1], z), sortedSides(x, y, a[2] + b[2])];
  return options.reduce((best, box) => surfaceArea(box) < surfaceArea(best) ? box : best);
}

export function quoteDelivery(items: readonly ParcelItem[], method: DeliveryMethod, country: string, postalCode = "", tariff: PostNordTariff = postNordTariff()) {
  if (method === "pickup") return { service: "Avhämtning", postage: 0, shipping: 0, packagingGrams: 0, packedGrams: 0 };
  let contentsGrams = 0;
  let volumeMm3 = 0;
  for (const item of items) {
    const [x, y, z] = item.dimensionsMm;
    volumeMm3 += x * y * z * item.copies;
    contentsGrams += item.gramsEach * item.copies;
  }
  // Fit the larger groups first, then add 10 mm padding on each side.
  const groups = items.map(packCopies).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  const [innerLength, innerWidth, innerHeight] = groups.reduce(combineBoxes, [0, 0, 0]);
  const length = Math.max(150, Math.ceil(innerLength + 20));
  const width = Math.max(100, Math.ceil(innerWidth + 20));
  const height = Math.ceil(innerHeight + 20);
  const surfaceM2 = surfaceArea([length, width, height]) / 1e6;
  const emptyLitres = Math.max(0, length * width * height - volumeMm3) / 1e6;
  // 450 g/m² corrugated board including flaps, 8 g/litre cushioning, 12 g tape and label.
  const packagingGrams = Math.ceil(450 * surfaceM2 + 8 * emptyLitres + 12);
  const packedGrams = Math.ceil(contentsGrams + packagingGrams);
  const rate = postageForParcel(packedGrams, [length, width, height], country, postalCode, tariff);
  // Checkout and SQLite store whole kronor. Keep the exact postage for the seller's costs.
  return { ...rate, shipping: Math.round(rate.postage), packagingGrams, packedGrams };
}
