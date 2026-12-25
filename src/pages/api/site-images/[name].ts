import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs";
import path from "path";
import { siteDirectory } from "../../../lib/siteFiles";
import { readSite } from "../../../lib/siteContentServer";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).end();
  }
  const { name } = req.query;
  if (typeof name !== "string" || !/^[a-f0-9-]{36}\.webp$/.test(name)) return res.status(404).end();
  const { slides, images } = readSite();
  if (![...slides, ...Object.values(images)].some(image => image.src === "/api/site-images/" + name)) {
    return res.status(404).end();
  }
  const file = path.join(siteDirectory(), "images", name);
  const stat = await fs.promises.stat(file).catch(() => null);
  if (!stat?.isFile()) return res.status(404).end();
  res.setHeader("Content-Type", "image/webp");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("Content-Length", stat.size);
  if (req.method === "HEAD") return res.status(200).end();
  fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
}
