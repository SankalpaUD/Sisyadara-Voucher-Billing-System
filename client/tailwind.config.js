/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Segoe UI"', '"Nirmala UI"', '"Iskoola Pota"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
