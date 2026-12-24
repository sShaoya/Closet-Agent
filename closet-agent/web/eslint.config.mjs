import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

// The code rules in AGENTS.md that a linter can check. The rest of AGENTS.md needs judgment.

const NO_USE_EFFECT = { name: "react", importNames: ["useEffect"], message: "AGENTS.md: avoid useEffect at all." };
const NO_LLM_SDK = {
  name: "@anthropic-ai/sdk",
  message: "AGENTS.md: all LLM calls go through src/lib/llm/.",
  allowTypeImports: true,
};
const NO_DB_DRIVER = ["postgres", "@electric-sql/pglite", "@electric-sql/pglite-socket"].map((name) => ({
  name,
  message: "AGENTS.md: all SQL goes in src/lib/db/.",
}));
const restrictImports = (...paths) => ({ "@typescript-eslint/no-restricted-imports": ["error", { paths }] });

// query("… $1", [x]) is fine; query(`… ${x}`) and query("… " + x) build SQL from values.
const SQL_CALL = "CallExpression:matches([callee.name=/^(query|exec|unsafe)$/], [callee.property.name=/^(query|exec|unsafe)$/])";
const SQL_MESSAGE = "AGENTS.md: parameterized queries only ($1, $2 + a params array); never build SQL from values.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      ...restrictImports(NO_USE_EFFECT, NO_LLM_SDK, ...NO_DB_DRIVER),
      "no-restricted-syntax": [
        "error",
        { selector: "MemberExpression[object.name='React'][property.name='useEffect']", message: NO_USE_EFFECT.message },
        { selector: `${SQL_CALL} > TemplateLiteral[expressions.length>0]`, message: SQL_MESSAGE },
        { selector: `${SQL_CALL} > BinaryExpression[operator='+']`, message: SQL_MESSAGE },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "variable", types: ["boolean"], format: ["PascalCase"], prefix: ["is", "has", "should"] },
        { selector: "variableLike", format: ["camelCase", "UPPER_CASE", "PascalCase"], leadingUnderscore: "allow" },
      ],
    },
  },
  { files: ["src/lib/llm/**"], rules: restrictImports(NO_USE_EFFECT, ...NO_DB_DRIVER) },
  { files: ["src/lib/db/**"], rules: restrictImports(NO_USE_EFFECT, NO_LLM_SDK) },
  {
    files: ["src/components/**/*.tsx", "src/app/**/*.tsx"],
    rules: {
      "max-lines": ["error", { max: 200, skipBlankLines: true, skipComments: true }],
      "react/no-multi-comp": "error",
    },
  },
  prettier, // turn off ESLint rules that clash with Prettier's formatting
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
