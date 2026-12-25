import { useEffect, useRef, useState } from "react";
import type { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { ArrowLeftIcon, CheckIcon, EyeOpenIcon, ResetIcon } from "@radix-ui/react-icons";
import { isAdminRequest } from "../../lib/adminAuth";
import { readSite } from "../../lib/siteContentServer";
import { fields, photoKeys, photos, sections, SITE_UPLOAD_BYTES, textKeys, type Section, type SiteContent } from "../../lib/siteContent";
import { validateProductImages } from "../../lib/productUploads";
import { PhotoEditor, SlideEditor } from "../../components/SiteMediaEditor";
import SitePreview from "../../components/SitePreview";

export function getServerSideProps({ req, res }: GetServerSidePropsContext) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!isAdminRequest(req)) return { redirect: { destination: "/admin-login?next=/admin/innehall", permanent: false } };
  return { props: { site: readSite() } };
}

const sectionKeys = Object.keys(sections) as Section[];
function sectionValue(site: SiteContent, section: Section) {
  if (section === "slides") return site.slides;
  return [
    ...textKeys.filter(k => fields[k].section === section).map(k => site.text[k]),
    ...photoKeys.filter(k => photos[k].section === section).map(k => site.images[k]),
  ];
}

function publicationData(site: SiteContent, files: Map<string, File>) {
  const form = new FormData();
  let total = 0;
  let index = 0;
  const content = JSON.stringify(site, (key, value) => {
    const file = key === "src" && files.get(value);
    if (!file) return value;
    total += file.size;
    form.append("images", file);
    return "upload:" + index++;
  });
  if (total > SITE_UPLOAD_BYTES) throw new Error("Publicera högst 90 MB nya bilder åt gången.");
  form.append("content", content);
  return form;
}

