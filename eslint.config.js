import js from '@eslint/js'
import stylistic from '@stylistic/eslint-plugin'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores([`**/*.d.ts`]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    plugins: { '@stylistic': stylistic },
    rules: {
      '@stylistic/indent': [`error`, 2],
      '@stylistic/quotes': [`error`, `backtick`],
      '@stylistic/semi': [`error`, `never`]
    }
  },
  { files: [`{lib,sandbox}/**/*.js`], languageOptions: { globals: globals.browser } },
  {
    files: [`lib/**/*.js`],
    rules: {
      'no-restricted-syntax': [`error`, {
        selector: `Literal[regex.pattern=/\\(\\?<[=!]/]`,
        message: `Safari before 16.4 can't load a file that contains a lookbehind.`
      }]
    }
  },
  { files: [`**/*.mts`], languageOptions: { globals: globals.node } },
  // tests look into the browser and into stand-ins for it
  { files: [`test/**/*.mts`], rules: { '@typescript-eslint/no-explicit-any': `off` } }
)
