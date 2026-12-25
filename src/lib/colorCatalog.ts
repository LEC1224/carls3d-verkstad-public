import { randomUUID } from "crypto";
import { ALL_COLORS, finishes, type PaletteColor } from "./colors";
import { SUPPORTED_MATERIALS } from "./validation";
import { RequestError } from "./requestErrors";
import { readSetting, writeSetting } from "./siteFiles";

export function readPalette() {
  const palette = new Map<string, PaletteColor>(ALL_COLORS.map(color => [color.value, color]));
  for (const color of readSetting<PaletteColor[]>("colors", [])) palette.set(color.value, color);
  return Array.from(palette.values());
}

export function saveColor(body: Record<string, unknown>, creating: boolean) {
  const label = typeof body?.label === "string" ? body.label.normalize().trim().replace(/\s+/g, " ") : "";
  if (!label || label.length > 60 || /[\u0000-\u001f\u007f]/.test(label)) {
    throw new RequestError("Ange ett färgnamn på högst 60 tecken.");
  }
  if (typeof body.hex !== "string" || !/^#[a-f0-9]{6}$/i.test(body.hex)) {
    throw new RequestError("Ange en färgkod med # och sex hexadecimala tecken.");
  }
  const finish = body.finish ?? "plain";
  if (typeof finish !== "string" || !Object.prototype.hasOwnProperty.call(finishes, finish)) {
    throw new RequestError("Välj en giltig yteffekt.");
  }

  const palette = readPalette();
  const existing = creating ? undefined : palette.find(c => c.value === body.value);
  if (!creating && !existing) throw new RequestError("Färgen finns inte.", 404);
  if (existing && existing.revision !== body.revision) {
    throw new RequestError("Färgen har ändrats. Stäng rutan och uppdatera lagret innan du försöker igen.", 409);
  }
  if (palette.some(c => c !== existing && c.label.toLocaleLowerCase("sv") === label.toLocaleLowerCase("sv"))) {
    throw new RequestError("Det finns redan en färg med det namnet.", 409);
  }
  const materials = creating ? body.materials : existing.initialMaterials;
  if (creating && (!Array.isArray(materials) || materials.length > SUPPORTED_MATERIALS.length ||
      materials.some(m => !SUPPORTED_MATERIALS.includes(m)))) {
    throw new RequestError("Välj giltiga material.");
  }
  const color: PaletteColor = {
    value: existing?.value ?? `custom-${randomUUID()}`,
    label, hex: body.hex.toLowerCase(), finish: finish as PaletteColor["finish"],
    initialMaterials: materials as string[] | undefined, revision: randomUUID(),
  };
  // Only persist additions and overrides. New built-in defaults still appear after upgrades.
  const next = creating ? [...palette, color] : palette.map(c => c === existing ? color : c);
  writeSetting("colors", next.filter(c => c.revision));
  return color;
}
