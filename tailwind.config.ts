import type { Config } from "tailwindcss";

/**
 * Design tokens per SRS-006 (UI/UX Design System) §3–§4, §28.
 * No component may hard-code a raw color/spacing/radius value —
 * everything routes through these tokens (CSS variables defined in
 * src/app/globals.css), so a future theme change is a token edit,
 * never a component-by-component rewrite.
 */
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "hsl(var(--color-primary))",
        success: "hsl(var(--color-success))",
        warning: "hsl(var(--color-warning))",
        danger: "hsl(var(--color-danger))",
        info: "hsl(var(--color-info))",
        neutral: {
          50: "hsl(var(--color-neutral-50))",
          100: "hsl(var(--color-neutral-100))",
          200: "hsl(var(--color-neutral-200))",
          500: "hsl(var(--color-neutral-500))",
          700: "hsl(var(--color-neutral-700))",
          900: "hsl(var(--color-neutral-900))",
        },
        background: "hsl(var(--color-background))",
        foreground: "hsl(var(--color-foreground))",
        border: "hsl(var(--color-border))",
      },
      fontFamily: {
        sans: ["var(--font-body)", "Inter", "sans-serif"],
      },
      fontSize: {
        h1: ["32px", { lineHeight: "1.25", fontWeight: "700" }],
        h2: ["28px", { lineHeight: "1.3", fontWeight: "700" }],
        h3: ["24px", { lineHeight: "1.35", fontWeight: "600" }],
        h4: ["20px", { lineHeight: "1.4", fontWeight: "600" }],
        body: ["16px", { lineHeight: "1.5", fontWeight: "400" }],
        small: ["14px", { lineHeight: "1.5", fontWeight: "400" }],
        caption: ["12px", { lineHeight: "1.4", fontWeight: "400" }],
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
      },
      borderRadius: {
        sm: "6px",
        md: "8px",
        lg: "12px",
      },
      transitionDuration: {
        DEFAULT: "150ms", // SRS-006 §25 — animation kept light, 150ms
      },
    },
  },
  plugins: [],
};

export default config;
