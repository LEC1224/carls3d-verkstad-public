import Image from "next/image";
import Layout from "../components/Layout";
import FixedProductOrderForm from "../components/FixedProductOrderForm";
import torchImage from "../../public/minecraft-torch.jpg";
import { FIXED_PRODUCTS } from "../lib/fixedProducts";
import { postNordTariff } from "../lib/delivery";

export function getServerSideProps() {
  return { props: { tariff: postNordTariff() } };
}

export default function MinecraftTorchOrder({ tariff }: { tariff: ReturnType<typeof postNordTariff> }) {
  return (
    <Layout title="Minecraft-fackla">
      <section className="mx-auto max-w-2xl">
        <h1 className="mb-4 text-3xl font-bold">Beställ väggmonterad Minecraft-fackla</h1>
        <Image src={torchImage} alt="3D-printad Minecraft-fackla för väggmontering" priority sizes="(max-width: 704px) calc(100vw - 32px), 672px" className="h-auto w-full rounded-xl shadow" />
        <p className="mb-2 mt-4">En väggansluten 3D-printad Minecraft-fackla som passar fint i spelrum, barnrum eller som nördig detalj i hemmet.</p>
        <p className="mb-2"><strong>{FIXED_PRODUCTS["minecraft-torch"].unitPrice} kr per fackla</strong> plus {FIXED_PRODUCTS["minecraft-torch"].startFee} kr i startavgift och eventuell frakt.</p>
        <p className="mb-6 text-gray-700">I priset ingår utskrifterna, LED-ljuskälla, 3 m sladd med strömbrytare, montering och skruvar.</p>
        <FixedProductOrderForm product="minecraft-torch" initialTariff={tariff} />
      </section>
    </Layout>
  );
}
