import Layout from "../components/Layout";
import Image from "next/image";
import { useSite } from "../components/SiteProvider";
import { publicPageProps } from "../lib/siteContentServer";

export const getServerSideProps = publicPageProps;

// Preserve the original emphasis without accepting HTML.
function Paragraphs({ value }: { value: string }) {
  return <>{value.split("\n").map((paragraph, i) => (
    <p key={i} className="mb-2 last:mb-0">{paragraph.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
      j % 2 ? <strong key={j}>{part.slice(2, -2)}</strong> : part
    )}</p>
  ))}</>;
}

export default function OmKontakt() {
  const { text, images } = useSite();
  return (
    <Layout>
      <section className="mx-auto max-w-2xl space-y-10 [overflow-wrap:anywhere]">
        <div>
          <h1 className="mb-4 text-3xl font-bold">{text.aboutTitle}</h1>
          <Image {...images.printer} sizes="(min-width: 720px) 672px, calc(100vw - 32px)"
            priority className="mb-4 h-auto w-full rounded-2xl shadow" />
          <Paragraphs value={text.about} />
        </div>
        <div>
          <h2 className="mb-3 text-2xl font-semibold">{text.businessTitle}</h2>
          <Paragraphs value={text.business} />
        </div>
        <div>
          <h2 className="mb-3 text-2xl font-semibold">{text.bioTitle}</h2>
          <Image {...images.portrait} width={128} height={128} className="mb-4 h-32 w-32 rounded-full object-cover shadow" />
          <Paragraphs value={text.bio} />
          <p className="whitespace-pre-line">{text.contactLine}{" "}
            <a href={`mailto:${text.email}`} className="text-blue-600 underline">{text.email}</a>.
          </p>
        </div>
      </section>
    </Layout>
  );
}
