/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#ECF8F8', 100: '#CFEDEE', 200: '#A2DCDE', 300: '#68C2C6', 400: '#33A2A7',
          500: '#0F8C92', 600: '#087E83', 700: '#08656A', 800: '#0B5155', 900: '#0C4347', 950: '#04292C',
        },
        navy: {
          700: '#16404B', 800: '#0F3039', 900: '#0B2530', 950: '#071A22',
        },
        canvas: '#F7F7F5',
        risk: {
          low: '#16A34A', moderate: '#EAB308', high: '#F97316', severe: '#DC2626', notravel: '#7F1D1D', unknown: '#A8A29E',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(28,25,23,0.04), 0 1px 3px rgba(28,25,23,0.04)',
        pop: '0 10px 30px -12px rgba(28,25,23,0.25), 0 4px 10px -6px rgba(28,25,23,0.12)',
        ring: '0 0 0 4px rgba(8,126,131,0.12)',
      },
      borderRadius: { xl: '12px', '2xl': '16px' },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'slide-up': { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        'slide-in-right': { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
        'dash': { to: { strokeDashoffset: '-24' } },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        'fade-in': 'fade-in .18s ease-out',
        'slide-up': 'slide-up .22s ease-out both',
        'slide-in-right': 'slide-in-right .26s cubic-bezier(.2,.8,.2,1)',
        dash: 'dash 1s linear infinite',
      },
    },
  },
  plugins: [],
}
