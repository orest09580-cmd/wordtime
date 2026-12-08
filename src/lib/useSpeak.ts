import { useCallback } from 'react';
import { useLanguageLocale } from './game';
import { speak } from './tts';

/** Speaks text in the language the player is learning. */
export function useSpeak() {
  const locale = useLanguageLocale();
  return useCallback((text: string, rate = 0.9) => void speak(text, locale, rate), [locale]);
}
