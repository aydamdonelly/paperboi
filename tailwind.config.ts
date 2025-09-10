import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './styles/**/*.css',
  ],
  theme: {
    extend: {
      colors: {
        bg: '#0b0b0e',
        panel: '#151519',
        text: '#e6e6e6',
        subtle: '#a3a3a3',
        brand: '#7c3aed'
      }
    },
  },
  plugins: [],
};

export default config;

