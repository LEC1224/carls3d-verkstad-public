import gallery from "../../public/slide/manifest.json";
import { CONTACT_EMAIL } from "./contact";

export const sections = {
  slides: { label: "Bildspel", path: "/#bildspel" },
  home: { label: "Startsida", path: "/" },
  guide: { label: "Material och frågor", path: "/#material" },
  order: { label: "Beställ 3D-utskrift", path: "/bestall" },
  lamp: { label: "Lithophane-lampa", path: "/lithophane" },
  torch: { label: "Minecraft-fackla", path: "/minecraft-torch" },
  about: { label: "Om och kontakt", path: "/om-kontakt" },
  shared: { label: "Sidhuvud och sidfot", path: "/" },
};
export type Section = keyof typeof sections;

function field(section: Section, label: string, initial: string, max = 120, rows = 1) {
  return { section, label, initial, max, rows };
}

export const fields = {
  badge: field("home", "Text ovanför rubriken", "🧵 FDM-utskrift • PLA/PETG/ABS/ASA/TPU"),
  heading: field("home", "Huvudrubrik", "3D-utskrifter på beställning –\nCarl’s 3D-verkstad", 160, 2),
  intro: field("home", "Introduktion", "Snabba och snygga prototyper, reservdelar, inredning och presenter. Jag skriver ut med en BambuLab P1S (25×25×25 cm) och kan skriva i upp till fyra färger i samma 3D-modell.", 1200, 4),
  orderLink: field("home", "Knapp till beställning", "Beställ 3D-utskrift", 50),
  lampLink: field("home", "Knapp till lampan", "Lithophane-lampa", 50),
  equipmentTitle: field("home", "Rubrik för ruta 1", "Modern utrustning"),
  equipment: field("home", "Text i ruta 1", "BambuLab P1S ger hög ytfinish, pålitlig kalibrering och bra resultat i flera material.", 600, 3),
  materialsTitle: field("home", "Rubrik för ruta 2", "Flera material"),
  materials: field("home", "Text i ruta 2", "PLA & PETG (0,5 kr/g), ABS & ASA (1 kr/g), TPU (3 kr/g). Färgutbudet varierar – fråga gärna!", 600, 3),
  processTitle: field("home", "Rubrik för ruta 3", "Enkel process"),
  process: field("home", "Text i ruta 3", "Ladda upp STL/OBJ, välj material & färg per fil. Offert direkt – betalning via Swish.", 600, 3),

  guideTitle: field("guide", "Rubrik", "Material – vad ska jag välja?"),
  plaTitle: field("guide", "Rubrik för PLA", "PLA – standard & dekor"),
  plaGuide: field("guide", "PLA, en punkt per rad", "Lätt att skriva ut, många färger, bra ytfinish.\nFör inredning, figurer, prototyper, enklare reservdelar.\nMjuknar vid ~55–60 °C.", 800, 4),
  petgTitle: field("guide", "Rubrik för PETG", "PETG – slitstarkt & halvsegt"),
  petgGuide: field("guide", "PETG, en punkt per rad", "Mer slagtåligt än PLA, tål fukt bättre.\nBra till hållare, krokar, kökslådsinsatser, utomhus med måttlig värme.\nKan bli lite glansig yta.", 800, 4),
  absTitle: field("guide", "Rubrik för ABS och ASA", "ABS / ASA – värmetåligt"),
  absGuide: field("guide", "ABS och ASA, en punkt per rad", "Tål hög värme.\nFör bilen, motorer, utomhus.\nASA tål sol/UV bättre än ABS.", 800, 4),
  tpuTitle: field("guide", "Rubrik för TPU", "TPU – flexibelt (gummi-likt)"),
  tpuGuide: field("guide", "TPU, en punkt per rad", "Böjligt och stötdämpande.\nFör skydd, packningar, remmar, fötter.", 800, 3),
  question1: field("guide", "Fråga 1", "Behöver jag välja infill/väggtjocklek?"),
  answer1: field("guide", "Svar 1", "Nej, jag använder bra standarder. Skicka ett mail i samband med beställningen om du behöver extra hållfasthet eller av andra skäl vill specificera infill/väggtjocklek.", 1200, 4),
  question2: field("guide", "Fråga 2", "Tål delarna vatten/utomhus?"),
  answer2: field("guide", "Svar 2", "3D-utskrifter blir aldrig helt vattentäta, men välj PETG eller ASA för utomhusbruk. PLA trivs bäst skyddad från UV och väta.", 1200, 4),
  question3: field("guide", "Fråga 3", "Hur väljer jag färg?"),
  answer3: field("guide", "Svar 3", "Färgutbudet varierar. Se beställningssidan eller kontakta mig! Om du vill ha en specifik plasttyp och färg kan jag beställa en rulle för din utskrift, till högre pris.", 1200, 4),
  question4: field("guide", "Fråga 4", "Passform & toleranser"),
  answer4: field("guide", "Svar 4", "Standardtolerans fungerar oftast. Vid presspassning, skicka ett mail om vad delen ska passa mot och vilka mått som gäller.", 1200, 4),

  orderTitle: field("order", "Rubrik", "Beställ 3D-utskrift"),
  orderIntro: field("order", "Introduktion", "Ladda upp STL/OBJ, välj material och färg per fil och beräkna priset. Fyll sedan i kontakt och leverans för att skicka din beställning.", 1000, 4),
  orderHelp: field("order", "Text före kontaktlänken", "Behöver du hjälp med filerna?"),
  PLA: field("order", "Materialinfo för PLA", "Snyggast finish. Fossilfri plast från förnyelsebara källor.", 280, 2),
  PETG: field("order", "Materialinfo för PETG", "Slag- och fukttåligt. Klarar högre temperaturer än PLA.", 280, 2),
  ABS: field("order", "Materialinfo för ABS", "Värmetåligt. Bra för bilar, maskiner och andra varma miljöer.", 280, 2),
  ASA: field("order", "Materialinfo för ASA", "Som ABS men UV-tåligt. Bäst utomhus.", 280, 2),
  TPU: field("order", "Materialinfo för TPU", "Flexibelt (gummi-likt). Packningar, skydd, dämpning.", 280, 2),

  lampTitle: field("lamp", "Rubrik", "Beställ Lithophane-lampa"),
  lampDescription: field("lamp", "Beskrivning", "En personlig lampa med dina fyra bilder. När ljuset tänds framträder motiven i den vita kuben.", 2000, 5),
  lampIncludes: field("lamp", "Det här ingår", "I priset ingår kuben i vit PLA, LED-ljuskälla och 3,5 m sladd med strömbrytare.", 1200, 3),
  torchTitle: field("torch", "Rubrik", "Beställ väggmonterad Minecraft-fackla"),
  torchDescription: field("torch", "Beskrivning", "En väggansluten 3D-printad Minecraft-fackla som passar fint i spelrum, barnrum eller som nördig detalj i hemmet.", 2000, 5),
  torchIncludes: field("torch", "Det här ingår", "I priset ingår utskrifterna, LED-ljuskälla, 3 m sladd med strömbrytare, montering och skruvar.", 1200, 3),

  aboutTitle: field("about", "Rubrik", "Om tjänsten"),
  about: field("about", "Om tjänsten", "Jag använder en **BambuLab P1S** – en modern FDM-skrivare med byggvolym **256 × 256 × 256 mm**. Den levererar utskrifter med hög precision och pålitlighet.\nTack vare **AMS-systemet** kan P1S skriva ut i upp till fyra färger eller material i samma utskrift. Det gör det möjligt att beställa projekt med flerfärgseffekter eller kombinationer av material.\nMaskinen är optimerad för vanliga material som PLA, PETG, ABS, ASA och TPU, och klarar även mer krävande geometrier med stödmaterial.", 4000, 9),
  businessTitle: field("about", "Rubrik för verksamheten", "Liten verksamhet"),
  business: field("about", "Om verksamheten", "Detta är en liten, hobbybaserad verksamhet med begränsat lager. Produkterna tillverkas på beställning, vilket innebär att leveranstiden kan variera något beroende på kö och tillgänglighet av filament.\nAlla försändelser skickas via **PostNord** enligt deras prisband, och betalning sker enkelt via **Swish**.\nMålet är att erbjuda hög kvalitet och personlig service snarare än massproduktion.", 4000, 7),
  bioTitle: field("about", "Rubrik för presentationen", "Vem är jag?"),
  bio: field("about", "Presentation", "Jag som driver denna tjänst heter Carl och brinner för 3D-utskrifter, teknik och att hjälpa andra att förverkliga sina idéer.", 3000, 4),
  contactLine: field("about", "Text före e-postadressen", "Har du frågor eller specialförfrågningar är du varmt välkommen att höra av dig på", 400, 2),
  email: field("about", "Kontaktadress på webbplatsen", CONTACT_EMAIL, 254),

  brand: field("shared", "Namn i sidhuvud och sidfot", "Carl’s 3D‑verkstad", 50),
  navOrder: field("shared", "Menylänk till beställning", "Beställ", 26),
  navLamp: field("shared", "Menylänk till lampan", "Lithophane-lampa", 26),
  navTorch: field("shared", "Menylänk till facklan", "Minecraft-fackla", 26),
  navAbout: field("shared", "Menylänk till kontaktsidan", "Om & kontakt", 26),
  tagline: field("shared", "Text under logotypen", "3D‑utskrifter på beställning"),
  delivery: field("shared", "Leverans och betalning", "Frakt med PostNord. Betalning via Swish efter bekräftad order.", 500, 3),
  stock: field("shared", "Lagerinformation", "Liten verkstad – begränsat lager och färgutbud.", 500, 3),
};
export type TextKey = keyof typeof fields;
export const textKeys = Object.keys(fields) as TextKey[];

