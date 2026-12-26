/**
 * The words on each style's own page (/editing-styles/<slug>), written for people who search for a kind of video.
 * Only what anyone can see in the example edit: never anything from the private presets.
 */
import { COLLECTIONS, STYLE_CARDS, type StyleCard } from './styles.ts';

export interface StylePage {
  slug: string;
  /** The page's heading, and its title in search results. */
  title: string;
  /** Under the link in search results. */
  description: string;
  goodFor: string[];
  /** What to film, or what to write for a style made from a script. */
  start: string;
  /** What to send Claude, after the style's name. For a script style, the film's topic. */
  topic?: string;
  /** The example edit's length and the day it went up. Search engines ask for both. */
  seconds: number;
  added: string;
}

const PAGES: Record<string, StylePage> = {
  'r16-paper-rip': {
    slug: 'ripped-paper-video',
    title: 'Ripped paper video from a script',
    description: 'Turn a script into a ripped-paper collage film with newsprint photos, torn edges and ransom-note words. No filming needed: Claude makes it from your story.',
    goodFor: ['A true story with one object at its centre, such as a stolen painting', 'Short history films', 'Channels that never show a face'],
    start: 'Pick a story that turns on one object. It stays in full colour while everything around it is black-and-white newsprint, gets ripped out of the picture, and returns at the end.',
    topic: 'the theft of the Mona Lisa',
    seconds: 40.6,
    added: '2026-12-25',
  },
  'r10-paper-cutout': {
    slug: 'paper-cutout-explainer-video',
    title: 'Paper cut-out explainer video from a script',
    description: 'Make a paper cut-out explainer from a script: torn paper, white-outlined photo cut-outs, a camera that travels through layers and captions that write themselves.',
    goodFor: ['Explaining how something was invented or how it changed', 'School and course topics', 'Facts and stories without a presenter'],
    start: 'Write a short script about one subject, one idea per sentence. Your own photos can become the cut-outs.',
    topic: 'how the bicycle was invented',
    seconds: 28.9,
    added: '2026-12-25',
  },
  'r8-white-canvas-ui': {
    slug: 'app-demo-explainer-video',
    title: 'Talking-head video with app demos',
    description: 'Stay on screen while clean app demos play above or beside you. A white-canvas reel style for tutorials, how-to videos and software explainers, edited by Claude.',
    goodFor: ['Software and AI tutorials', 'How-to videos with several steps', 'Showing what a product does while you talk'],
    start: 'Film yourself explaining one task from start to finish. Say each step out loud, because the demos follow your words.',
    seconds: 34.07,
    added: '2026-12-23',
  },
  'r6-chest-neon-cards': {
    slug: 'neon-headline-finance-reel',
    title: 'Neon headline reel for finance and tips',
    description: 'Wide uppercase headlines in a red or cyan glow, purple number cards and neon icons. A reel style for finance creators and quick tips, cut from your raw video.',
    goodFor: ['Money and investing explainers', 'Lists of tips', 'Any talk with numbers people should remember'],
    start: 'Film from the chest up and leave room below your chin, where the headlines sit. Say your numbers clearly, because they become the cards.',
    seconds: 27.61,
    added: '2026-12-20',
  },
  'r7-poster-behind-head': {
    slug: 'text-behind-head-reel',
    title: 'Text behind head reel with poster words',
    description: 'Put giant white poster words behind your head, with word-drop captions, orbiting icons and a dark, moody grade. Claude edits your talking-head video for you.',
    goodFor: ['Product reviews', 'Strong opinions with a short hook', 'Launches and announcements'],
    start: 'Film with clear space above and around your head, so the words behind you can be read. Short, punchy sentences give the best poster words.',
    seconds: 25.92,
    added: '2026-12-20',
  },
  'r9-see-through-serif': {
    slug: 'real-estate-reel-see-through-text',
    title: 'Real estate reel with see-through text',
    description: 'Big see-through serif words behind your head, violet keywords, a property card and soft light leaks. A listing video style for real estate agents.',
    goodFor: ['Introducing one listing', 'Property tours led by the agent', 'High-end homes'],
    start: 'Film yourself in front of or inside the property. Mention its address, size or price if you want them on the property card.',
    seconds: 63.97,
    added: '2026-12-25',
  },
  'r12-difference-headline': {
    slug: 'real-estate-agent-video-gold-headline',
    title: 'Real estate agent video with a 3D gold number',
    description: 'See-through headlines drop in behind your head, one-word captions follow your voice, and a 3D gold number shows the price. Made for real estate agents.',
    goodFor: ['Videos built around a price or a result', 'Showing where a property is with a map card', 'Asking viewers to call you'],
    start: 'Build the script around one number, such as a price or days on the market. Name the area for the map card and end by asking people to call.',
    seconds: 63.97,
    added: '2026-12-25',
  },
  'r13-invert-serif-realtor': {
    slug: 'realtor-personal-brand-reel',
    title: 'Realtor personal brand reel with inverted text',
    description: 'Serif words that flip the colours behind them, neon pink numbers, glass pills, a photo wall and white flash cuts. A personal brand reel style for realtors.',
    goodFor: ['Telling people who you are and what you have sold', 'Client success stories', 'Showing many photos in one reel'],
    start: 'Tell one story about a sale or a client. Have several property photos ready, because this style shows them as a wall.',
    seconds: 63.97,
    added: '2026-12-25',
  },
  'r14-transparent-type': {
    slug: 'colourful-word-stack-reel',
    title: 'Reel with see-through word stacks',
    description: 'See-through yellow and pink words stack behind your head and on your chest, with one-word italic captions, whip cuts and pop-up icons. Edited by Claude.',
    goodFor: ['Energetic personal brand videos', 'Real estate deals told as a story', 'Videos that need colour without extra footage'],
    start: 'Speak with energy and keep sentences short. A plain or slightly dark background helps the yellow and pink words stand out.',
    seconds: 63.97,
    added: '2026-12-25',
  },
  'r15-see-through-helvetica': {
    slug: 'see-through-helvetica-text-video',
    title: 'See-through Helvetica text video',
    description: 'Words behind your head shift from orange to plum, a big number fills with yellow and photo cards float around you. A modern style for agents and founders.',
    goodFor: ['Looking back on years of work', 'Private or luxury property', 'Calm videos with one big number'],
    start: 'Choose one number that sums up the story, such as years in business. Take your time while speaking and have a few photos to go with it.',
    seconds: 63.97,
    added: '2026-12-25',
  },
  'r1-blue-depth-word': {
    slug: 'property-tour-reel-blue-text',
    title: 'Property tour reel with blue depth text',
    description: 'A big lowercase blue keyword sits behind your head, with frosted cards, a check pill and a cool teal grade. A calm reel style for property tours and advice.',
    goodFor: ['Walking through a home', 'Advice for buyers and sellers', 'A calmer look than neon or flash cuts'],
    start: 'Film in daylight with some depth behind you. Give one piece of advice per sentence, so each has its own keyword.',
    seconds: 13.7,
    added: '2026-12-19',
  },
  'r2-agency-raw-vs-final': {
    slug: 'agency-style-reel-captions',
    title: 'Agency-style reel with bold captions',
    description: 'Fast cuts and two-line uppercase captions with a gradient payoff word, plus dark UI cards and a phone mockup. An agency look, cut from your raw video by Claude.',
    goodFor: ['Presenting an offer', 'Before-and-after explainers', 'Service businesses and agencies'],
    start: 'Open with the result, then explain how to get it. Pauses and retakes are fine, because the fast cuts remove them.',
    seconds: 13.17,
    added: '2026-12-19',
  },
  'r3-dark-chrome-headline': {
    slug: 'cinematic-podcast-reel',
    title: 'Dark cinematic podcast reel',
    description: 'Give a podcast clip or vlog a dark cinematic grade, a giant chrome headline behind you, mixed sans and serif captions and glass chips. Edited by Claude.',
    goodFor: ['Podcast highlights', 'Vlogs and personal stories', 'Serious or reflective topics'],
    start: 'Cut out the strongest minute of your podcast or vlog, with one person on screen. Footage with soft or low light suits the dark grade.',
    seconds: 8.37,
    added: '2026-12-19',
  },
  'r4-purple-glass-serif': {
    slug: 'aesthetic-study-reel',
    title: 'Aesthetic study and lifestyle reel',
    description: 'A soft violet grade with a light leak, small glowing orbs, italic serif captions and lavender glass cards. An aesthetic reel style for study and lifestyle videos.',
    goodFor: ['Study tips and routines', 'Lifestyle and self-care videos', 'A soft look with no hard flashes'],
    start: 'Film in a tidy, evenly lit room and speak at a relaxed pace. A few clear steps work well on the glass cards.',
    seconds: 10.86,
    added: '2026-12-19',
  },
  'r5-3d-cyan-glow': {
    slug: '3d-motivation-reel',
    title: 'Motivation reel with 3D objects',
    description: '3D objects spring in around you on the key words, with cyan-glow captions, full-screen 3D scenes and a cool, dark grade. Made for motivation and habit videos.',
    goodFor: ['Motivation and discipline', 'Habits and health', 'Ideas you can picture as an object'],
    start: 'Name real things in your script, such as a clock, a phone or a doughnut. Those words can turn into 3D objects around you.',
    seconds: 21.5,
    added: '2026-12-22',
  },
  'r11-map-story': {
    slug: 'animated-map-video',
    title: 'Animated map video from a script',
    description: 'Turn a script into an animated map video: a 3D satellite globe, ships on glowing routes, animated characters, number plaques and captions. No filming needed.',
    goodFor: ['History and geography', 'Trade routes and journeys', 'Explaining where something happened'],
    start: 'Write a script that moves between real places. Naming the cities, canals or countries tells the camera where to fly.',
    topic: 'the Suez Canal',
    seconds: 27.28,
    added: '2026-12-25',
  },
};

export type FullStyle = StyleCard & StylePage;

/** Every style with its page, in the order of the home page. */
export const STYLE_PAGES: FullStyle[] = STYLE_CARDS.map((s) => ({ ...s, ...PAGES[s.id] }));

export const stylePath = (id: string) => `/editing-styles/${PAGES[id].slug}`;

/** Another finished edit in the same style, where there is one. */
export const secondExample = (s: StyleCard) => COLLECTIONS.flatMap((c) => c.examples).find((e) => e.id === s.id && e.video !== s.video);

/** The message that makes a video in this style. */
export const messageFor = (s: FullStyle) => (s.fromScript ? `Make a 45-second film about ${s.topic} in Reelthetic style ${s.id}.` : `Edit this in Reelthetic style ${s.id}.`);

/** Three others to look at next: styles for the same kind of video first. */
export function similar(s: FullStyle): FullStyle[] {
  const words = (t: StyleCard) => t.tag.toLowerCase().split(' · ');
  const shared = (o: FullStyle) => words(o).filter((w) => words(s).includes(w)).length + (o.fromScript === s.fromScript ? 0.5 : 0);
  return STYLE_PAGES.filter((o) => o.id !== s.id).sort((a, b) => shared(b) - shared(a)).slice(0, 3);
}
