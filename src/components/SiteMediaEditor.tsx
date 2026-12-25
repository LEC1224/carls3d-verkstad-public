import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon, UploadIcon } from "@radix-ui/react-icons";
import { PRODUCT_IMAGE_ACCEPT } from "../lib/productUploads";
import { defaultSite, MAX_SLIDES, photos, type PhotoKey, type SiteImage, type SiteSlide } from "../lib/siteContent";

const button = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-40";
export type PickImages = (files: File[]) => string[];

function ImageInput({ label, onFiles, multiple = false, name }: {
  label: string; onFiles: (files: File[]) => void; multiple?: boolean; name: string;
}) {
  return (
    <label className="inline-flex cursor-pointer">
      <input type="file" accept={PRODUCT_IMAGE_ACCEPT} multiple={multiple} aria-label={name}
        className="peer sr-only" onChange={event => {
          const files = Array.from(event.target.files || []);
          event.target.value = "";
          if (files.length) onFiles(files);
        }} />
      <span className={button + " peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-700"}>
        {multiple ? <PlusIcon /> : <UploadIcon />}{label}
      </span>
    </label>
  );
}

export function PhotoEditor({ slot, image, pick, onChange }: {
  slot: PhotoKey; image: SiteImage; pick: PickImages; onChange: (image: SiteImage) => void;
}) {
  const { label } = photos[slot];
  const original = defaultSite.images[slot];
  return (
    <div className="grid gap-4 rounded-xl border p-3 sm:grid-cols-[10rem_1fr]">
      <img src={image.src} alt={image.alt} className="h-36 w-full rounded-lg bg-slate-100 object-contain" />
      <div className="min-w-0 space-y-3">
        <h3 className="font-semibold">{label}</h3>
        <div className="flex flex-wrap gap-2">
          <ImageInput label="Byt bild" name={`Byt bild för ${label}`} onFiles={files => {
            const [src] = pick(files);
            if (src) onChange({ ...image, src });
          }} />
          {image.src !== original.src && (
            <button type="button" className={button} onClick={() => onChange(original)}>Återställ originalbild</button>
          )}
        </div>
        {slot !== "logo" && <label className="block text-sm">Alternativtext för {label.toLocaleLowerCase("sv")}
          <input className="mt-1 block w-full rounded-lg" value={image.alt} maxLength={240}
            onChange={e => onChange({ ...image, alt: e.target.value })} />
        </label>}
      </div>
    </div>
  );
}

export function SlideEditor({ slides, pick, onChange, onError }: {
  slides: SiteSlide[]; pick: PickImages; onChange: (slides: SiteSlide[]) => void; onError: (message: string) => void;
}) {
  function update(index: number, patch: Partial<SiteSlide>) {
    onChange(slides.map((slide, i) => i === index ? { ...slide, ...patch } : slide));
  }
  function move(index: number, target: number) {
    const next = [...slides];
    next.splice(target, 0, ...next.splice(index, 1));
    onChange(next);
    requestAnimationFrame(() => document.getElementById("slide-" + target)?.focus());
  }
  function add(files: File[]) {
    if (files.length + slides.length > MAX_SLIDES) {
      onError(`Bildspelet får innehålla högst ${MAX_SLIDES} bilder.`);
      return;
    }
    const selected = pick(files);
    if (!selected.length) return;
    onChange([...slides, ...selected.map(src => ({ src, alt: "", caption: "" }))]);
    requestAnimationFrame(() => document.getElementById("caption-" + slides.length)?.focus());
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ImageInput label="Lägg till bilder" name="Lägg till bilder" multiple onFiles={add} />
        <span className="text-sm text-slate-600">{slides.length} av {MAX_SLIDES} bilder</span>
      </div>
      {!slides.length && <p className="rounded-lg border border-dashed p-6 text-center text-sm">Bildspelet är dolt när det saknar bilder.</p>}
      <ol className="space-y-4">
        {slides.map((slide, i) => (
          <li key={slide.src + i} id={`slide-${i}`} tabIndex={-1} aria-label={`Bild ${i + 1}`}
            className="scroll-mt-44 rounded-xl border p-3 focus:ring-2 focus:ring-emerald-700 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Bild {i + 1}</h3>
              <div className="flex gap-1">
                <button type="button" disabled={!i} aria-label={`Flytta upp bild ${i + 1}`} className={button}
                  onClick={() => move(i, i - 1)}><ArrowUpIcon /></button>
                <button type="button" disabled={i === slides.length - 1} aria-label={`Flytta ned bild ${i + 1}`} className={button}
                  onClick={() => move(i, i + 1)}><ArrowDownIcon /></button>
                <button type="button" aria-label={`Ta bort bild ${i + 1}`} className={button + " ml-1 text-red-700"}
                  onClick={() => onChange(slides.filter((_, n) => n !== i))}><TrashIcon />Ta bort</button>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-[11rem_1fr]">
              <div className="space-y-2">
                <img src={slide.src} className="aspect-video w-full rounded-lg bg-slate-950 object-contain" alt={slide.alt || slide.caption} />
                <ImageInput name={`Byt bild ${i + 1}`} label="Byt bild" onFiles={files => {
                  const [src] = pick(files);
                  if (src) update(i, { src });
                }} />
              </div>
              <div className="min-w-0 space-y-2 text-sm">
                <label className="block font-medium">Bildtext
                  <textarea id={`caption-${i}`} rows={2} maxLength={400} value={slide.caption}
                    className="mt-1 block w-full scroll-mt-44 rounded-lg font-normal" onChange={e => update(i, { caption: e.target.value })} />
                </label>
                <label className="block font-medium">Alternativtext
                  <input value={slide.alt} className="mt-1 block w-full rounded-lg font-normal" maxLength={240}
                    placeholder="Använd bildtexten" onChange={e => update(i, { alt: e.target.value })} />
                </label>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-between gap-2">
        {slides.length > 2 && <ImageInput label="Lägg till fler bilder" name="Lägg till fler bilder" multiple onFiles={add} />}
        <button type="button" className="text-sm text-slate-600 underline" onClick={() => {
          if (confirm("Ersätt bildspelet med webbplatsens originalbilder och bildtexter?")) onChange(defaultSite.slides);
        }}>Återställ originalbildspel</button>
      </div>
    </div>
  );
}
