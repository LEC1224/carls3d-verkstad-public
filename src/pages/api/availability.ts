import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../lib/prisma";
import { availableColors } from "../../lib/colors";
import { readPalette } from "../../lib/colorCatalog";
import { SUPPORTED_MATERIALS } from "../../lib/validation";


export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Endast GET stöds." });
  }
  const material = String(req.query.material || "PLA").toUpperCase();
  if (!(SUPPORTED_MATERIALS as readonly string[]).includes(material)) {
    return res.status(400).json({ error: "Välj ett giltigt material." });
  }
  try {
    const rows = await prisma.inventory.findMany({
      where: { material },
    });
    const list = availableColors(readPalette(), rows, material).map(({ initialMaterials, ...color }) => color);
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json(list);
  } catch (e: any) {
    console.error("availability error:", e);
    res.status(500).json({ error: "Kunde inte hämta tillgängliga färger." });
  }
}
