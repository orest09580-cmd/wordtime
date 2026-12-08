/** Tikki, the WordTime mascot: a round alarm clock with a face. Drawn inline so it stays sharp and themable. */
export type Mood = 'happy' | 'cheer' | 'think' | 'sad' | 'sleep';

const INK = '#1D2135';

export function Mascot({ size = 96, mood = 'happy', bob = false, className = '' }: {
  size?: number; mood?: Mood; bob?: boolean; className?: string;
}) {
  const armsUp = mood === 'cheer';
  return (
    <svg
      className={`wt-mascot${bob ? ' bob' : ''}${className ? ` ${className}` : ''}`}
      width={size} height={size} viewBox="0 0 120 120" aria-hidden="true"
    >
      {/* feet */}
      <ellipse cx="42" cy="110" rx="11" ry="6" fill="#DB7500" />
      <ellipse cx="78" cy="110" rx="11" ry="6" fill="#DB7500" />
      {/* arms */}
      {armsUp ? (
        <>
          <path d="M20 62 Q8 48 12 32" stroke="#DB7500" strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M100 62 Q112 48 108 32" stroke="#DB7500" strokeWidth="7" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <path d="M19 70 Q8 78 12 90" stroke="#DB7500" strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M101 70 Q112 78 108 90" stroke="#DB7500" strokeWidth="7" strokeLinecap="round" fill="none" />
        </>
      )}
      {/* bells */}
      <path d="M30 30 L40 22" stroke="#DB7500" strokeWidth="5" strokeLinecap="round" />
      <path d="M90 30 L80 22" stroke="#DB7500" strokeWidth="5" strokeLinecap="round" />
      <circle cx="26" cy="22" r="13" fill="#FFC72C" stroke="#D9A100" strokeWidth="3" />
      <circle cx="94" cy="22" r="13" fill="#FFC72C" stroke="#D9A100" strokeWidth="3" />
      <circle cx="22" cy="18" r="4" fill="#FFF3C4" />
      <circle cx="90" cy="18" r="4" fill="#FFF3C4" />
      {/* body */}
      <circle cx="60" cy="64" r="44" fill="#FF9A1F" stroke="#DB7500" strokeWidth="4" />
      <path d="M26 50 A40 40 0 0 1 50 26" stroke="#FFC380" strokeWidth="5" strokeLinecap="round" fill="none" />
      {/* face */}
      <circle cx="60" cy="66" r="33" fill="#FFF7EA" />
      <circle cx="60" cy="38" r="2.6" fill="#E6CFAF" />
      <circle cx="88" cy="66" r="2.6" fill="#E6CFAF" />
      <circle cx="32" cy="66" r="2.6" fill="#E6CFAF" />
      <circle cx="60" cy="94" r="2.6" fill="#E6CFAF" />
      {/* eyes */}
      {mood === 'sleep' ? (
        <>
          <path d="M42 62 Q48 67 54 62" stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M66 62 Q72 67 78 62" stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none" />
        </>
      ) : mood === 'cheer' ? (
        <>
          <path d="M42 63 Q48 54 54 63" stroke={INK} strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <path d="M66 63 Q72 54 78 63" stroke={INK} strokeWidth="4.5" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <ellipse cx="48" cy="61" rx="6" ry={mood === 'sad' ? 6 : 7.5} fill={INK} />
          <ellipse cx="72" cy="61" rx="6" ry={mood === 'sad' ? 6 : 7.5} fill={INK} />
          <circle cx="50" cy="58" r="2.2" fill="#fff" />
          <circle cx="74" cy="58" r="2.2" fill="#fff" />
          {mood === 'sad' && (
            <>
              <path d="M40 50 L54 53" stroke={INK} strokeWidth="3" strokeLinecap="round" />
              <path d="M80 50 L66 53" stroke={INK} strokeWidth="3" strokeLinecap="round" />
            </>
          )}
          {mood === 'think' && <path d="M65 49 Q72 45 79 49" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />}
        </>
      )}
      {/* cheeks */}
      <ellipse cx="38" cy="74" rx="6" ry="4" fill="#FF8FB1" opacity="0.7" />
      <ellipse cx="82" cy="74" rx="6" ry="4" fill="#FF8FB1" opacity="0.7" />
      {/* mouth */}
      {mood === 'happy' && <path d="M50 76 Q60 86 70 76" stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none" />}
      {mood === 'cheer' && <path d="M48 74 Q60 92 72 74 Z" fill={INK} stroke={INK} strokeWidth="3" strokeLinejoin="round" />}
      {mood === 'cheer' && <path d="M53 80 Q60 86 67 80" fill="#FF6B8A" />}
      {mood === 'think' && <circle cx="60" cy="80" r="4" fill={INK} />}
      {mood === 'sad' && <path d="M51 84 Q60 76 69 84" stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none" />}
      {mood === 'sleep' && <ellipse cx="60" cy="80" rx="4" ry="3" fill={INK} />}
    </svg>
  );
}
