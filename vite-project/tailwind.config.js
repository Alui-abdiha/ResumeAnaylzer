/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'brand': {
          primary: '#0A0A0A',
          accent: '#9A8452',
        },
        'text': {
          bright: '#FFFFFF',
          dim: '#666666',
        },
        'border': {
          dark: '#1A1A1A',
        },
        'bg': {
          subtle: '#050505',
        },
      },
    },
  },
  plugins: [],
}