export type SiteImage = { src: string; width: number; height: number; alt: string };
export const photos = {
  lamp: { section: "lamp", label: "Lampbild", src: "/lithophane-cube.jpg", width: 1920, height: 1440, alt: "Exempel på lithophane-kub" },
  torch: { section: "torch", label: "Fackelbild", src: "/minecraft-torch.jpg", width: 1920, height: 1440, alt: "3D-printad Minecraft-fackla för väggmontering" },
  printer: { section: "about", label: "Skrivare", src: "/printer.png", width: 800, height: 1000, alt: "BambuLab P1S 3D-skrivare" },
  portrait: { section: "about", label: "Porträtt", src: "/carl.jpg", width: 2048, height: 2048, alt: "Carl, som driver 3D-verkstaden" },
  logo: { section: "shared", label: "Logotyp", src: "/logo.png", width: 456, height: 436, alt: "" },
};
export type PhotoKey = keyof typeof photos;
export const photoKeys = Object.keys(photos) as PhotoKey[];
export type SiteSlide = { src: string; caption: string; alt: string };
export type SiteContent = {
  revision: string;
  text: Record<TextKey, string>;
  images: Record<PhotoKey, SiteImage>;
  slides: SiteSlide[];
};

export const defaultSite: SiteContent = {
  revision: "",
  text: Object.fromEntries(textKeys.map(k => [k, fields[k].initial])) as SiteContent["text"],
  images: Object.fromEntries(photoKeys.map(k => {
    const { src, alt, width, height } = photos[k];
    return [k, { src, alt, width, height }];
  })) as SiteContent["images"],
  slides: gallery.images.map(slide => ({ src: "/slide/" + slide.src, caption: slide.caption, alt: "" })),
};
export const MAX_SLIDES = 40;
export const SITE_UPLOAD_BYTES = 90 * 1024 * 1024;
