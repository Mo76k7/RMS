/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'brand-primary': '#E86315',
        'soft-accent': '#FFF2E7',
        'warm-background': '#FFF5EC',
        'border-tint': '#EFE6DD',
        'text-dark': '#1E1E1E',
        'text-muted': '#756F68',
      }
    },
  },
  plugins: [],
}
