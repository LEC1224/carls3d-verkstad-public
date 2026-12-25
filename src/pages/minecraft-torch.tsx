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

export default function MinecraftTorchOrder({ tariff }: { tariff: ReturnType<typeof postNordTariff> }) {
  const { text, images } = useSite();
  return (
    <Layout title="Minecraft-fackla">
      <section className="mx-auto max-w-2xl">
        <h1 className="mb-4 text-3xl font-bold break-words">{text.torchTitle}</h1>
        <Image {...images.torch} priority sizes="(max-width: 704px) calc(100vw - 32px), 672px" className="h-auto w-full rounded-xl shadow" />
        <p className="mb-2 mt-4 whitespace-pre-line break-words">{text.torchDescription}</p>
        <p className="mb-2"><strong>{FIXED_PRODUCTS["minecraft-torch"].unitPrice} kr per fackla</strong> plus {FIXED_PRODUCTS["minecraft-torch"].startFee} kr i startavgift och eventuell frakt.</p>
        <p className="mb-6 whitespace-pre-line break-words text-gray-700">{text.torchIncludes}</p>
        <FixedProductOrderForm product="minecraft-torch" initialTariff={tariff} />
      </section>
    </Layout>
  );
}
