/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/renderer/**/*.{js,ts,jsx,tsx,html}"],
  theme: {
    extend: {
      colors: {
        // OpenBook brand colors
        primary: {
          50: "#f0f7ff",
          100: "#e0effe",
          200: "#b9dffc",
          300: "#7cc5fa",
          400: "#36a9f4",
          500: "#0c8ee5",
          600: "#0070c4",
          700: "#01599f",
          800: "#064c83",
          900: "#0b406d",
          950: "#072849",
        },
      },
    },
  },
  plugins: [],
};
