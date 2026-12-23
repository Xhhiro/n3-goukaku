/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#1B2A4A', 700: '#24365E', 600: '#2F4577', 50: '#EEF2F9' },
        success: { DEFAULT: '#1F9D63', soft: '#E4F5EC' },
        sky: { soft: '#E8F1FB', DEFAULT: '#7FB0E6' },
        paper: '#FAFAF7',
        ink: '#1B2A4A',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        jp: ['"Noto Sans JP"', '"Hiragino Sans"', '"Yu Gothic"', 'Meiryo', 'sans-serif'],
      },
      borderRadius: { card: '1.25rem' },
    },
  },
  plugins: [],
}
