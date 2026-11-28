import type { Metadata } from 'next';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource-variable/manrope';
import './globals.css';

export const metadata: Metadata = {
  title: 'Alfa & Omega · Bot za vaš sajt',
  description:
    'Bot koji zna vaše usluge, cene i radno vreme, odgovara kupcima odmah i upite šalje pravo vama.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sr-Latn">
      <body>{children}</body>
    </html>
  );
}
