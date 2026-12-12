import React from 'react';

/**
 * Badge Logo Vintage Gogs Coffee sesuai poster QR asli:
 * Lingkaran tengah + bingkai persegi panjang berlekuk hitam,
 * "PREMIUM QUALITY" + 2 biji kopi di atas, "GOGS COFFEE" di tengah, 3 berlian + "FRESH ROASTED" di bawah.
 */
export const GogsBadgeLogo: React.FC<{ className?: string }> = ({ className = 'w-44 h-auto' }) => (
  <svg viewBox="0 0 260 156" className={className} aria-label="Gogs Coffee Vintage Badge">
    {/* Lingkaran atas & bawah */}
    <circle cx="130" cy="78" r="64" fill="#12100E" />
    <circle cx="130" cy="78" r="59" fill="none" stroke="#F5EDE3" strokeWidth="1.4" />

    {/* Bingkai pita tengah */}
    <rect x="20" y="42" width="220" height="72" rx="4" fill="#12100E" />
    <path
      d="M26 47 H234 V109 H26 Z"
      fill="none"
      stroke="#F5EDE3"
      strokeWidth="1.4"
    />
    {/* Ornamen titik sudut bingkai */}
    <circle cx="22" cy="44" r="2.3" fill="#12100E" stroke="#F5EDE3" strokeWidth="1.2" />
    <circle cx="238" cy="44" r="2.3" fill="#12100E" stroke="#F5EDE3" strokeWidth="1.2" />
    <circle cx="22" cy="112" r="2.3" fill="#12100E" stroke="#F5EDE3" strokeWidth="1.2" />
    <circle cx="238" cy="112" r="2.3" fill="#12100E" stroke="#F5EDE3" strokeWidth="1.2" />

    {/* Teks lengkung PREMIUM QUALITY & FRESH ROASTED */}
    <defs>
      <path id="gogsTopArc" d="M 82,50 A 50,50 0 0,1 178,50" />
      <path id="gogsBotArc" d="M 80,108 A 52,52 0 0,0 180,108" />
    </defs>
    <text fill="#F5EDE3" fontSize="7.4" fontWeight="700" letterSpacing="2.1">
      <textPath href="#gogsTopArc" startOffset="50%" textAnchor="middle">
        PREMIUM QUALITY
      </textPath>
    </text>
    <text fill="#F5EDE3" fontSize="7.4" fontWeight="700" letterSpacing="2.3">
      <textPath href="#gogsBotArc" startOffset="50%" textAnchor="middle">
        FRESH ROASTED
      </textPath>
    </text>

    {/* Ikon 2 biji kopi di atas */}
    <g transform="translate(130, 39)">
      <ellipse cx="-5" cy="0" rx="4.5" ry="6.5" transform="rotate(-20 -5 0)" fill="#F5EDE3" />
      <path d="M-6.5 -4.5 Q-4 0 -4 5" stroke="#12100E" strokeWidth="1.2" fill="none" />
      <ellipse cx="5" cy="0.5" rx="4.5" ry="6.5" transform="rotate(22 5 0.5)" fill="#F5EDE3" />
      <path d="M4 -4.5 Q6 0 4.5 5" stroke="#12100E" strokeWidth="1.2" fill="none" />
    </g>

    {/* Tulisan utama GOGS COFFEE */}
    <text
      x="130"
      y="86"
      textAnchor="middle"
      fill="#FFFFFF"
      fontFamily="'Playfair Display', Georgia, serif"
      fontWeight="800"
      fontSize="24"
      letterSpacing="1.4"
    >
      GOGS COFFEE
    </text>

    {/* 3 berlian kecil di bawah teks */}
    <g fill="#F5EDE3" transform="translate(130, 102)">
      <polygon points="-12,0 -9,-3 -6,0 -9,3" />
      <polygon points="0,-4 4,0 0,4 -4,0" />
      <polygon points="12,0 9,-3 6,0 9,3" />
    </g>
  </svg>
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
