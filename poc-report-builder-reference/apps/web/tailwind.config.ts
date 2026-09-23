import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172033",
        muted: "#526173",
        line: "#d7dee8",
        panel: "#ffffff",
        canvas: "#f4f6f8",
        accent: "#2563eb",
        success: "#0f766e"
      },
      boxShadow: {
        soft: "0 12px 30px rgba(23, 32, 51, 0.08)"
      }
    }
  },
  plugins: []
} satisfies Config;
