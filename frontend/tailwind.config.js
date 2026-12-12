/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          DEFAULT: '#FDF6EE',
          soft: '#FFF5EB',
          poster: '#FCEEE2',
          border: '#EFE2D3',
          muted: '#F6E9DA',
        },
        espresso: {
          DEFAULT: '#24140E',
          light: '#382017',
          muted: '#5C3D2E',
        },
        maroon: {
          DEFAULT: '#7A1C1C',
          dark: '#5E1414',
          soft: '#FBEAEA',
        },
        caramel: {
          DEFAULT: '#C87D55',
          gold: '#D99B52',
          light: '#F4E3D3',
        },
        sentiment: {
          pos: '#1F8A70',
          posBg: '#E6F5F0',
          neu: '#D99B26',
          neuBg: '#FEF6E4',
          neg: '#B91C1C',
          negBg: '#FEECEC',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 2px 12px -2px rgba(36, 20, 14, 0.06), 0 1px 3px 0 rgba(36, 20, 14, 0.04)',
        poster: '0 18px 45px -12px rgba(122, 28, 28, 0.22)',
      },
    },
  },
  plugins: [],
};
