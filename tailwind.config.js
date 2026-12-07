/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#176B57',
        secondary: '#72B5A0',
        background: '#F3F6F5',
        accent: '#E5AD52',
        protein: '#4D86C5',
        carb: '#54A987',
        lipid: '#DDA649',
        warning: '#C76C58',
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
