import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import sharp from "sharp";
import type { File } from "formidable";
import { defaultSite, fields, MAX_SLIDES, photoKeys, photos, sections, textKeys, type SiteContent } from "./siteContent";
import { readSite } from "./siteContentServer";
import { siteDirectory, writeSetting } from "./siteFiles";
import { validateImageUpload } from "./imageValidation";
import { RequestError } from "./requestErrors";

function text(value: unknown, name: string, limit: number, optional = false) {
  if (typeof value !== "string" || (!optional && !value.trim()) || value.length > limit || value.includes("\0")) {
    throw new RequestError(`Kontrollera ”${name}”. Ange ${optional ? "högst " : "1–"}${limit} tecken.`);
  }
  return value.trim();
}

function checkRevision(draft: SiteContent, current: SiteContent) {
  if (draft?.revision !== current.revision) {
    throw new RequestError("En nyare version har publicerats. Kopiera dina ändringar och ladda om sidan innan du fortsätter.", 409);
  }
}

async function prepareImage(file: File) {
  validateImageUpload(file);
  const temporary = file.filepath + ".webp";
  const name = randomUUID() + ".webp";
  try {
    // Normalize orientation, discard metadata and decode within a bounded pixel budget.
    // Buffer each source separately so libvips cannot retain an open Windows
    // file handle after this request's temporary directory is removed.
    const source = await fs.promises.readFile(file.filepath);
    const { width, height } = await sharp(source, { limitInputPixels: 60_000_000 })
      .rotate().resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 }).toFile(temporary);
    return { temporary, name, src: "/api/site-images/" + name, width, height };
  } catch {
    throw new RequestError("Bilden kunde inte läsas. Välj en giltig bild på högst 60 megapixlar.");
  }
}

export async function publishSite(draft: SiteContent, uploads: File[]) {
  const current = readSite();
  checkRevision(draft, current);
  if (!Array.isArray(draft.slides) || draft.slides.length > MAX_SLIDES) {
    throw new RequestError(`Bildspelet får innehålla högst ${MAX_SLIDES} bilder.`);
  }
  const next: SiteContent = { revision: randomUUID(), text: { ...defaultSite.text }, images: { ...defaultSite.images }, slides: [] };
  for (const key of textKeys) {
    const { label, section, max } = fields[key];
    next.text[key] = text(draft.text?.[key], sections[section].label + " – " + label, max);
  }
  if (!/^[^\s<>@,;?&#]+@[^\s<>@,;?&#]+\.[^\s<>@,;?&#]+$/.test(next.text.email)) {
    throw new RequestError("Kontrollera e-postadressen under Om och kontakt.");
  }

  // Never interpret a submitted URL as a file path. Accept known media or
  // a reference to a file in this request, in multipart encounter order.
  const prepared: Awaited<ReturnType<typeof prepareImage>>[] = [];
  for (const upload of uploads) prepared.push(await prepareImage(upload));
  const sources = [...Object.values(current.images), ...Object.values(defaultSite.images)];
  const slides = [...current.slides, ...defaultSite.slides];
  const used = new Set<number>();
  function uploaded(src: string) {
    if (typeof src !== "string" || !/^upload:\d+$/.test(src)) return;
    const index = Number(src.slice(7));
    used.add(index);
    return prepared[index];
  }
  for (const key of photoKeys) {
    const image = draft.images?.[key];
    const source = uploaded(image?.src) || sources.find(s => s.src === image?.src);
    if (!source) throw new RequestError(`Välj en giltig bild för ”${photos[key].label}”.`);
    const { src, width, height } = source;
    next.images[key] = { src, width, height, alt: text(image.alt, photos[key].label + " – alternativtext", 240, key === "logo") };
  }
  next.slides = draft.slides.map((slide, i) => {
    const source = uploaded(slide?.src) || slides.find(s => s.src === slide?.src);
    if (!source) throw new RequestError(`Kontrollera bild ${i + 1} i bildspelet.`);
    const caption = text(slide.caption, `Bildtext ${i + 1}`, 400, true);
    const alt = text(slide.alt, `Alternativtext ${i + 1}`, 240, true);
    if (!caption && !alt) throw new RequestError(`Skriv en bildtext eller alternativtext för bild ${i + 1}.`);
    return { src: source.src, caption, alt };
  });
  if (used.size !== prepared.length) throw new RequestError("Kontrollera de uppladdade bilderna.");

  // Another editor could have published during image processing.
  checkRevision(draft, readSite());
  const directory = path.join(siteDirectory(), "images");
  fs.mkdirSync(directory, { recursive: true });
  const added: string[] = [];
  try {
    for (const file of prepared) {
      const destination = path.join(directory, file.name);
      fs.renameSync(file.temporary, destination);
      added.push(destination);
    }
    writeSetting("content", next);
  } catch (error) {
    for (const file of added) fs.rmSync(file, { force: true });
    throw error;
  }
  return next;
}
