/** The editing styles shown on the site. Each has a finished example edit in public/styles/<id>.mp4. */
export interface StyleCard {
  id: string;
  name: string;
  tag: string;
  blurb: string;
  video: string | null;
  poster: string | null;
}

const card = (id: string, name: string, tag: string, blurb: string, hasVideo = true): StyleCard => ({
  id,
  name,
  tag,
  blurb,
  video: hasVideo ? `/styles/${id}.mp4` : null,
  poster: hasVideo ? `/styles/${id}.jpg` : null,
});

export const STYLE_CARDS: StyleCard[] = [
  card('r1-blue-depth-word', 'Blue depth word', 'Property tours · advice', 'A big lowercase blue keyword behind your head, frosted cards with a check pill and a cool teal grade.'),
  card('r2-agency-raw-vs-final', 'Agency raw vs final', 'Offers · explainers', 'Fast cuts, two-line uppercase captions with a gradient payoff word, dark UI cards and one phone mockup.'),
  card('r3-dark-chrome-headline', 'Dark chrome headline', 'Podcasts · vlogs', 'A dark cinematic grade, a giant chrome headline behind you, sans + italic serif captions and glass chips.'),
  card('r4-purple-glass-serif', 'Purple glass serif', 'Study · lifestyle', 'A violet grade with a light leak, glowing ribbons behind you, pill and italic-serif captions, lavender glass.'),
  card('r5-neon-agency', 'Neon agency', 'Motivation · offers', 'Agency captions plus giant neon words behind your head, lime arcs, halftone and glitch cuts.', false),
];

/** Only the styles with an example edit to play. */
export const PLAYABLE_STYLES = STYLE_CARDS.filter((s) => s.video);
