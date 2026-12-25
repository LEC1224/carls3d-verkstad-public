import { useSite } from "./SiteProvider";
import Image from "next/image";
import Link from "next/link";

export default function Footer() {
  const { text, images } = useSite();
  const year = new Date().getFullYear();
  return (
    <footer className="border-t bg-white [overflow-wrap:anywhere]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 grid gap-6 sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <Image src={images.logo.src} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-md object-contain" />
          <div>
            <div className="font-semibold">{text.brand}</div>
            <div className="text-sm text-gray-500">{text.tagline}</div>
          </div>
        </div>

        <div className="text-sm text-gray-700">
          <div><span className="font-medium">E‑post:</span> <a className="underline" href={`mailto:${text.email}`}>{text.email}</a></div>
          <div className="mt-1 whitespace-pre-line">{text.delivery}</div>
          <div className="mt-1 whitespace-pre-line">{text.stock}</div>
        </div>

        <div className="text-sm text-gray-600 sm:text-right">
          <div>&copy; {year} {text.brand}</div>
          <div className="mt-1 whitespace-pre-line">
            <Link href="/om-kontakt" className="underline">{text.navAbout}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
