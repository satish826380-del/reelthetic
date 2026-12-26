/** /editing-styles/<slug>: one style, with its example edit, what it suits and how to use it. */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StyleFrame, StyleLinks } from '../../../components/StyleFrame';
import { messageFor, secondExample, similar, STYLE_PAGES, stylePath } from '../../../data/stylePages';
import { PRICING_FACTS } from '../../../data/styles';
import { SITE_URL } from '../../../lib/site';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => STYLE_PAGES.map(({ slug }) => ({ slug }));

const find = async (params: Props['params']) => {
  const { slug } = await params;
  return STYLE_PAGES.find((s) => s.slug === slug) ?? notFound();
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await find(params);
  return {
    title: `${s.title} · Reelthetic`,
    description: s.description,
    alternates: { canonical: stylePath(s.id) },
    openGraph: { type: 'website', siteName: 'Reelthetic', images: [{ url: s.poster, width: 478, height: 850, alt: `Example of the ${s.name} style` }] },
  };
}

export default async function StylePage({ params }: Props) {
  const s = await find(params);
  const more = secondExample(s);
  const video = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: `${s.title}: example`,
    description: s.blurb,
    thumbnailUrl: SITE_URL + s.poster,
    contentUrl: SITE_URL + s.video,
    uploadDate: `${s.added}T00:00:00+05:30`,
    duration: `PT${Math.round(s.seconds)}S`,
  };

  return (
    <StyleFrame>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(video) }} />
      <Link href="/editing-styles" className="tap inline-flex items-center text-[14px] text-white/60 hover:text-primary">All styles</Link>
      <div className="mt-3 grid gap-8 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] md:gap-14">
        <video src={s.video} poster={s.poster} controls playsInline preload="metadata" aria-label={`Example edit in the ${s.name} style`} className="aspect-[9/16] w-full max-w-[340px] rounded-[18px] bg-black object-cover ring-1 ring-white/10 max-md:mx-auto max-md:row-start-2" />
        <div className="max-md:contents">
          <div>
            <h1 className="hero-title text-[clamp(34px,4.6vw,56px)] leading-[1.05]">{s.title}</h1>
            <p className="mt-4 max-w-[58ch] text-[16.5px] leading-relaxed text-white/75">{s.blurb}</p>
          </div>
          <div className="max-w-[58ch] space-y-8 text-[15.5px] leading-relaxed text-white/75 md:mt-8 [&_h2]:text-[19px] [&_h2]:font-semibold [&_h2]:text-primary">
            <section>
              <h2>Good for</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5">{s.goodFor.map((g) => <li key={g}>{g}</li>)}</ul>
            </section>
            <section>
              <h2>{s.fromScript ? 'What to write' : 'What to film'}</h2>
              <p className="mt-2">{s.start}</p>
            </section>
            <section>
              <h2>How to make one</h2>
              <p className="mt-2">
                Connect Reelthetic to Claude once (<Link href="/help" className="text-accent-hover underline underline-offset-2">see how</Link>). Then {s.fromScript ? 'send Claude a topic or your script' : `attach a video of up to ${PRICING_FACTS.maxMinutes} minutes in a Claude chat`} and write:
              </p>
              <p className="mt-3 rounded-[14px] bg-white/[.06] px-4 py-3 text-primary">{messageFor(s)}</p>
              <p className="mt-3">One credit covers up to {PRICING_FACTS.secondsPerCredit} seconds. Claude tells you the cost and waits for your yes. Some styles need a paid plan or an unlock: <Link href="/pricing" className="text-accent-hover underline underline-offset-2">see pricing</Link>.</p>
            </section>
            <Link href="/signup" className="btn-primary h-12 px-7 !text-[16px]">Start free</Link>
          </div>
        </div>
      </div>
      {more && (
        <section className="mt-16">
          <h2 className="text-[20px] font-semibold">Another {s.name} example</h2>
          <video src={more.video} poster={more.poster} controls playsInline preload="none" aria-label={`Second example edit in the ${s.name} style`} className="mt-5 aspect-[9/16] w-full max-w-[260px] rounded-[16px] bg-black object-cover ring-1 ring-white/10" />
        </section>
      )}
      <section className="mt-16">
        <h2 className="text-[20px] font-semibold">Similar styles</h2>
        <StyleLinks styles={similar(s)} className="mt-5 grid max-w-[720px] grid-cols-3 gap-3 md:gap-5" />
      </section>
    </StyleFrame>
  );
}
