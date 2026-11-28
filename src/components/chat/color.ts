/** Picks black or white text for a background colour, whichever reads better. */
export function readableOn(hex: string): '#ffffff' | '#050505' {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return '#ffffff';
  const value = parseInt(match[1], 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  // Contrast with white is (1.05)/(L+0.05); prefer white while it stays above 4.5.
  return 1.05 / (luminance + 0.05) >= 4.5 ? '#ffffff' : '#050505';
}

export function safeColor(hex: string, fallback = '#C9A75E'): string {
  return /^#[0-9a-f]{6}$/i.test(hex.trim()) ? hex.trim() : fallback;
}
