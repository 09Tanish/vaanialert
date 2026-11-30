/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#0A1D33', 700: '#13294A', 600: '#1C3A63' },
        vaani: { DEFAULT: '#FF7900', 600: '#E86A00', 50: '#FFF4EA', 100: '#FFE6CF' },
        safety: { DEFAULT: '#239447', 50: '#EAF6EE' },
        hazard: { DEFAULT: '#E65A4F', 700: '#B8352B', 50: '#FDEEEC' },
        moderate: { DEFAULT: '#D98A00', 50: '#FFF6E0' },
        canvas: '#F5F7FA',
        muted: '#64748B',
      },
      fontFamily: {
        sans: ['Poppins', '"Noto Sans Telugu"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(10,29,51,0.04), 0 4px 16px rgba(10,29,51,0.06)',
        glow: '0 12px 32px -8px rgba(255,121,0,0.55)',
      },
      keyframes: {
        pulseRing: { '0%': { transform: 'scale(0.9)', opacity: '0.6' }, '100%': { transform: 'scale(1.6)', opacity: '0' } },
        fadeUp: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
        load: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(250%)' } },
      },
      animation: {
        pulseRing: 'pulseRing 1.8s ease-out infinite',
        fadeUp: 'fadeUp 0.35s ease-out both',
        load: 'load 1.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
