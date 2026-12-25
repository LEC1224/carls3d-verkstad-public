import { defaultSite, type SiteContent } from "./siteContent";
import { readSetting } from "./siteFiles";

export function readSite(): SiteContent {
  const saved = readSetting<Partial<SiteContent>>("content", {});
  return {
    ...defaultSite, ...saved,
    text: { ...defaultSite.text, ...saved.text },
    images: { ...defaultSite.images, ...saved.images },
  };
}

export function publicPageProps() {
  return { props: { site: readSite() } };
}
