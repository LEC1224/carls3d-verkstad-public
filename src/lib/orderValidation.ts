import { normalizeDeliveryMethod } from "./delivery";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { shippingCountry } from "./countries";
import { RequestError } from "./requestErrors";
import { MAX_MODEL_COPIES, MAX_MODEL_FILES, SUPPORTED_MATERIALS } from "./validation";

export function singleField(value: unknown, label: string, fallback = ""): string {
  if (value == null) return fallback;
  if (Array.isArray(value)) {
    if (value.length !== 1) throw new RequestError(`Ange ett värde för ${label}.`);
    value = value[0];
  }
  if (typeof value !== "string") throw new RequestError(`Ogiltigt värde för ${label}.`);
  const text = value.trim();
  if (text.length > 500 || /[\r\n\0]/.test(text)) throw new RequestError(`Ogiltigt värde för ${label}.`);
  return text;
}

export function positiveQuantity(value: unknown, maximum: number, label: string): number {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new RequestError(`Ange ${label} som ett heltal mellan 1 och ${maximum}.`);
  }
  const quantity = Number(value);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maximum) {
    throw new RequestError(`Ange ${label} som ett heltal mellan 1 och ${maximum}.`);
  }
  return quantity;
}

export function parseDelivery(fields: Record<string, unknown>) {
  const deliveryMethod = normalizeDeliveryMethod(singleField(fields.deliveryMethod, "leveranssätt", "shipping"));
  const country = deliveryMethod === "pickup" ? "" : shippingCountry(singleField(fields.country, "land", "SE")).name;
  return { deliveryMethod, country };
}

export function confirmQuotedPrice(expected: unknown, current: number) {
  if (expected == null) return; // Older checkout clients did not send their displayed price.
  const submitted = typeof expected === "number" ? expected : Number(singleField(expected, "pris"));
  if (submitted !== current) throw new RequestError("Priset har ändrats. Kontrollera det nya priset innan du beställer.", 409, "PRICE_CHANGED");
}

function customerPhone(phone: string, prefix: string) {
  if (!/^[+\d\s().-]+$/.test(phone) || (prefix && !/^\+[1-9]\d{0,2}$/.test(prefix))) {
    throw new RequestError("Ange en giltig landskod och ett giltigt telefonnummer.");
  }
  const number = phone.replace(/[\s().-]/g, "").replace(/^00/, "+");
  const international = number.startsWith("+") ? number : (prefix || "+46") + number;
  const parsed = parsePhoneNumberFromString(international, { extract: false });
  if (!parsed?.isPossible() || (prefix && "+" + parsed.countryCallingCode !== prefix)) {
    throw new RequestError("Kontrollera telefonens landskod och nummer.");
  }
  return parsed.number;
}

export function parseCustomer(fields: Record<string, unknown>) {
  const name = singleField(fields.name, "namn");
  const email = singleField(fields.email, "e-post");
  const phoneInput = singleField(fields.phone, "telefon");
  const { deliveryMethod, country } = parseDelivery(fields);
  if (!name || !email || !phoneInput) throw new RequestError("Fyll i namn, e-post och telefon.");
  const phone = customerPhone(phoneInput, singleField(fields.phoneCountryCode, "telefonens landskod"));
  if (email.length > 254 || !/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(email)) {
    throw new RequestError("Ange en giltig e-postadress.");
  }
  const addressLine1 = deliveryMethod === "pickup" ? "" : singleField(fields.addressLine1, "adress");
  const addressLine2 = deliveryMethod === "pickup" ? null : singleField(fields.addressLine2, "adressrad 2") || null;
  const postalCode = deliveryMethod === "pickup" ? "" : singleField(fields.postalCode, "postnummer");
  const city = deliveryMethod === "pickup" ? "" : singleField(fields.city, "ort");
  if (deliveryMethod === "shipping" && (!addressLine1 || !postalCode || !city)) {
    throw new RequestError("Fyll i adress, postnummer och ort för leveransen.");
  }
  return { name, email, phone, deliveryMethod, addressLine1, addressLine2, postalCode, city, country };
}

export function parseItemsMeta(value: unknown, fileCount: number) {
  if (Array.isArray(value)) {
    if (value.length !== 1) throw new RequestError("Ogiltiga filuppgifter. Lägg till filerna igen.");
    value = value[0];
  }
  let meta: unknown;
  try {
    if (typeof value !== "string") throw new Error();
    meta = JSON.parse(value);
  } catch {
    throw new RequestError("Ogiltiga filuppgifter. Lägg till filerna igen.");
  }
  if (!Array.isArray(meta) || meta.length !== fileCount || fileCount < 1 || fileCount > MAX_MODEL_FILES) {
    throw new RequestError("Filuppgifterna matchar inte uppladdningen. Lägg till filerna igen.");
  }
  return meta.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new RequestError("Ogiltiga filuppgifter. Lägg till filerna igen.");
    }
    const material = singleField(item.material, "material", "PLA").toUpperCase();
    if (!(SUPPORTED_MATERIALS as readonly string[]).includes(material)) throw new RequestError("Välj ett giltigt material.");
    const color = singleField(item.color, "färg", "white");
    if (!color || color.length > 80) throw new RequestError("Välj en giltig färg.");
    const copies = positiveQuantity(item.copies ?? 1, MAX_MODEL_COPIES, "antal kopior");
    const purpose = item.purpose === "functional" ? "functional" as const : "general" as const;
    const colorRevision = item.colorRevision === undefined ? undefined : singleField(item.colorRevision, "färgversion");
    return { material, color, copies, purpose, colorRevision };
  });
}
