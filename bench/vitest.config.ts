import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Many tests drive a real browser; a CI runner can take a few seconds to start one.
    testTimeout: 30_000,
  },
});
