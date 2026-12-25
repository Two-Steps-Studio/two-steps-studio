import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The same "@/" as in tsconfig.json.
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  test: {
    projects: [
      // Plain unit tests for pure logic (`*.test.ts` next to the code), run
      // in Node - fast, no browser.
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/**/*.test.ts'],
        },
      },
    ],
  },
});
