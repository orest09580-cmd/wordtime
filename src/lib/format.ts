// Small display helpers shared by several screens.

export function petEmoji(level: number) {
  if (level < 10) return '🐱';
  if (level < 50) return '🐯';
  if (level < 100) return '🦁';
  if (level < 150) return '🎩';
  if (level < 200) return '🐶';
  if (level < 300) return '🐺';
  return '👑';
}

const CAT_LEVELS = [1, 10, 25, 50, 75, 100, 125];
const DOG_LEVELS = [150, 175, 200, 225, 250, 275, 300, 350, 400];

/** Image of the pet unlocked at this level (cats up to 149, dogs from 150). */
export function petImage(level: number) {
  const base = import.meta.env.BASE_URL;
  const dog = [...DOG_LEVELS].reverse().find((l) => level >= l);
  if (dog) return `${base}pets/dogs/${dog}.png`;
  const cat = [...CAT_LEVELS].reverse().find((l) => level >= l) ?? 1;
  return `${base}pets/cats/${cat}.png`;
}

export const PET_LEVELS = [...CAT_LEVELS, ...DOG_LEVELS];

export const daysSince = (iso: string) => Math.max(1, Math.ceil((Date.now() - new Date(iso).getTime()) / 86_400_000));

export const fmt = (n: number) => Math.floor(n).toLocaleString('ru-RU');

/** Old interface texts are stored in capitals; the redesign shows them in sentence case. */
export function cap(s: string) {
  if (!/[a-zа-яёіїєґ]/i.test(s) || s !== s.toUpperCase()) return s;
  const low = s.toLowerCase().replace(/\b(exp|vip|lvl|wp|xp)\b/gi, (m) => m.toUpperCase());
  return low.charAt(0).toUpperCase() + low.slice(1);
}
