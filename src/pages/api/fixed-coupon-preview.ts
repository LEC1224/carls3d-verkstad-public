import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../lib/prisma";
import { applyFixedCoupon } from "../../lib/coupons";
import { requireValidCoupon } from "../../lib/couponServer";
import { quoteFixedProduct } from "../../lib/fixedProducts";
import { parseDelivery, positiveQuantity, singleField } from "../../lib/orderValidation";
import { publicError, RequestError } from "../../lib/requestErrors";
import { MAX_TORCH_QUANTITY } from "../../lib/validation";


export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Endast POST stöds." });

  try {
    const fields = req.body ?? {};
    const { product } = fields;
    if (product !== "lithophane" && product !== "minecraft-torch") throw new RequestError("Välj en giltig produkt.");
    const quantity = positiveQuantity(fields.quantity ?? 1, MAX_TORCH_QUANTITY, "antal produkter");
    const { deliveryMethod, country } = parseDelivery(fields);
    const quote = quoteFixedProduct(product, quantity, deliveryMethod, country, singleField(fields.postalCode, "postnummer"));
    const coupon = await requireValidCoupon(prisma, singleField(fields.couponCode, "rabattkod"));
    const discounted = applyFixedCoupon(quote.total, coupon, { startFee: quote.startFee, shipping: quote.delivery.shipping });

    return res.status(200).json({
      price: discounted.price,
      discount: discounted.discount,
      coupon: discounted.coupon || null,
    });
  } catch (error) {
    const { status, ...body } = publicError(error, "Kunde inte tillämpa rabattkod.");
    return res.status(status).json(body);
  }
}
