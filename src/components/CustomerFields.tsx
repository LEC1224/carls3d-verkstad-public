import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import metadata from "libphonenumber-js/metadata.min.json";
import type { FormEvent } from "react";
import { SCHENGEN_COUNTRIES } from "../lib/countries";
import type { DeliveryMethod } from "../lib/delivery";

export const emptyCustomer = () => ({
  name: "", email: "", phone: "", phoneCountryCode: "+46", addressLine1: "", addressLine2: "", postalCode: "", city: "", country: "SE",
});
export type CustomerDetails = ReturnType<typeof emptyCustomer>;

const callingCodes = [...Object.keys(metadata.country_calling_codes), ...Object.keys(metadata.nonGeographic)]
  .sort((a, b) => Number(a) - Number(b)).map(code => "+" + code);

// Autofill can write several controls before the first input event, or submit without one.
export function syncCustomerForm(form: HTMLFormElement, previous: CustomerDetails): CustomerDetails {
  const next = { ...previous };
  const data = new FormData(form);
  for (const key of Object.keys(next) as (keyof CustomerDetails)[]) {
    const field = data.get(key);
    if (typeof field === "string") next[key] = field;
  }

  const phone = next.phone.trim();
  if (/^(?:\+|00)/.test(phone)) {
    const number = parsePhoneNumberFromString(phone.replace(/^00/, "+"), { extract: false });
    if (number?.isPossible() && !number.ext) {
      next.phone = number.nationalNumber;
      next.phoneCountryCode = "+" + number.countryCallingCode;
    }
  } else if (!phone && next.country !== previous.country) {
    const oldCountry = SCHENGEN_COUNTRIES.find(country => country.code === previous.country);
    const newCountry = SCHENGEN_COUNTRIES.find(country => country.code === next.country);
    if (newCountry && next.phoneCountryCode === oldCountry?.dial) next.phoneCountryCode = newCountry.dial;
  }

  const numberField = form.elements.namedItem("phone") as HTMLInputElement;
  const codeField = form.elements.namedItem("phoneCountryCode") as HTMLSelectElement;
  if (numberField.value !== next.phone) numberField.value = next.phone;
  if (codeField.value !== next.phoneCountryCode) codeField.value = next.phoneCountryCode;
  return next;
}

type CustomerFieldProps = { value: CustomerDetails; onChange: (value: CustomerDetails) => void };

export function ShippingCountryField({ value, onChange }: CustomerFieldProps) {
  return <div className="mt-4">
    <label htmlFor="country" className="mb-1 block text-sm font-medium">Land</label>
    <select id="country" name="country" autoComplete="shipping country" defaultValue={value.country}
      onChange={event => onChange(syncCustomerForm(event.currentTarget.form!, value))}
      className="w-full rounded-xl border bg-white px-3 py-2 sm:max-w-xs">
      {SCHENGEN_COUNTRIES.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
    </select>
  </div>;
}

type Field = { name: keyof CustomerDetails; id: string; label: string; autoComplete: string; type?: string; optional?: boolean; wide?: boolean; maxLength: number };
const contactFields: Field[] = [
  { name: "name", id: "full-name", label: "Namn", autoComplete: "name", maxLength: 120 },
  { name: "email", id: "email", label: "E-post", type: "email", autoComplete: "email", maxLength: 254 },
];
const addressFields: Field[] = [
  { name: "addressLine1", id: "address-line1", label: "Adress", autoComplete: "address-line1", wide: true, maxLength: 200 },
  { name: "addressLine2", id: "address-line2", label: "Adressrad 2 (valfritt)", autoComplete: "address-line2", wide: true, optional: true, maxLength: 200 },
  { name: "postalCode", id: "postal-code", label: "Postnummer", autoComplete: "postal-code", maxLength: 20 },
  { name: "city", id: "city", label: "Ort", autoComplete: "address-level2", maxLength: 100 },
];

export default function CustomerFields({ value, onChange, deliveryMethod }: CustomerFieldProps & { deliveryMethod: DeliveryMethod }) {
  const scope = deliveryMethod === "shipping" ? "shipping " : "";
  function sync(event: FormEvent<HTMLInputElement | HTMLSelectElement>) {
    onChange(syncCustomerForm(event.currentTarget.form!, value));
  }
  function renderField(field: Field) {
    return <div key={field.name} className={field.wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={field.id} className="mb-1 block text-sm font-medium">{field.label}</label>
      <input id={field.id} name={field.name} type={field.type || "text"} defaultValue={value[field.name]}
        autoComplete={scope + field.autoComplete} required={!field.optional} maxLength={field.maxLength}
        onInput={sync} className="w-full rounded-xl border px-3 py-2" />
    </div>;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {contactFields.map(renderField)}
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 sm:col-span-2">
        <div>
          <label htmlFor="tel-country-code" className="mb-1 block text-sm font-medium">Landskod</label>
          <select id="tel-country-code" name="phoneCountryCode" autoComplete={scope + "tel-country-code"}
            defaultValue={value.phoneCountryCode} onChange={sync} required className="w-full rounded-xl border bg-white px-3 py-2">
            {callingCodes.map(code => <option key={code} value={code}>{code}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="phone" className="mb-1 block text-sm font-medium">Telefon</label>
          <input id="phone" name="phone" type="tel" autoComplete={scope + "tel-national"} defaultValue={value.phone}
            onInput={sync} required maxLength={40} className="w-full rounded-xl border px-3 py-2" />
        </div>
      </div>
      {deliveryMethod === "shipping" && addressFields.map(renderField)}
      {deliveryMethod === "pickup" && <p className="text-sm text-gray-600 sm:col-span-2">Ingen adress behövs vid avhämtning. Jag kontaktar dig när beställningen är klar att hämta.</p>}
    </div>
  );
}
