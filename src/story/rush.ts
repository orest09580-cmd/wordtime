// Rush hour at Ash's stall: orders get harder with every chapter (Orest, 2026-12-10).
// Chapter 1: one word. 2: one item with a number. 3: two items. 4: two items, «without onion»…
// 5: two or three items, «Can I have…». 6+: three items and up to two wishes, «Could I get…».
// Every customer has 10 seconds; not served in time = −1 £ (money never goes below 0).

type L = { ru: string; uk: string };
const r = (ru: string, uk: string): L => ({ ru, uk });

export const CLIENT_MS = 10_000;

type Item = { en: string; enPl: string; one: L; few: L; mods?: boolean };
const ITEMS: Item[] = [
  { en: 'kebab', enPl: 'kebabs', one: r('кебаб', 'кебаб'), few: r('кебаба', 'кебаби'), mods: true },
  { en: 'burger', enPl: 'burgers', one: r('бургер', 'бургер'), few: r('бургера', 'бургери'), mods: true },
  { en: 'sandwich', enPl: 'sandwiches', one: r('бутерброд', 'бутерброд'), few: r('бутерброда', 'бутерброди'), mods: true },
  { en: 'cola', enPl: 'colas', one: r('кола', 'кола'), few: r('колы', 'коли') },
  { en: 'tea', enPl: 'teas', one: r('чай', 'чай'), few: r('чая', 'чаї') },
  { en: 'coffee', enPl: 'coffees', one: r('кофе', 'кава'), few: r('кофе', 'кави') },
  { en: 'water', enPl: 'waters', one: r('вода', 'вода'), few: r('воды', 'води') },
  { en: 'juice', enPl: 'juices', one: r('сок', 'сік'), few: r('сока', 'соки') },
];

/** Wishes for food; `opp` is the opposite wish (a sneaky wrong answer). */
type Mod = { en: string; tr: L; opp: string };
const MODS: Record<string, Mod> = {
  noOnion: { en: 'without onion', tr: r('без лука', 'без цибулі'), opp: 'onion' },
  onion: { en: 'with onion', tr: r('с луком', 'з цибулею'), opp: 'noOnion' },
  cheese: { en: 'with cheese', tr: r('с сыром', 'з сиром'), opp: 'noCheese' },
  noCheese: { en: 'without cheese', tr: r('без сыра', 'без сиру'), opp: 'cheese' },
  noSauce: { en: 'without sauce', tr: r('без соуса', 'без соусу'), opp: 'sauce' },
  sauce: { en: 'with extra sauce', tr: r('с двойным соусом', 'з подвійним соусом'), opp: 'noSauce' },
};
const ASKED = ['noOnion', 'onion', 'cheese', 'noSauce'];

type Line = { item: number; qty: number; mod?: string };
export type Order = { en: string; opts: string[]; answer: string; pay: number };

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const rand = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
function shuffle<T>(a: T[]) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

const NUM_EN = ['', 'a', 'two', 'three'];
function enLine(l: Line) {
  const it = ITEMS[l.item];
  return `${NUM_EN[l.qty]} ${l.qty > 1 ? it.enPl : it.en}${l.mod ? ` ${MODS[l.mod].en}` : ''}`;
}
function trLine(l: Line, lang: keyof L) {
  const it = ITEMS[l.item];
  const name = l.qty > 1 ? `${l.qty} ${it.few[lang]}` : it.one[lang];
  return `${name}${l.mod ? ` ${MODS[l.mod].tr[lang]}` : ''}`;
}
const enList = (ls: Line[]) => (ls.length === 1 ? enLine(ls[0]) : `${ls.slice(0, -1).map(enLine).join(', ')} and ${enLine(ls[ls.length - 1])}`);
const trList = (ls: Line[], lang: keyof L) => ls.map((l) => trLine(l, lang)).join(', ');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

type Level = { items: [number, number]; qty: [number, number]; mods: number; modChance: number; say: (list: string) => string };
const LEVELS: Record<number, Level> = {
  2: { items: [1, 1], qty: [1, 3], mods: 0, modChance: 0, say: (x) => `${cap(x)}, please!` },
  3: { items: [2, 2], qty: [1, 2], mods: 0, modChance: 0, say: (x) => `${cap(x)}, please!` },
  4: { items: [2, 2], qty: [1, 3], mods: 1, modChance: 0.7, say: (x) => `Hi! ${cap(x)}, please.` },
  5: { items: [2, 3], qty: [1, 3], mods: 1, modChance: 0.8, say: (x) => `Can I have ${x}, please?` },
  6: { items: [3, 3], qty: [1, 3], mods: 2, modChance: 0.8, say: (x) => `Hi! Could I get ${x}, please?` },
};
export const levelOf = (chapter: number) => Math.min(Math.max(chapter, 1), 6);

function makeLines(lv: Level): Line[] {
  const n = rand(lv.items[0], lv.items[1]);
  const idx = shuffle(ITEMS.map((_, i) => i)).slice(0, n);
  // at least one food when wishes are possible
  if (lv.mods && !idx.some((i) => ITEMS[i].mods)) idx[0] = rand(0, 2);
  let mods = 0;
  return idx.map((item) => {
    const l: Line = { item, qty: rand(lv.qty[0], lv.qty[1]) };
    if (ITEMS[item].mods && mods < lv.mods && Math.random() < lv.modChance) { l.mod = pick(ASKED); mods++; }
    return l;
  });
}

/** A wrong but believable version of the order: another number, another item, or the opposite wish. */
function mutate(ls: Line[], lv: Level): Line[] {
  const out = ls.map((l) => ({ ...l }));
  const i = rand(0, out.length - 1), l = out[i];
  const ways: (() => void)[] = [
    () => { l.qty = pick([1, 2, 3].filter((q) => q !== l.qty)); },
    () => {
      const used = new Set(out.map((x) => x.item));
      const same = ITEMS.map((_, k) => k).filter((k) => !used.has(k) && !!ITEMS[k].mods === !!ITEMS[l.item].mods);
      if (same.length) l.item = pick(same);
    },
  ];
  if (l.mod) ways.push(() => { l.mod = MODS[l.mod!].opp; }, () => { l.mod = undefined; }, () => { l.mod = MODS[l.mod!].opp; });
  else if (lv.mods && ITEMS[l.item].mods) ways.push(() => { l.mod = pick(ASKED); });
  pick(ways)();
  return out;
}

/** One customer's order for the chapter the player is in. Chapter 1 is handled by the old single-word order. */
export function makeOrder(chapter: number, lang: keyof L, basePay: number): Order {
  const lvl = levelOf(chapter);
  const lv = LEVELS[lvl];
  const lines = makeLines(lv);
  const answer = trList(lines, lang);
  const wrong = new Set<string>();
  for (let tries = 0; wrong.size < 3 && tries < 60; tries++) {
    const w = trList(mutate(lines, lv), lang);
    if (w !== answer) wrong.add(w);
  }
  return { en: lv.say(enList(lines)), answer, opts: shuffle([answer, ...wrong]), pay: basePay + payBonus(lvl) };
}

/** Harder orders pay a little more: +1 £ from chapter 3, +2 £ from chapter 5. */
export const payBonus = (lvl: number) => Math.floor((lvl - 1) / 2);
