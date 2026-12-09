// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      // Every `@/…` import in this app comes from the `paths` mapping in
      // tsconfig.json, which this rule's resolver does not read. `npx tsc
      // --noEmit` already fails on a genuinely missing module, so the rule
      // only duplicated that check — badly — and is off here.
      'import/no-unresolved': 'off',
    },
  },
  {
    ignores: ['dist/*', 'expo-env.d.ts', '.expo/*'],
  },
]);
