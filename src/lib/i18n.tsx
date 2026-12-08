import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { tg } from './telegram';

type Dict = Record<string, string>;

export interface Language {
  code: string;
  name: string;
  native_name: string;
  flag: string | null;
  tts_locale: string;
  is_ui: boolean;
  is_target: boolean;
}

interface I18n {
  lang: string;
  setLang: (code: string) => void;
  /** Translation by key; `fallback` is shown when the key has no text yet. `{name}` placeholders are filled from vars. */
  t: (key: string, fallback?: string, vars?: Record<string, string | number>) => string;
  languages: Language[];
  ready: boolean;
}

const Ctx = createContext<I18n | null>(null);
const LS_KEY = 'wt_ui_lang';

function initialLang(): string {
  const saved = localStorage.getItem(LS_KEY);
  if (saved === 'ru' || saved === 'uk') return saved;
  // Old site stored 'rus' / 'ukr'.
  const legacy = localStorage.getItem('appLang');
  if (legacy === 'ukr') return 'uk';
  if (legacy === 'rus') return 'ru';
  const tgLang = tg?.initDataUnsafe.user?.language_code;
  return tgLang === 'uk' ? 'uk' : 'ru';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState(initialLang);
  const [dict, setDict] = useState<Dict>({});
  const [fallbackDict, setFallbackDict] = useState<Dict>({});
  const [languages, setLanguages] = useState<Language[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.from('languages').select('*').order('sort').then(({ data }) => setLanguages((data as Language[]) ?? []));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async (code: string) => {
      const { data } = await supabase.from('ui_strings').select('key, text').eq('lang', code);
      const d: Dict = {};
      for (const row of data ?? []) d[row.key] = row.text;
      return d;
    };
    (async () => {
      const [main, ru] = await Promise.all([load(lang), lang === 'ru' ? Promise.resolve(null) : load('ru')]);
      if (cancelled) return;
      setDict(main);
      setFallbackDict(ru ?? main);
      setReady(true);
    })();
    document.documentElement.lang = lang;
    return () => { cancelled = true; };
  }, [lang]);

  const setLang = useCallback((code: string) => {
    localStorage.setItem(LS_KEY, code);
    setLangState(code);
  }, []);

  const t = useCallback(
    (key: string, fallback?: string, vars?: Record<string, string | number>) => {
      let s = dict[key] ?? fallback ?? fallbackDict[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
      return s;
    },
    [dict, fallbackDict],
  );

  const value = useMemo(() => ({ lang, setLang, t, languages, ready }), [lang, setLang, t, languages, ready]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useI18n outside I18nProvider');
  return c;
}

const ALLOWED = new Set(['span', 'br', 'b', 'i', 'strong', 'em']);
/** Interface texts may contain simple markup (<span>, <br>, <b>); everything else is stripped. */
export function safeHtml(s: string): string {
  return s
    .replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (m, tag: string, attrs: string) => {
      const t = tag.toLowerCase();
      if (!ALLOWED.has(t)) return '';
      if (m.startsWith('</')) return `</${t}>`;
      const cls = /class="([\w\s-]*)"/i.exec(attrs);
      return `<${t}${cls ? ` class="${cls[1]}"` : ''}>`;
    });
}

/** Renders a translated string that may contain simple markup. */
export function T({ k, fb, vars, as: Tag = 'span', className }: {
  k: string; fb?: string; vars?: Record<string, string | number>; as?: 'span' | 'div' | 'p' | 'h1' | 'h2' | 'h3' | 'h4'; className?: string;
}) {
  const { t } = useI18n();
  const safeVars = vars && Object.fromEntries(Object.entries(vars).map(([key, v]) => [key, escapeHtml(String(v))]));
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: safeHtml(t(k, fb, safeVars)) }} />;
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
