import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Manrope } from 'next/font/google';
import './globals.css';

const head = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', axes: ['opsz'], display: 'swap' });
const body = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });

export const metadata: Metadata = {
  title: 'Hold or Break',
  description: 'Bet each day of a token launch week on whether the price stays inside its band. Losers pay winners and the pool’s LPs.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#070b10' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-look="D" data-mood="calm" className={`${head.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
