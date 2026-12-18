/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#0B1423',
          900: '#111E30',
          800: '#142237',
          700: '#192A40',
          600: '#263B54',
        },
        brand: {
          orange: '#F28A13',
          cyan: '#23A9F2',
          green: '#22C878',
          amber: '#F3A51B',
          red: '#EF4444',
          muted: '#778397',
        },
      },
      fontFamily: {
        sans: ['Inter', 'IBM Plex Sans', 'Roboto', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
