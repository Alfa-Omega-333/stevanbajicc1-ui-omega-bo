import { useId } from 'react';

/**
 * The Alfa & Omega mark: a cut brilliant, drawn exactly as on the agency site.
 * `metal` paints it with the gold gradient of the logo; otherwise it takes the
 * colour of the text around it.
 */
export function BrandMark({ size = 22, metal = false }: { size?: number; metal?: boolean }) {
  const id = useId();
  const paint = metal ? `url(#${id})` : 'currentColor';
  return (
    <svg viewBox="6 38 188 152" width={size} height={(size * 152) / 188} aria-hidden="true" focusable="false">
      {metal && (
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="20" y1="40" x2="180" y2="180">
            <stop offset="0%" stopColor="#F6E3A8" />
            <stop offset="22%" stopColor="#D4A955" />
            <stop offset="45%" stopColor="#8E6424" />
            <stop offset="62%" stopColor="#E9C77E" />
            <stop offset="80%" stopColor="#A97C35" />
            <stop offset="100%" stopColor="#F3DB9C" />
          </linearGradient>
        </defs>
      )}
      <polygon points="20,84 60,52 80,84" fill={paint} />
      <g fill="none" stroke={paint} strokeLinejoin="round" strokeLinecap="round">
        <polygon points="60,52 140,52 180,84 100,176 20,84" strokeWidth="10" />
        <line x1="20" y1="84" x2="180" y2="84" strokeWidth="6" />
        <polyline points="60,52 80,84 100,52 120,84 140,52" strokeWidth="6" />
        <line x1="80" y1="84" x2="100" y2="176" strokeWidth="6" />
        <line x1="120" y1="84" x2="100" y2="176" strokeWidth="6" />
      </g>
    </svg>
  );
}
