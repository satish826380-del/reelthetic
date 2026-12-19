/**
 * Hindi (Devanagari) and Punjabi (Gurmukhi) words written the way people write Hinglish:
 * सामने → saamne, मैं → main, गुलाब → gulaab. Whisper sometimes switches to these scripts part way
 * through a Hinglish transcript; this keeps those words rather than losing them.
 */

const CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', ऩ: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ऱ: 'r', ल: 'l', ळ: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', ड़: 'd', ढ़: 'dh', फ़: 'f', य़: 'y',
};
/** A consonant followed by the nukta sign becomes its own sound. */
const NUKTA: Record<string, string> = { क: 'q', ख: 'kh', ग: 'gh', ज: 'z', ड: 'd', ढ: 'dh', फ: 'f', य: 'y' };
const VOWELS: Record<string, string> = { अ: 'a', आ: 'aa', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', ऑ: 'o', ऍ: 'e' };
const SIGNS: Record<string, string> = { 'ा': 'aa', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const VIRAMA = '्';
const NASAL = new Set(['ं', 'ँ']);

/** Gurmukhi letters sit 0x100 above their Devanagari twins; these few are its own. */
const TIPPI = 'ੰ';
const ADDAK = 'ੱ';
const GURMUKHI_ONLY: Record<string, string> = { 'ੲ': 'इ', 'ੳ': 'उ', 'ੴ': 'ओ', 'ਖ਼': 'ख़', 'ਗ਼': 'ग़', 'ਜ਼': 'ज़', 'ੜ': 'ड़', 'ਫ਼': 'फ़', 'ਲ਼': 'ळ', 'ਸ਼': 'श' };

const isIndic = (ch: string) => /[ऀ-ॿ਀-੿]/.test(ch);

/** Gurmukhi written as the matching Devanagari, so one set of rules reads both. */
function asDevanagari(s: string) {
  let out = '';
  for (const ch of s.normalize('NFC')) {
    const code = ch.codePointAt(0)!;
    if (GURMUKHI_ONLY[ch]) out += GURMUKHI_ONLY[ch];
    else if (ch === TIPPI) out += 'ं';
    else if (ch === ADDAK) out += ADDAK; // handled below: doubles the next consonant
    else if (code >= 0x0a00 && code <= 0x0a7f) out += String.fromCodePoint(code - 0x100);
    else out += ch;
  }
  return out;
}

interface Unit {
  /** The consonants, '' for a vowel standing alone. */
  c: string;
  /** Its vowel: 'a' when it's the unwritten one. */
  v: string;
  /** The vowel is the unwritten 'a', which Hindi often doesn't say. */
  inherent: boolean;
  nasal: boolean;
}

/** One word in Devanagari to Hinglish letters. */
function word(w: string) {
  const units: Unit[] = [];
  let double = false;
  const chars = [...asDevanagari(w)];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const last = units[units.length - 1];
    if (ch === ADDAK) {
      double = true;
    } else if (CONSONANTS[ch] !== undefined) {
      let sound = CONSONANTS[ch];
      if (chars[i + 1] === '़') {
        sound = NUKTA[ch] ?? sound;
        i++;
      }
      if (double) sound = sound[0] + sound;
      double = false;
      // After a virama the consonants join into one cluster.
      if (last && last.v === '' && last.c) last.c += sound, last.v = 'a', last.inherent = true;
      else units.push({ c: sound, v: 'a', inherent: true, nasal: false });
    } else if (VOWELS[ch]) {
      units.push({ c: '', v: VOWELS[ch], inherent: false, nasal: false });
    } else if (SIGNS[ch] && last) {
      last.v = SIGNS[ch];
      last.inherent = false;
    } else if (ch === VIRAMA && last) {
      last.v = '';
      last.inherent = false;
    } else if (NASAL.has(ch) && last) {
      last.nasal = true;
    } else if (ch === 'ः' && last) {
      last.v += 'h';
    }
  }
  // The unwritten 'a' isn't said at the end of a word, or between two sounded syllables: kamra, saamne.
  for (let i = units.length - 1; i >= 0; i--) {
    const u = units[i];
    if (!u.inherent || !u.c || u.nasal) continue;
    if (i === units.length - 1 && i > 0) u.v = '';
    else if (i > 0 && i < units.length - 1 && units[i - 1].v && units[i + 1].c && units[i + 1].v) u.v = '';
  }
  let out = '';
  units.forEach((u, i) => {
    let v = u.v;
    // A long 'aa' at the very end is written short in Hinglish: tera, baitha.
    if (v === 'aa' && i === units.length - 1 && !u.nasal) v = 'a';
    out += u.c + v + (u.nasal ? (/^[pbm]/.test(units[i + 1]?.c ?? '') ? 'm' : 'n') : '');
  });
  return out;
}

/** A piece of text with any Hindi or Punjabi script written in Hinglish letters. Other text is kept. */
export function romanize(text: string): string {
  if (![...text].some(isIndic)) return text;
  return text
    .replace(/[।॥]/g, '.')
    .replace(/[ऀ-ॿ਀-੿]+/g, (w) => word(w));
}
