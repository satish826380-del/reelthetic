/** The editing styles shown on the site. Each has a finished example edit in public/styles/<id>.mp4. */
export interface StyleCard {
  id: string;
  name: string;
  tag: string;
  blurb: string;
  /** The local Claude skill for this style (style-<id>). Users copy the id itself, which the connector knows. */
  skill: string;
  video: string | null;
  poster: string | null;
}

const card = (id: string, name: string, tag: string, blurb: string, hasVideo = true): StyleCard => ({
  id,
  name,
  tag,
  blurb,
  skill: `style-${id}`,
  video: hasVideo ? `/styles/${id}.mp4` : null,
  poster: hasVideo ? `/styles/${id}.jpg` : null,
});

// The newest styles (r6, r7) come first: this order is the order on the home page and the dashboard.
export const STYLE_CARDS: StyleCard[] = [
  card('r6-chest-neon-cards', 'Neon cards', 'Finance · tips', 'Wide uppercase chest headlines in red or cyan glow, purple number cards, neon icons and a red background pulse.'),
  card('r7-poster-behind-head', 'Poster words', 'Products · reviews', 'Giant white poster words behind your head, word-drop captions, orbiting icons, glowing cards and a dark moody grade.'),
  card('r1-blue-depth-word', 'Blue depth', 'Property tours · advice', 'A big lowercase blue keyword behind your head, frosted cards with a check pill and a cool teal grade.'),
  card('r2-agency-raw-vs-final', 'Agency cut', 'Offers · explainers', 'Fast cuts, two-line uppercase captions with a gradient payoff word, dark UI cards and one phone mockup.'),
  card('r3-dark-chrome-headline', 'Chrome', 'Podcasts · vlogs', 'A dark cinematic grade, a giant chrome headline behind you, sans + italic serif captions and glass chips.'),
  card('r4-purple-glass-serif', 'Purple glass', 'Study · lifestyle', 'A violet grade with a light leak, glowing ribbons behind you, pill and italic-serif captions, lavender glass.'),
  card('r5-3d-cyan-glow', '3D glow', 'Motivation · habits', 'Real 3D objects spring in around you on the key words, cyan-glow chest captions, full-screen 3D scenes with gradient titles and a cool, dark grade.'),
];

/** Only the styles with an example edit to play. */
export const PLAYABLE_STYLES = STYLE_CARDS.filter((s) => s.video);

/**
 * Credit facts for the home page, kept in step by hand with PRICING in server/credits.ts (the browser can't
 * import server code).
 */
export const PRICING_FACTS = { freeCredits: 3, secondsPerCredit: 30, maxMinutes: 3 };
