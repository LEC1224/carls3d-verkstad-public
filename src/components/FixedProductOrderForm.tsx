import { useSite } from "./SiteProvider";
import { useEffect, useRef, useState } from "react";
import CustomerFields, { emptyCustomer, ShippingCountryField, syncCustomerForm } from "./CustomerFields";
import DeliveryMethodSelector from "./DeliveryMethodSelector";
import ProductImagePicker from "./ProductImagePicker";
import { postalArea, postNordTariff, type DeliveryMethod } from "../lib/delivery";
import { quoteFixedProduct, type FixedProduct } from "../lib/fixedProducts";
import { PRODUCT_IMAGE_COUNT, validateProductImages } from "../lib/productUploads";
import { MAX_TORCH_QUANTITY } from "../lib/validation";
import { CheckoutRequestTimeoutError, fetchCheckoutJson } from "../lib/checkoutRequest";

type CouponResult = { key: string; price?: number; message: string; applied: boolean };
type Confirmation = { orderNumber: string; price: number; deliveryMethod: DeliveryMethod };

export default function FixedProductOrderForm({ product, initialTariff }: { product: FixedProduct; initialTariff?: ReturnType<typeof postNordTariff> }) {
  const isLamp = product === "lithophane";
  const [customer, setCustomer] = useState(emptyCustomer);
  const [tariff, setTariff] = useState(initialTariff ?? postNordTariff());
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("shipping");
  const [quantity, setQuantity] = useState("1");
  const { text } = useSite();
  const [images, setImages] = useState<File[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponResult, setCouponResult] = useState<CouponResult | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const submitLock = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const couponRequest = useRef<AbortController | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const numericQuantity = Number(quantity);
  const quantityValid = Number.isInteger(numericQuantity) && numericQuantity >= 1 && numericQuantity <= MAX_TORCH_QUANTITY;
  let quote: ReturnType<typeof quoteFixedProduct> | undefined;
  let shippingError = "";
  if (quantityValid) {
    try { quote = quoteFixedProduct(product, numericQuantity, deliveryMethod, customer.country, customer.postalCode, tariff); }
    catch (cause) { shippingError = cause instanceof Error ? cause.message : "Frakten kunde inte beräknas."; }
  }
  const couponKey = JSON.stringify([product, numericQuantity, deliveryMethod, customer.country, quote?.total, couponCode.trim()]);
  const currentCoupon = couponResult?.key === couponKey ? couponResult : null;
  const displayedPrice = currentCoupon?.price ?? quote?.total;

  useEffect(() => () => couponRequest.current?.abort(), []);
  useEffect(() => {
    couponRequest.current?.abort();
    couponRequest.current = null;
    setCouponBusy(false);
  }, [couponKey]);
  useEffect(() => { if (confirmation) feedbackRef.current?.focus(); }, [confirmation]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  function readPricedCustomer(form: HTMLFormElement) {
    const details = syncCustomerForm(form, customer);
    setCustomer(details);
    if (deliveryMethod === "shipping" && postalArea(details.country, details.postalCode) !== postalArea(customer.country, customer.postalCode)) {
      setError("Leveransadressen har ändrats. Kontrollera det uppdaterade fraktpriset.");
      return null;
    }
    return details;
  }

  async function applyCoupon(event: React.MouseEvent<HTMLButtonElement>) {
    const details = readPricedCustomer(event.currentTarget.form!);
    if (!details) return;
    if (!quote) return;
    couponRequest.current?.abort();
    if (!couponCode.trim()) {
      setCouponResult({ key: couponKey, message: "Fyll i en rabattkod först.", applied: false });
      setCouponBusy(false);
      return;
    }
    const controller = new AbortController();
    couponRequest.current = controller;
    setCouponBusy(true);
    setCouponResult(null);
    try {
      const { response, data } = await fetchCheckoutJson("/api/fixed-coupon-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, quantity: numericQuantity, country: details.country, postalCode: details.postalCode, deliveryMethod, couponCode }),
        signal: controller.signal,
      }, 15000);
      const result = data || {};
      if (controller.signal.aborted) return;
      if (!response.ok || !Number.isFinite(result.price)) {
        setCouponResult({ key: couponKey, message: result.error || "Kunde inte tillämpa rabattkoden.", applied: false });
        return;
      }
      setCouponResult({ key: couponKey, price: result.price, message: `Rabattkod ${result.coupon?.code || couponCode.trim()} tillämpad.`, applied: true });
    } catch (cause) {
      if (!controller.signal.aborted) setCouponResult({ key: couponKey, message: cause instanceof CheckoutRequestTimeoutError
        ? "Kontrollen tog för lång tid. Försök igen eller ta bort rabattkoden."
        : "Kunde inte kontrollera rabattkoden. Kontrollera anslutningen och försök igen.", applied: false });
    } finally {
      if (couponRequest.current === controller) setCouponBusy(false);
    }
  }

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;
    const details = readPricedCustomer(event.currentTarget);
    if (!details) return;
    if (!details.name.trim() || !details.email.trim() || !details.phone.trim()) {
      setError("Fyll i namn, e-post och telefon.");
      return;
    }
    if (!isLamp && !quantityValid) { setError("Ange ett helt antal mellan 1 och 999 facklor."); return; }
    if (!quote) { setError(shippingError); return; }
    if (isLamp && (images.length !== PRODUCT_IMAGE_COUNT || validateProductImages(images))) {
      setError(validateProductImages(images) || "Välj exakt 4 bilder till lampan.");
      return;
    }
    if (couponCode.trim() && !currentCoupon?.applied) {
      setError("Tillämpa rabattkoden för att kontrollera priset, eller ta bort koden innan du beställer.");
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    setError("");
    const payload = { ...details, deliveryMethod, couponCode: couponCode.trim(), expectedPrice: String(displayedPrice) };
    try {
      let response: Response;
      if (isLamp) {
        const body = new FormData();
        Object.entries(payload).forEach(([key, value]) => body.append(key, value));
        images.forEach((file) => body.append("images", file));
        response = await fetch("/api/lithophane", { method: "POST", body });
      } else {
        response = await fetch("/api/minecraft-torch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, quantity: numericQuantity }) });
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (result.code === "PRICE_CHANGED") { setTariff(postNordTariff()); setCouponResult(null); }
        setError(result.error || "Beställningen kunde inte skickas. Försök igen.");
        return;
      }
      if (!result.success || typeof result.orderNumber !== "string" || !Number.isFinite(result.price)) {
        throw new Error("Missing order confirmation");
      }
      setConfirmation({ orderNumber: result.orderNumber, price: result.price, deliveryMethod });
      setImages([]);
      setCustomer(emptyCustomer());
      setCouponCode("");
      setCouponResult(null);
    } catch {
      setError(`Anslutningen bröts och vi kunde inte bekräfta beställningen. Kontakta ${text.email} innan du skickar igen, så undviker vi en dubbelbeställning.`);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  if (confirmation) return (
    <div ref={feedbackRef} tabIndex={-1} role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
      <h2 className="text-xl font-semibold">Tack! Din beställning har skickats.</h2>
      <p className="mt-3">Ordernummer: <strong className="break-all">{confirmation.orderNumber}</strong></p>
      <p className="mt-1">Totalt: <strong>{confirmation.price} kr</strong></p>
      <p className="mt-3 text-sm text-gray-700">Spara ordernumret. {confirmation.deliveryMethod === "pickup" ? "Jag kontaktar dig när beställningen är klar att hämta." : "Jag kontaktar dig om din beställning."}</p>
      <a href={`mailto:${text.email}`} className="mt-3 inline-block text-sm underline underline-offset-4">Frågor? Skriv till {text.email}</a>
      <div className="mt-5"><button type="button" onClick={() => { setConfirmation(null); setQuantity("1"); setDeliveryMethod("shipping"); }} className="rounded-xl border border-emerald-700 bg-white px-4 py-2 text-sm">Gör en ny beställning</button></div>
    </div>
  );

  return (
    <form ref={formRef} name="checkout" autoComplete="on" onSubmit={submitOrder} className="rounded-2xl border bg-white p-4 shadow-sm sm:p-6" aria-busy={submitting}>
      {error && <div ref={errorRef} tabIndex={-1} role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      <fieldset disabled={submitting} className="min-w-0 space-y-6">
        <legend className="text-xl font-semibold">Din beställning</legend>
        {isLamp ? <ProductImagePicker images={images} onChange={setImages} onError={setError} /> : (
          <div>
            <label htmlFor="torch-quantity" className="mb-1 block text-sm font-medium">Antal facklor</label>
            <input id="torch-quantity" name="quantity" type="number" min={1} max={MAX_TORCH_QUANTITY} step={1} required value={quantity} onChange={(event) => setQuantity(event.target.value)} className="w-full rounded-xl border px-3 py-2 sm:max-w-40" />
          </div>
        )}
        <DeliveryMethodSelector value={deliveryMethod} onChange={method => {
          setCustomer(syncCustomerForm(formRef.current!, customer));
          setDeliveryMethod(method);
        }} />
        {deliveryMethod === "shipping" && <ShippingCountryField value={customer} onChange={setCustomer} />}
        <div>
          <h2 className="mb-3 font-semibold">Kontakt & leverans</h2>
          <CustomerFields key={deliveryMethod} value={customer} onChange={setCustomer} deliveryMethod={deliveryMethod} />
        </div>
        <div>
          <label htmlFor="product-coupon" className="mb-1 block text-sm font-medium">Rabattkod (valfritt)</label>
          <div className="flex gap-2">
            <input id="product-coupon" value={couponCode} maxLength={64} onChange={(event) => setCouponCode(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} className="min-w-0 flex-1 rounded-xl border px-3 py-2" aria-describedby={currentCoupon ? "product-coupon-message" : undefined} />
            <button type="button" onClick={applyCoupon} disabled={couponBusy || !quote} className="rounded-xl border px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-60">{couponBusy ? "Kontrollerar…" : "Tillämpa"}</button>
          </div>
          {currentCoupon && <p id="product-coupon-message" role="status" className={`mt-2 text-sm ${currentCoupon.applied ? "text-emerald-800" : "text-red-700"}`}>{currentCoupon.message}</p>}
        </div>
        <div className="rounded-xl bg-gray-50 p-4" aria-live="polite" aria-atomic="true">
          {quote && <>
            <div className="flex justify-between gap-4 text-sm"><span>{isLamp ? "Lithophane-lampa" : `Facklor (${numericQuantity} st), inkl. startavgift`}</span><span>{quote.productPrice} kr</span></div>
            <div className="mt-2 flex justify-between gap-4 text-sm"><span>{quote.delivery.service}</span><span>{quote.delivery.shipping} kr</span></div>
            {quote.delivery.service === "PostNord Service Point" && <p className="mt-1 text-xs text-gray-600">Paketet hämtas hos ett PostNord-ombud.</p>}
            {currentCoupon?.applied && <div className="mt-2 flex justify-between gap-4 text-sm text-emerald-800"><span>Rabatt</span><span>−{quote.total - displayedPrice} kr</span></div>}
          </>}
          {shippingError && <p role="alert" className="text-sm text-red-800">{shippingError}</p>}
          <div className="mt-3 flex justify-between border-t pt-3 text-lg font-semibold"><span>Totalt</span><span>{displayedPrice == null ? "–" : `${displayedPrice} kr`}</span></div>
        </div>
        <button type="submit" disabled={submitting || couponBusy || !quote} className="w-full rounded-xl bg-emerald-700 px-5 py-3 font-medium text-white hover:bg-emerald-800 disabled:opacity-60">{submitting ? "Skickar beställning…" : "Skicka beställning"}</button>
      </fieldset>
    </form>
  );
}
