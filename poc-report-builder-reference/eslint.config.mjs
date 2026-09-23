import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/*.tsbuildinfo",
      "apps/api/prisma/migrations/**"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-undef": "off",
      "@typescript-eslint/no-explicit-any": "warn"
    }
  },
  {
    files: ["apps/api/prisma/seed.ts"],
    rules: {
      "no-console": "off"
    }
  }
);
