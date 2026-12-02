/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1B8F3D',
          dark: '#146c2e',
          light: '#e8f5ee',
          mid: '#23b14d',
        },
        sidebar: '#0C451E',
        surface: {
          bg: '#f8fafc',
          card: '#ffffff',
          muted: '#f1f5f9',
          border: '#e2e8f0',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      keyframes: {
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-4px)' },
          '40%, 80%': { transform: 'translateX(4px)' },
        },
        'bounce-in': {
          '0%': { opacity: '0', transform: 'scale(0.92)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shrink: {
          '0%': { width: '100%' },
          '100%': { width: '0%' },
        },
      },
      animation: {
        shake: 'shake 0.35s ease-in-out',
        'bounce-in': 'bounce-in 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)',
        shrink: 'shrink 2s linear forwards',
      },
    },
  },
  plugins: [],
}
