import Link from "next/link";
import Layout from "../components/Layout";
import Slideshow from "../components/Slideshow";
import { useSite } from "../components/SiteProvider";
import { publicPageProps } from "../lib/siteContentServer";

export const getServerSideProps = publicPageProps;

export default function HomeLanding() {
  const { text, slides } = useSite();
  const [headline, ...subtitle] = text.heading.split("\n");
  const cards = [[text.equipmentTitle, text.equipment], [text.materialsTitle, text.materials], [text.processTitle, text.process]];
  const guide = [[text.plaTitle, text.plaGuide], [text.petgTitle, text.petgGuide], [text.absTitle, text.absGuide], [text.tpuTitle, text.tpuGuide]];
  const questions = [[text.question1, text.answer1], [text.question2, text.answer2], [text.question3, text.answer3], [text.question4, text.answer4]];

  return (
    <Layout>
      <section className="mx-auto max-w-7xl [overflow-wrap:anywhere]">
        <div className="mt-4 text-center sm:mt-8">
          <div className="inline-flex max-w-full items-center gap-3 rounded-full border bg-white px-3 py-1 text-xs text-gray-600 shadow-sm">
            {text.badge}
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            {headline}
            {subtitle.length > 0 && <span className="block whitespace-pre-line text-gray-700">{subtitle.join("\n")}</span>}
          </h1>
          <p className="mx-auto mt-4 max-w-3xl whitespace-pre-line text-base text-gray-700 sm:text-lg">{text.intro}</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/bestall" className="rounded-xl bg-black px-5 py-2.5 text-white hover:bg-black/90">{text.orderLink}</Link>
            <Link href="/lithophane" className="rounded-xl border px-5 py-2.5 hover:bg-gray-50">{text.lampLink}</Link>
          </div>
        </div>

        {slides.length > 0 && (
          <div id="bildspel" className="mx-auto mt-8 max-w-6xl">
            <Slideshow images={slides} intervalMs={5000} aspect={16 / 9} fit="contain" />
          </div>
        )}

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {cards.map(([title, description], i) => (
            <div key={i} className="rounded-2xl border bg-white p-6 shadow-sm">
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-2 whitespace-pre-line text-gray-700">{description}</p>
            </div>
          ))}
        </div>

        <div id="material" className="mt-14 rounded-2xl border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">{text.guideTitle}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {guide.map(([title, description], i) => (
              <div key={i} className="rounded-xl border p-4">
                <h3 className="font-semibold">{title}</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
                  {description.split("\n").filter(line => line.trim()).map((line, j) => <li key={j}>{line}</li>)}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {questions.map(([question, answer], i) => (
              <div key={i} className="rounded-xl border p-4">
                <h3 className="font-medium">{question}</h3>
                <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </Layout>
  );
}
