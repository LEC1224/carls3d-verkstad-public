import { useEffect, useRef, useState } from "react";
import { Cross2Icon } from "@radix-ui/react-icons";
import { sections, type Section, type SiteContent } from "../lib/siteContent";

export default function SitePreview({ section, draft, onClose }: {
  section: Section; draft: SiteContent; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [mobile, setMobile] = useState(false);
  const [path, anchor] = sections[section].path.split("#");
  useEffect(() => {
    const element = dialog.current;
    function ready(event: MessageEvent) {
      if (event.origin === location.origin && event.source === frame.current?.contentWindow && event.data?.type === "site-preview-ready") {
        frame.current.contentWindow.postMessage({ type: "site-draft", site: draft }, location.origin);
      }
    }
    window.addEventListener("message", ready);
    element.showModal();
    return () => {
      element.close();
      window.removeEventListener("message", ready);
    };
  }, [draft]);

  return (
    <dialog ref={dialog} onCancel={onClose} aria-label="Förhandsvisning"
      className="h-[95dvh] w-[96vw] max-w-none rounded-2xl bg-slate-100 shadow-xl backdrop:bg-black/50">
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center justify-between gap-1 border-b bg-white px-3 py-2">
          <strong className="text-sm">Förhandsvisning</strong>
          <button type="button" aria-pressed={mobile} className="hidden rounded-lg border text-sm sm:block"
            onClick={() => setMobile(!mobile)}>{mobile ? "Visa full bredd" : "Visa mobilbredd"}</button>
          <button type="button" className="flex items-center gap-2 px-2 text-sm" onClick={onClose}><Cross2Icon />Stäng</button>
        </div>
        <iframe ref={frame} title="Förhandsvisning av sidan" src={path + "?sitePreview=1" + (anchor ? "#" + anchor : "")}
          className={`mx-auto min-h-0 w-full flex-1 border-0 bg-white ${mobile ? "max-w-[390px]" : ""}`} />
      </div>
    </dialog>
  );
}
