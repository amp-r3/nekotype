import { defineConfig } from 'steiger';
import fsd from '@feature-sliced/steiger-plugin';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // The spec names the entities slices prompt, session, settings, stats, learn and user
    // (docs/spec/frontend.md); the rule would force one grammatical number on all of them.
    rules: {
      'fsd/inconsistent-naming': 'off',
    },
  },
  {
    // The generated chunks of `entities/prompt` (packages/content writes them, ADR 093): data
    // without code, which the slice's `model/` loads by dynamic import (P9 plan, D20).
    ignores: ['src/entities/prompt/content/**'],
  },
  {
    files: ['src/shared/styles/**', 'src/shared/assets/**'],
    rules: {
      'fsd/public-api': 'off',
    },
  },
]);
