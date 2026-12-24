import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-next-body)', '"Hanken Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-next-display)', '"League Spartan"', 'ui-sans-serif', 'sans-serif'],
        brand: ['var(--font-next-outlier)', '"Michroma"', 'ui-sans-serif', 'sans-serif'],
        rebel: ['var(--font-next-rebel)', '"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        edgy: ['var(--font-next-edgy)', '"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          obsidian: '#151417',
          ink: '#1f1d20',
          gold: '#f0c441',
          goldDark: '#d4a31e',
          paper: '#f8f7f4',
          surface: '#ffffff',
          line: '#e6e2da',
          muted: '#6c665d',
        },
      },
    },
  },
  plugins: [],
};

export default config;
