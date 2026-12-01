import type { DeliveryMethod } from "../lib/delivery";
import { SCHENGEN_COUNTRIES } from "../lib/countries";

export type CustomerDetails = {
  name: string;
  email: string;
  phone: string;
  phoneCountryCode: string;
  addressLine1: string;
  addressLine2: string;
  postalCode: string;
  city: string;
  country: string;
};

export const emptyCustomer = (): CustomerDetails => ({
  name: "", email: "", phone: "", phoneCountryCode: "+46", addressLine1: "", addressLine2: "", postalCode: "", city: "", country: "SE",
});

export function ShippingCountryField({ customer, onChange, id }: {
  customer: CustomerDetails; onChange: (value: CustomerDetails) => void; id: string;
}) {
  function changeCountry(code: string) {
    const previous = SCHENGEN_COUNTRIES.find(country => country.code === customer.country);
    const next = SCHENGEN_COUNTRIES.find(country => country.code === code)!;
    const suggestPrefix = !customer.phone && customer.phoneCountryCode === previous?.dial;
    onChange({ ...customer, country: code, phoneCountryCode: suggestPrefix ? next.dial : customer.phoneCountryCode });
  }
  return <div className="mt-4">
    <label htmlFor={id} className="mb-1 block text-sm font-medium">Land</label>
    <select id={id} name="country" autoComplete="shipping country" value={customer.country}
      onChange={event => changeCountry(event.target.value)} className="w-full rounded-xl border bg-white px-3 py-2 sm:max-w-xs">
      {SCHENGEN_COUNTRIES.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
    </select>
  </div>;
}

type Field = { name: keyof CustomerDetails; label: string; autoComplete: string; type?: string; optional?: boolean; wide?: boolean; maxLength: number };

const contactFields: Field[] = [
  { name: "name", label: "Namn", autoComplete: "name", maxLength: 120 },
  { name: "email", label: "E-post", type: "email", autoComplete: "email", maxLength: 254 },
];
const addressFields: Field[] = [
  { name: "addressLine1", label: "Adress", autoComplete: "address-line1", wide: true, maxLength: 200 },
  { name: "addressLine2", label: "Adressrad 2 (valfritt)", autoComplete: "address-line2", wide: true, optional: true, maxLength: 200 },
  { name: "postalCode", label: "Postnummer", autoComplete: "postal-code", maxLength: 20 },
  { name: "city", label: "Ort", autoComplete: "address-level2", maxLength: 100 },
];

export default function CustomerFields({ value, onChange, deliveryMethod, idPrefix }: {
  value: CustomerDetails;
  onChange: (value: CustomerDetails) => void;
  deliveryMethod: DeliveryMethod;
  idPrefix: string;
}) {
  function renderField(field: Field) {
    return (
        <div key={field.name} className={field.wide ? "sm:col-span-2" : undefined}>
          <label htmlFor={`${idPrefix}-${field.name}`} className="mb-1 block text-sm font-medium">{field.label}</label>
          <input
            id={`${idPrefix}-${field.name}`}
            name={field.name}
            type={field.type || "text"}
            value={value[field.name]}
            autoComplete={field.autoComplete}
            required={!field.optional}
            maxLength={field.maxLength}
            onChange={(event) => onChange({ ...value, [field.name]: event.target.value })}
            className="w-full rounded-xl border px-3 py-2"
          />
        </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {contactFields.map(renderField)}
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 sm:col-span-2">
        <div>
          <label htmlFor={idPrefix + "-dial"} className="mb-1 block text-sm font-medium">Landskod</label>
          <input id={idPrefix + "-dial"} type="tel" name="phoneCountryCode" autoComplete="tel-country-code"
            value={value.phoneCountryCode} required maxLength={4} pattern="\+[1-9][0-9]{0,2}" list={idPrefix + "-prefixes"}
            onChange={event => onChange({ ...value, phoneCountryCode: event.target.value })} className="w-full rounded-xl border px-3 py-2" />
          <datalist id={idPrefix + "-prefixes"}>{SCHENGEN_COUNTRIES.map(country =>
            <option key={country.code} value={country.dial}>{country.name}</option>)}</datalist>
        </div>
        <div>
          <label htmlFor={idPrefix + "-phone"} className="mb-1 block text-sm font-medium">Telefon</label>
          <input id={idPrefix + "-phone"} type="tel" name="phone" autoComplete="tel-national" required maxLength={40}
            value={value.phone} onChange={event => onChange({ ...value, phone: event.target.value })} className="w-full rounded-xl border px-3 py-2" />
        </div>
      </div>
      {deliveryMethod === "shipping" && addressFields.map(renderField)}
      {deliveryMethod === "pickup" && <p className="text-sm text-gray-600 sm:col-span-2">Ingen adress behövs vid avhämtning. Jag kontaktar dig när beställningen är klar att hämta.</p>}
    </div>
  );
}
