import Image from "next/image";
import Layout from "../components/Layout";
import FixedProductOrderForm from "../components/FixedProductOrderForm";
import { useSite } from "../components/SiteProvider";
import { readSite } from "../lib/siteContentServer";
import { FIXED_PRODUCTS } from "../lib/fixedProducts";
import { postNordTariff } from "../lib/delivery";

export function getServerSideProps() {
  return { props: { site: readSite(), tariff: postNordTariff() } };
}

export default function LithophaneOrder({ tariff }: { tariff: ReturnType<typeof postNordTariff> }) {
  const { text, images } = useSite();
  return (
    <Layout title="Lithophane-lampa">
      <section className="mx-auto max-w-2xl">
        <h1 className="mb-4 text-3xl font-bold break-words">{text.lampTitle}</h1>
        <Image {...images.lamp} priority sizes="(max-width: 704px) calc(100vw - 32px), 672px" className="h-auto w-full rounded-xl shadow" />
        <p className="mb-2 mt-4 whitespace-pre-line break-words">{text.lampDescription}</p>
        <p className="mb-2"><strong>{FIXED_PRODUCTS.lithophane.unitPrice} kr</strong> plus eventuell frakt.</p>
        <p className="mb-6 whitespace-pre-line break-words text-gray-700">{text.lampIncludes}</p>
        <FixedProductOrderForm product="lithophane" initialTariff={tariff} />
      </section>
    </Layout>
  );
}
