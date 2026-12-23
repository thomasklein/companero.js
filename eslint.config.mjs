import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores([`coverage/`]),
  js.configs.recommended,
  { plugins: { '@stylistic': stylistic } },
  {
    // published as it is, without a build step: has to stay an ES5 script
    files: [`lib/**/*.js`],
    languageOptions: {
      ecmaVersion: 5,
      globals: { ...globals.browser, ...globals.node, define: `readonly` },
      sourceType: `script`
    },
    rules: {
      '@stylistic/padding-line-between-statements': [
        `error`,
        { blankLine: `always`, next: `*`, prev: [`const`, `let`, `var`] },
        { blankLine: `any`, next: [`const`, `let`, `var`], prev: [`const`, `let`, `var`] },
        { blankLine: `always`, next: `return`, prev: `var` }
      ],
      '@stylistic/quotes': [`error`, `single`],
      '@stylistic/semi': [`error`, `always`]
    }
  },
  {
    extends: [tseslint.configs.recommended],
    files: [`*.mjs`, `lib/**/*.mjs`, `sandbox/**/*.{js,mts}`, `test/**/*.mts`],
    rules: {
      '@stylistic/indent': [`error`, 2],
      '@stylistic/quotes': [`error`, `backtick`],
      '@stylistic/semi': [`error`, `never`]
    }
  },
  // tests look into the browser and into stand-ins for it
  { files: [`test/**/*.mts`], rules: { '@typescript-eslint/no-explicit-any': `off` } },
  { files: [`lib/**/*.mjs`, `sandbox/**/*.js`], languageOptions: { globals: globals.browser } },
  { files: [`{sandbox,test}/**/*.mts`], languageOptions: { globals: globals.node } }
)
