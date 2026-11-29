import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: ["dist/", "dev-dist/", "coverage/", "node_modules/", "playwright-report/", "test-results/", ".opencode/"],
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      "prefer-const": "error",
      "no-var": "error",
      eqeqeq: ["error", "smart"],
    },
  },
  {
    files: ["scripts/**/*.mjs", "*.config.js", "tests/**/*.js"],
    languageOptions: { globals: { ...globals.node } },
  },
];
