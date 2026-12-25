import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { defaultSite, type SiteContent } from "../lib/siteContent";

const SiteContext = createContext<SiteContent>(defaultSite);
export const useSite = () => useContext(SiteContext);

export function SiteProvider({ site, children }: { site?: SiteContent; children: ReactNode }) {
  const [preview, setPreview] = useState<SiteContent | null>(null);
  useEffect(() => {
    if (window.parent === window || !new URLSearchParams(location.search).has("sitePreview")) return;
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== "site-draft") return;
      setPreview(event.data.site);
      requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
    }
    window.addEventListener("message", receive);
    window.parent.postMessage({ type: "site-preview-ready" }, location.origin);
    return () => window.removeEventListener("message", receive);
  }, []);

  return <SiteContext.Provider value={preview ?? site ?? defaultSite}>
    {preview ? <div onClickCapture={e => {
      if ((e.target as Element).closest("a")) e.preventDefault();
    }} onSubmitCapture={e => { e.preventDefault(); e.stopPropagation(); }}>{children}</div> : children}
  </SiteContext.Provider>;
}
