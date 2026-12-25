import { useEffect, useRef, useState } from "react";
import { Cross2Icon } from "@radix-ui/react-icons";
import { finishes, type Finish, type PaletteColor } from "../lib/colors";
import { SUPPORTED_MATERIALS } from "../lib/validation";
import ColorSwatch from "./ColorSwatch";

type Props = {
  color?: PaletteColor;
  material: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (body: object) => void;
};

export default function ColorEditor({ color, material, busy, error, onClose, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [label, setLabel] = useState(color?.label ?? "");
  const [hex, setHex] = useState(color?.hex ?? "#214e9d");
  const [finish, setFinish] = useState<Finish>(color?.finish ?? "plain");
  const [materials, setMaterials] = useState([material]);
  const validHex = /^#[0-9a-f]{6}$/i.test(hex);
  const preview = validHex ? hex : "#e2e8f0";

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    element.querySelector("input")?.focus();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="color-title"
      onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
      className="w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/45">
      <form className="p-5 sm:p-6" onSubmit={event => {
        event.preventDefault();
        if (!busy && validHex && label.trim()) {
          onSave({ label, hex, finish, ...(color ? { value: color.value, revision: color.revision } : { materials }) });
        }
      }}>
        <div className="mb-5 flex items-center justify-between gap-2">
          <h2 id="color-title" className="text-xl font-semibold">{color ? "Redigera färg" : "Ny färg"}</h2>
          <button type="button" disabled={busy} onClick={onClose} className="p-2 hover:bg-slate-100" aria-label="Stäng">
            <Cross2Icon className="h-5 w-5" />
          </button>
        </div>
        <fieldset disabled={busy} className="space-y-5 text-sm">
          <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
            <ColorSwatch color={{ hex: preview, finish }} size={60} />
            <div className="min-w-0">
              <p className="break-words text-base font-semibold">{label.trim() || "Förhandsvisning"}</p>
              <p className="text-slate-600">{finish === "plain" ? "Utan effekt" : finishes[finish]}</p>
            </div>
          </div>
          <label className="block font-medium">Färgnamn
            <input required maxLength={60} className="mt-1 block w-full rounded-lg font-normal" placeholder="T.ex. Glitz Sapphire"
              value={label} onChange={event => setLabel(event.target.value)} />
          </label>
          <div className="flex gap-4">
            <label className="font-medium">Grundfärg
              <input type="color" className="mt-1 block h-11 w-20 cursor-pointer rounded-lg bg-white p-1"
                value={preview} onChange={event => setHex(event.target.value)} />
            </label>
            <label className="min-w-0 flex-1 font-medium">Hexkod
              <input required pattern="#[a-fA-F0-9]{6}" maxLength={7} spellCheck={false} aria-invalid={!validHex}
                className="mt-1 block h-11 w-full rounded-lg font-mono font-normal uppercase"
                value={hex} onChange={event => setHex(event.target.value)} />
              {!validHex && <span className="mt-1 block text-xs text-red-700">Skriv en färgkod, t.ex. #214E9D.</span>}
            </label>
          </div>
          <fieldset>
            <legend className="mb-2 font-medium">Yteffekt</legend>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(finishes) as Finish[]).map(key => (
                <label key={key} className="cursor-pointer">
                  <input type="radio" name="finish" className="peer sr-only" value={key} checked={finish === key} onChange={() => setFinish(key)} />
                  <span className={`flex h-full items-center gap-2 rounded-xl border p-2 text-xs peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-700 sm:text-sm ${
                    finish === key ? "border-emerald-700 bg-emerald-50 font-semibold" : ""
                  }`}>
                    <ColorSwatch color={{ hex: preview, finish: key }} size={26} />{finishes[key]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {color ? <p className="text-slate-600">Ändringen gäller alla material. Lagersaldot påverkas inte.</p> :
            <fieldset>
              <legend className="mb-2 font-medium">Tillgänglig för</legend>
              <div className="flex flex-wrap gap-2">
                {SUPPORTED_MATERIALS.map(m => (
                  <label key={m} className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-2 text-xs">
                    <input type="checkbox" className="accent-emerald-700" checked={materials.includes(m)}
                      onChange={e => setMaterials(e.target.checked ? [...materials, m] : materials.filter(x => x !== m))} />
                    {m}
                  </label>
                ))}
              </div>
              {!materials.length && <p className="mt-2 text-slate-600">Färgen sparas som slut för alla material.</p>}
            </fieldset>}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex justify-end gap-2 border-t pt-4">
            <button type="button" onClick={onClose} className="rounded-lg border hover:bg-gray-50">Avbryt</button>
            <button type="submit" disabled={!validHex || !label.trim()} className="rounded-lg bg-black text-white disabled:opacity-50">
              {busy ? "Sparar…" : color ? "Spara ändringar" : "Skapa färg"}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
