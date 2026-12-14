/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          forest: "#14532D",
          green: "#16A34A",
          lime: "#A3E635",
          cream: "#F8F7F0",
          bg: "#F7F9F5",
          text: "#17251C",
          muted: "#647067",
          warning: "#F59E0B",
          danger: "#DC2626",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "#14532D",
          foreground: "#FFFFFF",
        },
        secondary: {
          DEFAULT: "#16A34A",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#A3E635",
          foreground: "#17251C",
        },
        destructive: {
          DEFAULT: "#DC2626",
          foreground: "#FFFFFF",
        },
        muted: {
          DEFAULT: "#EFF3EC",
          foreground: "#647067",
        },
        card: {
          DEFAULT: "#FFFFFF",
          foreground: "#17251C",
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
        display: ['"Fraunces"', '"Plus Jakarta Sans"', "Georgia", "serif"],
      },
      borderRadius: {
        lg: "0.875rem",
        md: "0.625rem",
        sm: "0.375rem",
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(20, 83, 45, 0.08)",
        card: "0 1px 3px rgba(23, 37, 28, 0.06), 0 8px 24px -4px rgba(20, 83, 45, 0.06)",
      },
    },
  },
  plugins: [],
};
