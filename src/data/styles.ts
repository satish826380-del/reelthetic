/** The editing styles shown on the site. Each has a finished example edit in public/styles/<id>.mp4. */
export interface StyleCard {
  id: string;
  name: string;
  tag: string;
  blurb: string;
  /** The local Claude skill for this style (style-<id>). Users copy the id itself, which the connector knows. */
  skill: string;
  video: string;
  poster: string;
  /** Made from a script the user types, not from a video they attach. */
  fromScript?: boolean;
}

const card = (id: string, name: string, tag: string, blurb: string): StyleCard => ({
  id,
  name,
  tag,
  blurb,
  skill: `style-${id}`,
  video: `/styles/${id}.mp4`,
  poster: `/styles/${id}.jpg`,
});

// The newest styles come first (Map story is kept last): this order is the order on the home page and the dashboard.
export const STYLE_CARDS: StyleCard[] = [
  { ...card('r16-paper-rip', 'Paper rip', 'True stories · history', 'Your script becomes a ripped-paper film: newsprint photos, torn edges, ransom-note words and one object in full colour that a hand rips out and puts back at the end. No filming needed.'), fromScript: true },
  { ...card('r10-paper-cutout', 'Paper cut-out', 'Explainers · stories', 'Your script becomes a collage film: torn paper, white-outlined photo cut-outs, a camera that travels through the layers and captions that write themselves. No filming needed.'), fromScript: true },
  card('r8-white-canvas-ui', 'White canvas', 'Explainers · how-to', 'You stay on screen while clean app demos play out above or beside you, with gliding layouts and captions that travel with you.'),
  card('r6-chest-neon-cards', 'Neon cards', 'Finance · tips', 'Wide uppercase chest headlines in red or cyan glow, purple number cards, neon icons and a red background pulse.'),
  card('r7-poster-behind-head', 'Poster words', 'Products · reviews', 'Giant white poster words behind your head, word-drop captions, orbiting icons, glowing cards and a dark moody grade.'),
  card('r9-see-through-serif', 'See-through serif', 'Real estate · listings', 'Big see-through serif words behind your head and across your chest, magenta-to-violet keywords, a property card and soft light leaks.'),
  card('r12-difference-headline', 'Gold headline', 'Real estate · agents', 'See-through headlines that drop in behind your head, one-word captions, a 3D gold number, and photo, map and call cards.'),
  card('r13-invert-serif-realtor', 'Invert serif', 'Real estate · personal brand', 'Big serif words that flip the colours behind them, neon pink numbers, glass pills, a photo wall and bright white flash cuts.'),
  card('r14-transparent-type', 'Colour stacks', 'Real estate · personal brand', 'See-through yellow and pink word stacks behind your head and on your chest, one-word italic captions, whip cuts and pop-up icons.'),
  card('r15-see-through-helvetica', 'See-through Helvetica', 'Real estate · personal brand', 'See-through words behind your head that shift from orange to plum, a big number that fills with yellow, floating photo cards and a light swirl.'),
  card('r1-blue-depth-word', 'Blue depth', 'Property tours · advice', 'A big lowercase blue keyword behind your head, frosted cards with a check pill and a cool teal grade.'),
  card('r2-agency-raw-vs-final', 'Agency cut', 'Offers · explainers', 'Fast cuts, two-line uppercase captions with a gradient payoff word, dark UI cards and one phone mockup.'),
  card('r3-dark-chrome-headline', 'Chrome', 'Podcasts · vlogs', 'A dark cinematic grade, a giant chrome headline behind you, sans + italic serif captions and glass chips.'),
  card('r4-purple-glass-serif', 'Purple glass', 'Study · lifestyle', 'A violet grade with a light leak, small glowing orbs behind you, pill and italic-serif captions, lavender glass.'),
  card('r5-3d-cyan-glow', '3D glow', 'Motivation · habits', 'Real 3D objects spring in around you on the key words, cyan-glow chest captions, full-screen 3D scenes with gradient titles and a cool, dark grade.'),
  { ...card('r11-map-story', 'Map story', 'History · geography', 'Your script becomes a map film: a 3D satellite globe, ships on glowing routes, animated characters, number plaques and captions. No filming needed.'), fromScript: true },
];

const styleCard = (id: string) => STYLE_CARDS.find((s) => s.id === id)!;

/** One card in the library that opens into several example edits, which may be in different styles. */
export interface Collection {
  id: string;
  name: string;
  tag: string;
  /** The first one is on the front of the card. Each needs its own video. */
  examples: StyleCard[];
}

/** Another example edit in a style, from public/styles/<file>.mp4 and .jpg. */
const example = (id: string, file: string, name: string): StyleCard => ({
  ...styleCard(id),
  name,
  video: `/styles/${file}.mp4`,
  poster: `/styles/${file}.jpg`,
});

// To add a real estate video: put <file>.mp4 and <file>.jpg in public/styles and add a line here.
export const COLLECTIONS: Collection[] = [
  {
    id: 'real-estate',
    name: 'Real estate',
    tag: 'Listings · property tours',
    examples: [
      example('r9-see-through-serif', 'r9-see-through-serif', 'Maine estate'),
      example('r9-see-through-serif', 'r9-see-through-serif-blue-house', 'Blue house'),
      example('r12-difference-headline', 'r12-difference-headline', 'Estate tour'),
      example('r12-difference-headline', 'r12-difference-headline-condo', 'Condo story'),
      example('r13-invert-serif-realtor', 'r13-invert-serif-realtor', 'Snow house'),
      example('r13-invert-serif-realtor', 'r13-invert-serif-realtor-condo', 'Condo sold'),
      example('r14-transparent-type', 'r14-transparent-type', 'Winter estate'),
      example('r14-transparent-type', 'r14-transparent-type-condo', 'Condo deal'),
      example('r15-see-through-helvetica', 'r15-see-through-helvetica', 'Private estate'),
      example('r15-see-through-helvetica', 'r15-see-through-helvetica-condo', 'Nine years'),
      styleCard('r1-blue-depth-word'),
    ],
  },
];

/** Every style has an example edit to play. */
export const PLAYABLE_STYLES = STYLE_CARDS;

/**
 * Credit facts for the home page, kept in step by hand with PRICING in server/credits.ts (the browser can't
 * import server code).
 */
export const PRICING_FACTS = { freeCredits: 3, secondsPerCredit: 30, maxMinutes: 3 };
