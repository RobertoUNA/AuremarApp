import { Cormorant_Garamond, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';

export const displayFont = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--raw-font-display',
  display: 'swap',
});

export const sansFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--raw-font-sans',
  display: 'swap',
});

export const monoFont = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--raw-font-mono',
  display: 'swap',
});

export const brandFontVariablesClassName = `${displayFont.variable} ${sansFont.variable} ${monoFont.variable}`;
