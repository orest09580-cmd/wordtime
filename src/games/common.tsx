import { useI18n } from '../lib/i18n';

export const shuffle = <T,>(a: T[]): T[] => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

/** Shown when the word list for a level could not be loaded. */
export function NoWords({ error }: { error?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="wt-empty" style={{ width: '100%' }}>
      {error ? t('words_error', 'Не удалось загрузить слова. Проверь интернет.') : t('words_empty', 'Слова для этого уровня скоро появятся!')}
    </div>
  );
}

/** Reads a design token (e.g. '--text') so canvas drawings follow the light or dark theme. */
export const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
