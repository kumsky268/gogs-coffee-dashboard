import React from 'react';

/**
 * Badge Logo Vintage Gogs Coffee sesuai poster QR asli:
 * Lingkaran tengah + bingkai persegi panjang berlekuk hitam,
 * "PREMIUM QUALITY" + 2 biji kopi di atas, "GOGS COFFEE" di tengah, 3 berlian + "FRESH ROASTED" di bawah.
 */
export const GogsBadgeLogo: React.FC<{ className?: string }> = ({ className = 'w-32 h-auto' }) => (
  <img
    src="/gogs-logo.png"
    alt="Logo Gogs Coffee"
    className={`select-none object-contain ${className}`}
  />
);

/** Ornamen ranting daun botanical Deep Maroon (#7A1C1C) khas sisi kiri & kanan poster QR. */
export const BotanicalSprig: React.FC<{ flip?: boolean; className?: string }> = ({
  flip = false,
  className = 'w-24 h-36',
}) => (
  <svg
    viewBox="0 0 120 180"
    className={className}
    style={flip ? { transform: 'scaleX(-1)' } : undefined}
    aria-hidden="true"
  >
    <g fill="#7A1C1C" stroke="#7A1C1C">
      {/* Batang utama */}
      <path d="M8 170 Q32 112 52 30" fill="none" strokeWidth="3" strokeLinecap="round" />
      {/* Cabang samping */}
      <path d="M18 152 Q58 134 94 102" fill="none" strokeWidth="2.5" strokeLinecap="round" />

      {/* Daun batang utama */}
      <ellipse cx="49" cy="24" rx="5.5" ry="12" transform="rotate(14 49 24)" />
      <ellipse cx="36" cy="46" rx="5.5" ry="12" transform="rotate(-32 36 46)" />
      <ellipse cx="56" cy="54" rx="5.5" ry="12" transform="rotate(42 56 54)" />
      <ellipse cx="29" cy="72" rx="5.5" ry="12" transform="rotate(-36 29 72)" />
      <ellipse cx="49" cy="80" rx="5.5" ry="12" transform="rotate(44 49 80)" />
      <ellipse cx="22" cy="98" rx="5.5" ry="12" transform="rotate(-38 22 98)" />
      <ellipse cx="41" cy="105" rx="5.5" ry="12" transform="rotate(42 41 105)" />

      {/* Daun cabang samping */}
      <ellipse cx="97" cy="98" rx="5" ry="11" transform="rotate(52 97 98)" />
      <ellipse cx="73" cy="108" rx="5" ry="11" transform="rotate(12 73 108)" />
      <ellipse cx="83" cy="122" rx="5" ry="11" transform="rotate(78 83 122)" />
      <ellipse cx="56" cy="122" rx="5" ry="11" transform="rotate(10 56 122)" />
      <ellipse cx="67" cy="136" rx="5" ry="11" transform="rotate(78 67 136)" />
      <ellipse cx="41" cy="135" rx="5" ry="11" transform="rotate(8 41 135)" />
      <ellipse cx="50" cy="150" rx="5" ry="11" transform="rotate(76 50 150)" />
    </g>
  </svg>
);

/** Ornamen wave halus + daun tipis untuk header dashboard & kartu highlight. */
export const HeaderWaveAccent: React.FC = () => (
  <svg
    viewBox="0 0 420 120"
    className="pointer-events-none select-none w-64 h-24 opacity-90"
    aria-hidden="true"
  >
    <path
      d="M160 0 C210 42, 275 18, 330 48 C372 70, 396 42, 420 62 L420 0 Z"
      fill="#7A1C1C"
      fillOpacity="0.10"
    />
    <path
      d="M140 0 C198 52, 268 24, 326 58 C368 82, 396 56, 420 76"
      fill="none"
      stroke="#C87D55"
      strokeOpacity="0.38"
      strokeWidth="2"
    />
    <g fill="#7A1C1C" fillOpacity="0.16" transform="translate(362, 44) scale(0.42)">
      <ellipse cx="45" cy="24" rx="7" ry="16" transform="rotate(24 45 24)" />
      <ellipse cx="26" cy="48" rx="7" ry="16" transform="rotate(-24 26 48)" />
      <ellipse cx="52" cy="58" rx="7" ry="16" transform="rotate(46 52 58)" />
    </g>
  </svg>
);
