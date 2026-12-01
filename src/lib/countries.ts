import { RequestError } from "./requestErrors";

// Council of the EU, Schengen area. ISO codes are the values sent by the forms.
export const SCHENGEN_COUNTRIES = [
  { code: "SE", name: "Sverige", dial: "+46" },
  { code: "BE", name: "Belgien", dial: "+32" },
  { code: "BG", name: "Bulgarien", dial: "+359" },
  { code: "DK", name: "Danmark", dial: "+45" },
  { code: "EE", name: "Estland", dial: "+372" },
  { code: "FI", name: "Finland", dial: "+358" },
  { code: "FR", name: "Frankrike", dial: "+33" },
  { code: "GR", name: "Grekland", dial: "+30" },
  { code: "IS", name: "Island", dial: "+354" },
  { code: "IT", name: "Italien", dial: "+39" },
  { code: "HR", name: "Kroatien", dial: "+385" },
  { code: "LV", name: "Lettland", dial: "+371" },
  { code: "LI", name: "Liechtenstein", dial: "+423" },
  { code: "LT", name: "Litauen", dial: "+370" },
  { code: "LU", name: "Luxemburg", dial: "+352" },
  { code: "MT", name: "Malta", dial: "+356" },
  { code: "NL", name: "Nederländerna", dial: "+31" },
  { code: "NO", name: "Norge", dial: "+47" },
  { code: "PL", name: "Polen", dial: "+48" },
  { code: "PT", name: "Portugal", dial: "+351" },
  { code: "RO", name: "Rumänien", dial: "+40" },
  { code: "CH", name: "Schweiz", dial: "+41" },
  { code: "SK", name: "Slovakien", dial: "+421" },
  { code: "SI", name: "Slovenien", dial: "+386" },
  { code: "ES", name: "Spanien", dial: "+34" },
  { code: "CZ", name: "Tjeckien", dial: "+420" },
  { code: "DE", name: "Tyskland", dial: "+49" },
  { code: "HU", name: "Ungern", dial: "+36" },
  { code: "AT", name: "Österrike", dial: "+43" },
] as const;

export function shippingCountry(input: string) {
  const key = input.trim().toLowerCase();
  const country = SCHENGEN_COUNTRIES.find(({ code, name }) => code.toLowerCase() === key || name.toLowerCase() === key);
  if (!country) throw new RequestError("Välj ett leveransland inom Schengen.");
  return country;
}
