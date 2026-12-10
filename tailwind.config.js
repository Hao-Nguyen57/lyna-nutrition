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
      // Balanced +1pt (+1.33px) typography scale across all responsive variants
      fontSize: {
        xs: ['13.33px', { lineHeight: '1.42' }],
        sm: ['15.33px', { lineHeight: '1.45' }],
        base: ['17.33px', { lineHeight: '1.5' }],
        lg: ['19.33px', { lineHeight: '1.45' }],
        xl: ['21.33px', { lineHeight: '1.4' }],
        '2xl': ['25.33px', { lineHeight: '1.35' }],
        '3xl': ['31.33px', { lineHeight: '1.25' }],
      },
    },
  },
  plugins: [],
};
