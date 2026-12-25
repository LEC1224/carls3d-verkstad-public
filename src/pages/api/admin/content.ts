import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "../../../lib/adminAuth";
import { parseUpload, uploadedFiles } from "../../../lib/uploads";
import { MAX_IMAGE_SIZE } from "../../../lib/validation";
import { MAX_SLIDES, photoKeys, SITE_UPLOAD_BYTES } from "../../../lib/siteContent";
import { publishSite } from "../../../lib/publishSite";
import { publicError, RequestError } from "../../../lib/requestErrors";

export const config = { api: { bodyParser: false } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdmin(req, res)) return;
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Endast POST stöds." });
  }
  let upload: Awaited<ReturnType<typeof parseUpload>> | undefined;
  try {
    upload = await parseUpload(req, {
      maxFileSize: MAX_IMAGE_SIZE, maxFiles: MAX_SLIDES + photoKeys.length,
      maxTotalFileSize: SITE_UPLOAD_BYTES, maxFieldsSize: 256 * 1024,
    });
    const data = upload.fields.content;
    if (data?.length !== 1) throw new RequestError("Sidinnehåll saknas.");
    let draft;
    try { draft = JSON.parse(data[0]); }
    catch { throw new RequestError("Kunde inte läsa sidinnehållet."); }
    return res.status(200).json(await publishSite(draft, uploadedFiles(upload.files, "images")));
  } catch (error) {
    const { status, ...body } = publicError(error, "Kunde inte publicera. Försök igen.");
    if (status === 500) console.error("Site publication failed", error);
    return res.status(status).json(body);
  } finally {
    await upload?.cleanup().catch(error => console.error("Content upload cleanup failed", error));
  }
}
