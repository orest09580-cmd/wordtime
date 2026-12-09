/** Drawn parcels from Baba Zina: a cardboard box, a wicker basket and a gift box with pies. */
export type ParcelKind = 'normal' | 'stylish' | 'premium';

function Cardboard() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      <ellipse cx="60" cy="108" rx="40" ry="6" fill="rgba(0,0,0,.15)" />
      {/* body */}
      <path d="M18 46 L60 60 L60 106 L18 92 Z" fill="#C98A4B" />
      <path d="M102 46 L60 60 L60 106 L102 92 Z" fill="#B0743A" />
      {/* lid */}
      <path d="M18 46 L60 32 L102 46 L60 60 Z" fill="#E0A665" />
      <path d="M18 46 L60 60 L60 66 L18 52 Z" fill="#D69A58" opacity=".9" />
      <path d="M102 46 L60 60 L60 66 L102 52 Z" fill="#9F6630" opacity=".7" />
      {/* tape */}
      <path d="M39 39 L81 53 L81 59 L39 45 Z" fill="#F3D9A8" opacity=".85" />
      {/* string */}
      <path d="M60 32 L60 106" stroke="#7A4E25" strokeWidth="2.4" fill="none" />
      <path d="M30 42 L90 62" stroke="#7A4E25" strokeWidth="2.4" fill="none" />
      <path d="M90 42 L30 62" stroke="#7A4E25" strokeWidth="2.4" fill="none" opacity=".5" />
      <path d="M60 46 c-8 -10 -18 -6 -12 2 c4 5 10 2 12 -2 c2 4 8 7 12 2 c6 -8 -4 -12 -12 -2 Z" fill="none" stroke="#7A4E25" strokeWidth="2.4" strokeLinejoin="round" />
      {/* stamp and address */}
      <rect x="68" y="70" width="18" height="14" rx="2" transform="skewY(-18)" fill="#fff" />
      <rect x="71" y="73" width="12" height="8" rx="1" transform="skewY(-18)" fill="#FF5C98" />
      <path d="M24 64 l24 8 M24 70 l18 6" stroke="#8C5A2B" strokeWidth="2" strokeLinecap="round" opacity=".6" />
    </svg>
  );
}

function Basket() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      <ellipse cx="60" cy="108" rx="44" ry="6" fill="rgba(0,0,0,.15)" />
      {/* handle */}
      <path d="M26 56 C26 14, 94 14, 94 56" fill="none" stroke="#9C6A35" strokeWidth="7" strokeLinecap="round" />
      <path d="M26 56 C26 14, 94 14, 94 56" fill="none" stroke="#C48A4E" strokeWidth="3" strokeLinecap="round" strokeDasharray="5 5" />
      {/* cloth */}
      <path d="M22 56 Q40 36 60 50 Q80 36 98 56 L96 62 L24 62 Z" fill="#fff" />
      <path d="M30 48 l8 6 M44 44 l8 7 M66 44 l8 7 M80 48 l8 6" stroke="#FF5757" strokeWidth="4" strokeLinecap="round" />
      {/* bread peeking */}
      <ellipse cx="48" cy="50" rx="12" ry="7" fill="#E6A85C" />
      <path d="M40 49 l4 -3 M47 48 l4 -3 M54 49 l3 -2" stroke="#B9772F" strokeWidth="2" strokeLinecap="round" />
      <circle cx="73" cy="48" r="7" fill="#FF5757" />
      <path d="M73 41 q2 -4 5 -4" stroke="#2DA44E" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* basket body */}
      <path d="M20 58 H100 L92 102 Q60 110 28 102 Z" fill="#C48A4E" />
      <path d="M20 58 H100 L99 66 H21 Z" fill="#9C6A35" />
      {[0, 1, 2, 3].map((r) => (
        <path key={r} d={`M${24 + r * 1.5} ${72 + r * 8} H${96 - r * 1.5}`} stroke="#9C6A35" strokeWidth="2.5" opacity=".75" />
      ))}
      {[0, 1, 2, 3, 4, 5, 6].map((c) => (
        <path key={c} d={`M${32 + c * 9.5} 66 L${34 + c * 8.7} 104`} stroke="#A8743F" strokeWidth="2.5" opacity=".7" />
      ))}
    </svg>
  );
}

function GiftBox() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      <defs>
        <linearGradient id="pa-gift" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8B7BFF" />
          <stop offset="1" stopColor="#5544E0" />
        </linearGradient>
        <linearGradient id="pa-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE07A" />
          <stop offset="1" stopColor="#F2A900" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="108" rx="42" ry="6" fill="rgba(0,0,0,.15)" />
      {/* box */}
      <rect x="22" y="56" width="76" height="48" rx="6" fill="url(#pa-gift)" />
      <rect x="22" y="56" width="76" height="10" fill="#4A3AC8" opacity=".55" />
      {/* lid */}
      <rect x="16" y="42" width="88" height="18" rx="6" fill="#9D8FFF" />
      <rect x="16" y="52" width="88" height="8" rx="3" fill="#7C6DFF" />
      {/* ribbon */}
      <rect x="53" y="42" width="14" height="62" fill="url(#pa-gold)" />
      {/* bow */}
      <path d="M60 42 C44 20 26 30 40 42 Z" fill="url(#pa-gold)" />
      <path d="M60 42 C76 20 94 30 80 42 Z" fill="url(#pa-gold)" />
      <path d="M60 42 C50 30 40 32 44 40" fill="none" stroke="#D68F00" strokeWidth="2" />
      <path d="M60 42 C70 30 80 32 76 40" fill="none" stroke="#D68F00" strokeWidth="2" />
      <circle cx="60" cy="42" r="6" fill="#FFD23F" stroke="#D68F00" strokeWidth="2" />
      {/* sparkles */}
      <path d="M100 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 Z" fill="#FFD23F" />
      <path d="M18 28 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5 Z" fill="#fff" />
      {/* pie badge */}
      <circle cx="84" cy="84" r="11" fill="#fff" />
      <path d="M76 86 q8 -12 16 0 Z" fill="#E6A85C" />
      <path d="M78 86 h12" stroke="#B9772F" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ParcelArt({ kind, className }: { kind: ParcelKind; className?: string }) {
  return (
    <span className={`parcel-art${className ? ` ${className}` : ''}`}>
      {kind === 'normal' ? <Cardboard /> : kind === 'stylish' ? <Basket /> : <GiftBox />}
    </span>
  );
}
