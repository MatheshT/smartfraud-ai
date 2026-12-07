/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#234DE0",
          hover: "#1A3DB8",
          light: "#E8EFFF",
          accent: "#0099FF",
        },
        navy: {
          DEFAULT: "#0F172A",
          secondary: "#1E293B",
        },
        surface: {
          main: "#FFFFFF",
          canvas: "#F8FAFC",
          subtle: "#F1F5F9",
          border: "#CBD5E1",
        },
      },
      fontFamily: {
        sans: ["var(--sf-font-sans)"],
        heading: ["var(--sf-font-heading)"],
        display: ["var(--sf-font-heading)"],
        mono: ["var(--sf-font-mono)"],
      },
      fontSize: {
        xs: ["0.92rem", { lineHeight: "1.46" }],
        sm: ["1.00rem", { lineHeight: "1.52" }],
        base: ["1.10rem", { lineHeight: "1.6" }],
        lg: ["1.24rem", { lineHeight: "1.42" }],
        xl: ["1.40rem", { lineHeight: "1.34" }],
        "2xl": ["1.66rem", { lineHeight: "1.22" }],
        "3xl": ["1.95rem", { lineHeight: "1.16" }],
      },
      borderRadius: {
        card: "14px",
        control: "8px",
      },
      boxShadow: {
        card: "0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)",
        "card-hover": "0 8px 20px -6px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04)",
        drawer: "-8px 0 32px rgba(15, 23, 42, 0.14)",
        modal: "0 20px 50px -12px rgba(15, 23, 42, 0.24)",
      },
    },
  },
  plugins: [],
};