export default function ContentEditor({ site }: { site: SiteContent }) {
  const [published, setPublished] = useState(site);
  const [draft, setDraft] = useState(site);
  const [section, setSection] = useState<Section>("slides");
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [success, setSuccess] = useState(false);
  const files = useRef(new Map<string, File>());
  const changed = sectionKeys.filter(key => JSON.stringify(sectionValue(draft, key)) !== JSON.stringify(sectionValue(published, key)));
  const dirty = changed.length > 0;
  const slots = photoKeys.filter(key => photos[key].section === section);

  useEffect(() => {
    if (!dirty) return;
    function leave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);

  useEffect(() => {
    const used = new Set([...draft.slides, ...Object.values(draft.images)].map(image => image.src));
    files.current.forEach((_, src) => {
      if (!used.has(src)) {
        URL.revokeObjectURL(src);
        files.current.delete(src);
      }
    });
  }, [draft]);

  useEffect(() => () => files.current.forEach((_, src) => URL.revokeObjectURL(src)), []);

  function change(patch: Partial<SiteContent>) {
    setDraft({ ...draft, ...patch });
    setSuccess(false);
    setError("");
  }
  function choose(key: Section) {
    setSection(key);
    window.scrollTo(0, 0);
  }
  function undo() {
    if (!confirm(`Ångra alla opublicerade ändringar i ”${sections[section].label}”?`)) return;
    if (section === "slides") return change({ slides: published.slides });
    const text = { ...draft.text };
    const images = { ...draft.images };
    for (const key of textKeys) if (fields[key].section === section) text[key] = published.text[key];
    for (const key of slots) images[key] = published.images[key];
    change({ text, images });
  }

  function pick(selected: File[]) {
    for (const file of selected) {
      const problem = validateProductImages([file]);
      if (problem) { setError(problem); return []; }
    }
    return selected.map(file => {
      const url = URL.createObjectURL(file);
      files.current.set(url, file);
      return url;
    });
  }
  async function publish() {
    if (!dirty || saving) return;
    const empty = textKeys.find(k => !draft.text[k].trim());
    if (empty) {
      choose(fields[empty].section);
      setError(`Fyll i ”${fields[empty].label}”.`);
      requestAnimationFrame(() => document.getElementById("text-" + empty)?.focus());
      return;
    }
    const missingAlt = photoKeys.find(k => k !== "logo" && !draft.images[k].alt.trim());
    if (missingAlt) {
      choose(photos[missingAlt].section as Section);
      setError(`Fyll i alternativtext för ${photos[missingAlt].label.toLocaleLowerCase("sv")}.`);
      return;
    }
    const missing = draft.slides.findIndex(s => !s.caption.trim() && !s.alt.trim());
    if (missing !== -1) {
      choose("slides");
      setError(`Skriv en bildtext eller alternativtext för bild ${missing + 1}.`);
      requestAnimationFrame(() => document.getElementById("caption-" + missing)?.focus());
      return;
    }
    setSaving(true);
    setError("");
    setExpired(false);
    setSuccess(false);
    try {
      const response = await fetch("/api/admin/content", { method: "POST", body: publicationData(draft, files.current) });
      const saved = await response.json().catch(() => null);
      if (response.status === 401) {
        setExpired(true);
        throw new Error("Din inloggning har gått ut.");
      }
      if (!response.ok || !saved?.revision) throw new Error(saved?.error || "Kunde inte bekräfta publiceringen. Kontrollera webbplatsen.");
      setPublished(saved);
      setDraft(saved);
      setSuccess(true);
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "Kontrollera anslutningen och försök igen. Dina ändringar finns kvar.");
    } finally { setSaving(false); }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Head><title>Sidinnehåll – Admin</title><meta name="robots" content="noindex, nofollow" /></Head>
      <header className="sticky top-0 z-10 border-b bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <a href="/admin" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:underline"><ArrowLeftIcon /> Admin</a>
            <h1 className="border-l pl-3 text-xl font-semibold">Sidinnehåll</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span role="status" className="mr-2 hidden text-slate-600 lg:block">
              {dirty ? `Ändrade avsnitt (${changed.length})` : success ? "Publicerat" : ""}
            </span>
            <button type="button" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2.5 hover:bg-slate-50"
              onClick={() => setPreview(true)} disabled={saving}><EyeOpenIcon />Förhandsgranska</button>
            <button type="button" onClick={publish} disabled={!dirty || saving}
              className="rounded-xl bg-black px-4 py-2.5 font-medium text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600">
              {saving ? "Publicerar…" : "Publicera"}
            </button>
          </div>
          <select aria-label="Välj avsnitt" className="w-full rounded-lg bg-white text-sm md:hidden" value={section}
            onChange={event => choose(event.target.value as Section)}>
            {sectionKeys.map(key => <option key={key} value={key}>{sections[key].label}{changed.includes(key) ? " •" : ""}</option>)}
          </select>
          {error && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            {error} {expired && <a className="underline" target="_blank" rel="noopener" href="/admin-login">Logga in i en ny flik och försök igen.</a>}
          </p>}
          {success && !error && <p role="status" className="flex w-full items-center gap-2 text-sm text-emerald-800">
            <CheckIcon /> Ändringarna är publicerade. <a href={sections[section].path} target="_blank" rel="noopener" className="underline">Visa sidan</a>
          </p>}
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl items-start gap-6 px-3 py-5 sm:px-6 md:grid-cols-[14rem_minmax(0,1fr)] md:py-8">
        <nav className="sticky top-36 hidden space-y-1 md:block" aria-label="Avsnitt">
          {sectionKeys.map(key => <button key={key} type="button" aria-current={section === key ? "true" : undefined}
            className={`flex w-full items-center justify-between rounded-xl p-3 text-left text-sm font-medium ${
              key === section ? "bg-slate-900 text-white" : "hover:bg-slate-200"
            }`} onClick={() => choose(key)}>
            {sections[key].label}
            {changed.includes(key) && <span className="h-2 w-2 rounded-full bg-emerald-500"><span className="sr-only">Ändrat</span></span>}
          </button>)}
        </nav>

        <section className="min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">{sections[section].label}</h2>
            <button type="button" className="inline-flex items-center gap-1.5 px-1 text-sm text-slate-700 hover:underline disabled:text-slate-400"
              onClick={undo} disabled={saving || !changed.includes(section)}><ResetIcon />Ångra avsnitt</button>
          </div>
          <fieldset disabled={saving} className="min-w-0 space-y-5 disabled:opacity-70">
            {(section === "slides" || slots.length > 0) && (
              <p className="text-sm text-slate-600">JPG, PNG eller WebP. Högst 20 MB per bild och 90 MB per publicering.</p>
            )}
            {section === "slides" && <SlideEditor slides={draft.slides} pick={pick} onChange={slides => change({ slides })} onError={setError} />}
            {slots.map(key => <PhotoEditor key={key} slot={key} image={draft.images[key]} pick={pick}
              onChange={image => change({ images: { ...draft.images, [key]: image } })} />)}
            {section === "about" && <p className="text-sm text-slate-600">I presentationstexterna blir varje rad ett stycke. Skriv **fetstil** för att markera ord.</p>}
            {textKeys.filter(k => fields[k].section === section).map(key => {
              const { label, rows, max } = fields[key];
              const props = {
                id: "text-" + key, value: draft.text[key], maxLength: max,
                className: "mt-1.5 block w-full scroll-mt-52 rounded-lg border-slate-300 px-3 py-2.5 text-base font-normal",
                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  change({ text: { ...draft.text, [key]: event.target.value } }),
              };
              return <div key={key}>
                <label htmlFor={props.id} className="block text-sm font-medium">{label}</label>
                {rows > 1 ? <textarea {...props} rows={rows} /> : <input {...props} type={key === "email" ? "email" : "text"} />}
                {key === "email" && <p className="mt-1 text-sm text-slate-600">Ändrar den publika adressen. Ordermejl skickas som tidigare.</p>}
              </div>;
            })}
          </fieldset>
        </section>
      </main>
      {preview && <SitePreview section={section} draft={draft} onClose={() => setPreview(false)} />}
    </div>
  );
}
