import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "../../../lib/adminAuth";
import { readPalette, saveColor } from "../../../lib/colorCatalog";
import { publicError } from "../../../lib/requestErrors";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdmin(req, res)) return;
  try {
    if (req.method === "GET") return res.status(200).json(readPalette());
    if (req.method === "POST" || req.method === "PATCH") {
      const creating = req.method === "POST";
      const color = saveColor(req.body, creating);
      return res.status(creating ? 201 : 200).json(color);
    }
    res.setHeader("Allow", "GET, POST, PATCH");
    return res.status(405).json({ error: "Metoden stöds inte." });
  } catch (error) {
    const { status, ...body } = publicError(error, "Kunde inte läsa eller spara färgen.");
    if (status === 500) console.error("Color catalog error", error);
    return res.status(status).json(body);
  }
}
