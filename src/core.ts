export type Cue = {
  start: number;
  end: number;
  text: string;
  flag?: boolean;
  mark?: boolean;
};
export type Video = {
  id: string;
  title: string;
  cues: Cue[];
  cover?: string;
  yt?: string;
  time?: number;
  duration?: number;
  date?: number;
  job?: string;
  delay?: number;
};
export type Word = {
  word: string;
  meaning: string;
  context?: string;
  english?: string;
  roman: string;
  root?: string;
  pos?: string;
  grammar?: string;
  phrase?: string;
  sentence: string;
  source: string;
  start: number;
  date: number;
  status: string;
  due: number;
  days: number;
};
export function youtube(s: string) {
  try {
    let u = new URL(/^https?:/.test(s) ? s : "https://" + s);
    let host = u.hostname.replace(/^(www|m|music)\./, "");
    let id =
      host === "youtu.be"
        ? u.pathname.slice(1)
        : host === "youtube.com"
          ? u.pathname === "/watch"
            ? u.searchParams.get("v")
            : u.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/)?.[2]
          : null;
    return id && /^[\w-]{11}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}
export function parse(raw: string, duration = 0): Cue[] {
  let s = raw.replace(/\r/g, "").trim();
  if (!s) throw Error("Empty transcript");
  if (!s.includes("-->") && !s.startsWith("WEBVTT")) {
    let lines = s.split(/\n+|(?<=[।?!])\s+/).filter(Boolean),
      d = duration / lines.length || 4;
    return lines.map((text, i) => ({
      text,
      start: i * d,
      end: (i + 1) * d,
      flag: true,
    }));
  }
  let time = (v: string) =>
    v
      .replace(",", ".")
      .split(":")
      .reduce((a, b) => 60 * a + Number(b), 0);
  let cues = s
    .split(/\n\s*\n/)
    .filter((b) => b.includes("-->"))
    .map((b) => {
      let lines = b.split("\n"),
        i = lines.findIndex((l) => l.includes("-->")),
        [start, end] = lines[i]
          .trim()
          .split(/\s*-->\s*/)
          .map((t) => time(t.split(/\s/)[0]));
      let text = lines
        .slice(i + 1)
        .join(" ")
        .replace(/<[^>]*>/g, "")
        .trim();
      if (!(start >= 0 && end > start && Number.isFinite(end) && text))
        throw Error("Check subtitle timing or missing text");
      return { start, end, text };
    });
  if (!cues.length) throw Error("No timed subtitles found");
  return cues.sort((a, b) => a.start - b.start);
}
export function position(c: Cue[], t: number) {
  let l = 0,
    r = c.length;
  while (l < r) {
    let m = (l + r) >> 1;
    if (c[m].start <= t) l = m + 1;
    else r = m;
  }
  return l - 1;
}
export const stamp = (t: number) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
export function schedule(days: number, rating: number) {
  let interval = [
    0,
    Math.max(1, Math.ceil(days * 1.2)),
    Math.max(2, Math.round(days * 2.5)),
    Math.max(4, days * 4),
  ][rating];
  return {
    days: interval,
    due: Date.now() + (interval * 86400000 || 60000),
    status: interval >= 14 ? "Mastered" : "Learning",
  };
}
const lex: Record<string, string> = {
  समझ: "understanding; sense; comprehension|samajh|समझना|noun / verb stem|With आना, the person who understands takes को or a dative pronoun.",
  कल: "yesterday; tomorrow|kal|कल|adverb|Past or future tense usually disambiguates this word.",
  मुझे: "to me; I|mujhe|मैं|pronoun|Dative singular form of मैं.",
  तुम्हारी:
    "your|tumhaari|तुम|possessive|Feminine form agreeing with the possessed noun.",
  बात: "matter; words; conversation|baat|बात|feminine noun",
  नहीं: "no; not|nahin|नहीं|negative particle",
  आई: "came|aayi|आना|verb|Feminine singular perfective.",
  आज: "today|aaj",
  हम: "we|ham",
  आगरा: "Agra|aagraa",
  में: "in; inside|mein|में|postposition",
  हैं: "are|hain|होना|verb|Plural or respectful present.",
  यह: "this; he; she|yah",
  ताज: "crown|taaj",
  महल: "palace|mahal|महल|masculine noun",
  है: "is|hai|होना|verb",
  सुबह: "morning|subah",
  की: "of|ki|का|postposition|Agrees with feminine nouns.",
  धूप: "sunlight|dhoop|धूप|feminine noun",
  कितनी: "how much; how|kitni",
  सुंदर: "beautiful|sundar",
  क्या: "what; question marker|kya",
  तुम: "you|tum|तुम|familiar pronoun",
  यहाँ: "here|yahaan",
  पहले: "before; first|pahle",
  आए: "came|aaye|आना|verb",
  हो: "are|ho|होना|verb",
  जयपुर: "Jaipur|jaipur",
  को: "to; object marker|ko|को|postposition",
  गुलाबी: "pink|gulaabi",
  शहर: "city|shahar",
  कहते: "say; call|kahte|कहना|verb",
  बहुत: "very; a lot|bahut",
  सारे: "all; many|saare",
  चलो: "let’s go|chalo|चलना|imperative",
  बाज़ार: "market|baazaar",
  चलते: "walk; go|chalte|चलना|verb",
  एक: "one; a|ek",
  नई: "new|nayi|नया|feminine adjective",
  किताब: "book|kitaab|किताब|feminine noun",
  खरीदनी: "to buy|kharidni|खरीदना|verb",
  मौसम: "weather; season|mausam",
  अच्छा: "good; well|achchha",
  पहाड़ों: "mountains|pahaadon|पहाड़|noun|Oblique plural before a postposition.",
  पर: "on; but|par|पर|postposition / conjunction",
  बादल: "cloud; clouds|baadal",
  बारिश: "rain|baarish|बारिश|feminine noun",
  हुई: "happened|hui|होना|verb",
  थी: "was|thi|होना|verb|Feminine singular past.",
  फिर: "again; then|phir",
  आएँगे: "will come|aayenge|आना|verb|Masculine plural or respectful future.",
  मैं: "I|main",
  आप: "you|aap|आप|respectful pronoun",
  गया: "went|gaya|जाना|verb",
  जाऊँगा: "will go|jaaunga|जाना|verb",
  घर: "home; house|ghar",
  पानी: "water|paani",
  नमस्ते: "hello; greetings|namaste",
  कैसे: "how|kaise",
  से: "from; with; by|se|से|postposition",
  का: "of|ka",
  के: "of|ke",
  और: "and; more|aur",
  हूँ: "am|hoon|होना|verb",
  था: "was|tha|होना|verb",
};
const phrases: Record<string, string> = {
  "समझ नहीं आई": "did not understand",
  "समझ में आना": "to make sense",
  "समझ गया": "understood",
  "ताज महल": "Taj Mahal",
  "बहुत सारे": "many",
  "बारिश हुई": "it rained",
  "पता नहीं": "don’t know",
  "ध्यान देना": "pay attention",
  "कर दिया": "did it completely",
  "हो गया": "got done",
  "कर रहा": "is doing",
  "नाक में दम करना": "to drive someone crazy",
  "हाथ बँटाना": "lend a hand",
  "के लिए": "for",
  "के साथ": "with",
  "खरीदनी है": "need to buy",
};
const vowels: Record<string, string> = Object.fromEntries(
  Array.from("अआइईउऊएऐओऔािीुूेैोौृंँः्").map((x, i) => [
    x,
    "a aa i ee u oo e ai o au aa i ee u oo e ai o au ri n n h _".split(" ")[i],
  ]),
);
const consonants: Record<string, string> = Object.fromEntries(
  Array.from("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह").map((x, i) => [
    x,
    "k kh g gh ng ch chh j jh ny t th d dh n t th d dh n p ph b bh m y r l v sh sh s h".split(
      " ",
    )[i],
  ]),
);
export function roman(s: string): string {
  return s.replace(
    /[\u0900-\u097f]+/g,
    (w) =>
      lex[w]?.split("|")[1] ||
      Array.from(w.replaceAll("़", ""))
        .map((x, i, a) =>
          consonants[x]
            ? consonants[x] + (consonants[a[i + 1]] ? "a" : "")
            : x === "्"
              ? ""
              : x === "।"
                ? "."
                : (vowels[x] ?? x),
        )
        .join(""),
  );
}
export function define(w: string, s: string) {
  let [meaning, r, root, pos, grammar] = (lex[w] || "").split("|");
  let p = Object.keys(phrases).find(
    (k) => k.split(" ").includes(w) && s.includes(k),
  );
  let context =
    w === "कल"
      ? /(था|थी|थे|गया|गई|आया|हुआ)/.test(s)
        ? "yesterday"
        : /(गा|गी|गे)(?=[।!?.\s]|$)/.test(s)
          ? "tomorrow"
          : ""
      : p
        ? phrases[p]
        : "";
  return {
    meaning,
    roman: r || roman(w),
    root,
    pos,
    grammar,
    context,
    phrase: p ? p + " — " + phrases[p] : undefined,
  };
}
