/** /editing-styles: every style as a link to its own page, so people and search engines can reach each one. */
import type { Metadata } from 'next';
import { StyleFrame, StyleLinks } from '../../components/StyleFrame';
import { STYLE_PAGES } from '../../data/stylePages';

export const metadata: Metadata = {
  title: 'Reel editing styles with examples · Reelthetic',
  description: `See ${STYLE_PAGES.length} reel editing styles with a finished example of each: text behind head, real estate, podcast, app demos, animated maps and paper cut-outs.`,
  alternates: { canonical: '/editing-styles' },
};

export default function EditingStylesPage() {
  const [film, script] = [STYLE_PAGES.filter((s) => !s.fromScript), STYLE_PAGES.filter((s) => s.fromScript)];
  const grid = 'mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:gap-x-5 lg:grid-cols-4';
  return (
    <StyleFrame>
      <h1 className="hero-title max-w-[18ch] text-[clamp(36px,5vw,60px)] leading-[1.05]">Reel editing styles</h1>
      <p className="mt-4 max-w-[60ch] text-[16px] leading-relaxed text-white/70">Each style is a complete look, with its own captions, graphics, colours and sound. Open one to watch a finished example and see what it suits.</p>
      <section className="mt-10">
        <h2 className="text-[20px] font-semibold">From a video of you talking</h2>
        <StyleLinks styles={film} className={grid} />
      </section>
      <section className="mt-14">
        <h2 className="text-[20px] font-semibold">From a script, with no filming</h2>
        <StyleLinks styles={script} className={grid} />
      </section>
    </StyleFrame>
  );
}
