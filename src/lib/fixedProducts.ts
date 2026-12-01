import { postNordTariff, quoteDelivery, type DeliveryMethod, type DimensionsMm, type PostNordTariff } from "./delivery";
import { RequestError } from "./requestErrors";
import { MAX_TORCH_QUANTITY } from "./validation";

export type FixedProduct = "lithophane" | "minecraft-torch";

// Product prices exclude the 60 kr postage previously included once per order.
// The occupied space and accessory weight include the light, cable and fittings.
export const FIXED_PRODUCTS = {
  lithophane: { unitPrice: 440, startFee: 0, filamentGrams: 232, hardwareGrams: 200, dimensionsMm: [155, 140, 130] },
  "minecraft-torch": { unitPrice: 200, startFee: 40, filamentGrams: 257, hardwareGrams: 165, dimensionsMm: [305, 100, 75] },
} satisfies Record<FixedProduct, { unitPrice: number; startFee: number; filamentGrams: number; hardwareGrams: number; dimensionsMm: DimensionsMm }>;

export function quoteFixedProduct(product: FixedProduct, quantity: number, method: DeliveryMethod, country: string, postalCode = "", tariff: PostNordTariff = postNordTariff()) {
  const profile = FIXED_PRODUCTS[product];
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > (product === "lithophane" ? 1 : MAX_TORCH_QUANTITY)) {
    throw new RequestError("Välj ett giltigt antal produkter.");
  }
  const item = { copies: quantity, dimensionsMm: profile.dimensionsMm, gramsEach: profile.filamentGrams + profile.hardwareGrams };
  const delivery = quoteDelivery([item], method, country, postalCode, tariff);
  const productPrice = profile.startFee + profile.unitPrice * quantity;
  return { productPrice, delivery, total: productPrice + delivery.shipping, startFee: profile.startFee };
}
