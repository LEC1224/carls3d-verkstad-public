import type { PrismaClient } from "@prisma/client";
import { availableColors } from "./colors";
import { readPalette } from "./colorCatalog";
import { RequestError } from "./requestErrors";

export async function validateAvailableColors(prisma: PrismaClient, items: Array<{ material: string; color: string; colorRevision?: string }>) {
  const materials = Array.from(new Set(items.map((item) => item.material)));
  const rows = await prisma.inventory.findMany({ where: { material: { in: materials } } });
  const palette = readPalette();
  const options = new Map(materials.map(material => [material, availableColors(palette, rows, material)]));
  return items.map(item => {
    const selected = options.get(item.material).find(c => c.value === item.color);
    if (!selected) {
      throw new RequestError(`Den valda färgen är inte längre tillgänglig för ${item.material}. Välj en annan färg och beräkna priset igen.`, 400, "COLOR_UNAVAILABLE");
    }
    if (item.colorRevision !== undefined && item.colorRevision !== (selected.revision ?? "")) {
      throw new RequestError(`En färg för ${item.material} har ändrats. Kontrollera färgvalet och beräkna priset igen.`, 409, "COLOR_UNAVAILABLE");
    }
    return selected;
  });
}
