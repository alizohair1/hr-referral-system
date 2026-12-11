/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'sans-serif'],
        body: ['"Plus Jakarta Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      fontWeight: { 400: '400', 600: '600', 700: '700', 800: '800' },
      colors: {
        ink:    '#1d1410',
        paper:  '#fff8ee',
        line:   '#eadfce',
        soft:   '#fbf1e2',
        accent: '#d9420b',  // flame orange: dark enough for white text
        glow:   '#ffc83d',  // firefly yellow: use with ink text only
        moss:   '#177a52',
        clay:   '#be1e3c',
        amber:  '#b97a0c',
      },
    },
  },
  plugins: [],
}
