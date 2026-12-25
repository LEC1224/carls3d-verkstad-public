import { readSite } from "../../lib/siteContentServer";
import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../lib/prisma";
import fs from "fs";
import path from "path";
import { persistOrder } from "../../lib/persistOrder";
import { confirmQuotedPrice, parseCustomer, positiveQuantity, singleField } from "../../lib/orderValidation";
import { publicError } from "../../lib/requestErrors";
import { MAX_TORCH_QUANTITY } from "../../lib/validation";
import { fulfillOrder as notifyOrder } from "../../lib/orderWorkflow";
import { applyFixedCoupon } from "../../lib/coupons";
import { requireValidCoupon } from "../../lib/couponServer";
import { FIXED_PRODUCTS, quoteFixedProduct } from "../../lib/fixedProducts";
import { estimateOrderProfit } from "../../lib/orderProfit";

function ensureUploadsDir(dir = "./uploads") {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Endast POST stöds." });
  }

  try {
    const customer = parseCustomer(req.body ?? {});
    const {
      name: cleanName, email: cleanEmail, phone: cleanPhone, deliveryMethod,
      addressLine1: cleanAddressLine1, addressLine2: cleanAddressLine2,
      postalCode: cleanPostalCode, city: cleanCity, country: cleanCountry,
    } = customer;
    const cleanQuantity = positiveQuantity(req.body?.quantity ?? 1, MAX_TORCH_QUANTITY, "antal facklor");
    const coupon = await requireValidCoupon(prisma, singleField(req.body?.couponCode, "rabattkod"));
    const quote = quoteFixedProduct("minecraft-torch", cleanQuantity, deliveryMethod, cleanCountry, cleanPostalCode);
    const discounted = applyFixedCoupon(quote.total, coupon, { startFee: quote.startFee, shipping: quote.delivery.shipping });
    const price = discounted.price;
    confirmQuotedPrice(req.body?.expectedPrice, price);
    const sellerEstimate = estimateOrderProfit(price, quote.delivery, [{ material: "PLA", gramsEach: FIXED_PRODUCTS["minecraft-torch"].filamentGrams, copies: cleanQuantity }]);
    const { order } = await persistOrder(prisma, {
      ...customer, type: "minecraft-torch", price, discount: discounted.discount,
      couponCode: discounted.coupon?.code || null, status: "Ny",
    });
    const { orderNumber } = order;

    await notifyOrder({
      id: order.id,
      orderNumber,
      name: cleanName,
      email: cleanEmail,
      type: "minecraft-torch",
      price,
      sellerEstimate,
      discount: order.discount,
      couponCode: order.couponCode,
      deliveryMethod,
      addressLine1: cleanAddressLine1,
      addressLine2: cleanAddressLine2,
      postalCode: cleanPostalCode,
      city: cleanCity,
      country: cleanCountry,
      phone: cleanPhone,
      items: [
        {
          filename: `Minecraft Torch x${cleanQuantity}`,
          token: "TORCH",
          material: "PLA",
          color: "mix",
          copies: cleanQuantity,
          gramsEach: FIXED_PRODUCTS["minecraft-torch"].filamentGrams,
        },
      ],
    });

    try {
      ensureUploadsDir();
      const lines: string[] = [];
      lines.push(`Order: ${orderNumber}`);
      lines.push(`Namn: ${cleanName}`);
      lines.push(`E-post: ${cleanEmail}`);
      lines.push(`Leveranssätt: ${deliveryMethod === "pickup" ? "Hämtas hos mig" : "PostNord"}`);
      if (deliveryMethod === "shipping") {
        lines.push(
          `Adress: ${cleanAddressLine1}${cleanAddressLine2 ? ", " + cleanAddressLine2 : ""}, ${cleanPostalCode} ${cleanCity}, ${cleanCountry}`
        );
      }
      lines.push(`Telefon: ${cleanPhone ?? "-"}`);
      lines.push("");
      lines.push("Produkt:");
      lines.push(`- Väggmonterad Minecraft-fackla × ${cleanQuantity}`);
      lines.push("");
      lines.push(`Startavgift: ${quote.startFee} kr`);
      lines.push(`Styckpris: ${FIXED_PRODUCTS["minecraft-torch"].unitPrice} kr`);
      lines.push(`${quote.delivery.service}: ${quote.delivery.shipping} kr`);
      if (discounted.coupon) {
        lines.push(`Rabattkod: ${discounted.coupon.code}`);
        lines.push(`Rabatt: -${discounted.discount} kr`);
        lines.push(`Ordinarie total: ${quote.total} kr`);
      }
      lines.push(`Totalt: ${price} kr`);
      fs.writeFileSync(path.join("./uploads", `${orderNumber}.txt`), lines.join("\n"), "utf8");
    } catch (e) {
      console.error("Kunde inte skriva TXT-kvitto (minecraft-torch):", e);
    }

    return res.status(200).json({ success: true, id: order.id, orderNumber, price });
  } catch (error) {
    console.error("API /minecraft-torch error:", error);
    const { status, ...body } = publicError(error, `Något gick fel vid beställning. Mejla gärna ${readSite().text.email} så hjälper vi dig.`);
    return res.status(status).json(body);
  }
}
