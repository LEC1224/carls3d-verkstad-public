import fs from "fs";
import path from "path";
import os from "os";
import sharp from "sharp";
import type { File } from "formidable";
import { defaultSite, MAX_SLIDES, type SiteContent } from "../src/lib/siteContent";
import { readSite } from "../src/lib/siteContentServer";
import { publishSite } from "../src/lib/publishSite";
import { siteDirectory } from "../src/lib/siteFiles";
import siteImage from "../src/pages/api/site-images/[name]";

let directory: string;
beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "content-"));
  jest.spyOn(process, "cwd").mockReturnValue(directory);
});
afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function picture(name: string) {
  const filepath = path.join(directory, name);
  await sharp({ create: { width: 120, height: 80, channels: 3, background: "blue" } })
    .withMetadata().png().toFile(filepath);
  return { filepath, originalFilename: name } as File;
}

async function head(name: string) {
  const res = { status: jest.fn(), setHeader: jest.fn(), end: jest.fn() };
  res.status.mockReturnValue(res);
  await siteImage({ method: "HEAD", query: { name } } as any, res as any);
  return res;
}

test("publishes text, reordered slides and normalized images in a single revision", async () => {
  expect(readSite()).toEqual(defaultSite);
  const draft = structuredClone(defaultSite);
  draft.text.heading = "Ny rubrik";
  draft.images.torch.src = "upload:1";
  draft.images.torch.width = 99999;
  draft.slides = [draft.slides[3], { src: "upload:0", caption: "Nytt exempel", alt: "" }];
  const saved = await publishSite(draft, [await picture("one.png"), await picture("two.png")]);
  expect(saved.revision).toBeTruthy();
  expect(readSite()).toEqual(saved);
  expect(saved.text.heading).toBe("Ny rubrik");
  expect(saved.slides[0]).toEqual(defaultSite.slides[3]);
  expect(saved.slides[1].src).toMatch(/^\/api\/site-images\/[a-f0-9-]+\.webp$/);
  expect(saved.images.torch).toMatchObject({ width: 120, height: 80 });
  const image = path.basename(saved.images.torch.src);
  const metadata = await sharp(fs.readFileSync(path.join(siteDirectory(), "images", image))).metadata();
  expect(metadata.format).toBe("webp");
  expect(metadata.exif).toBeUndefined();
  expect((await head(image)).status).toHaveBeenCalledWith(200);
  expect((await head("../" + image)).status).toHaveBeenCalledWith(404);
  await expect(publishSite(draft, [])).rejects.toMatchObject({ statusCode: 409 });
  expect(readSite()).toEqual(saved);
  const hidden = await publishSite({ ...saved, slides: [], images: defaultSite.images }, []);
  expect(hidden.slides).toEqual([]);
  expect((await head(image)).status).toHaveBeenCalledWith(404);
});

test.each<[string, (draft: SiteContent) => void]>([
  ["unknown media", draft => { draft.images.logo.src = "/uploads/private.png"; }],
  ["external URL", draft => { draft.slides[0].src = "https://example.test/a.jpg"; }],
  ["missing upload", draft => { draft.slides[0].src = "upload:5"; }],
  ["too many slides", draft => { draft.slides = Array(MAX_SLIDES + 1).fill(draft.slides[0]); }],
  ["unlabeled slide", draft => { draft.slides[0].caption = "  "; }],
  ["invalid contact", draft => { draft.text.email = "mailto:a@site.test?bcc=test"; }],
  ["empty title", draft => { draft.text.orderTitle = " "; }],
  ["oversized field", draft => { draft.text.bio = "a".repeat(9000); }],
])("rejects %s without replacing published content", async (_, modify) => {
  const saved = await publishSite(defaultSite, []);
  const draft = structuredClone(saved);
  modify(draft);
  await expect(publishSite(draft, [])).rejects.toMatchObject({ statusCode: 400 });
  expect(readSite()).toEqual(saved);
});

test("rejects corrupt image bytes and keeps the previous revision", async () => {
  const file = await picture("broken.png");
  fs.truncateSync(file.filepath, 12);
  const draft = structuredClone(defaultSite);
  draft.slides[0].src = "upload:0";
  await expect(publishSite(draft, [file])).rejects.toMatchObject({ statusCode: 400 });
  expect(readSite()).toEqual(defaultSite);
  expect(fs.existsSync(siteDirectory())).toBe(false);
});
