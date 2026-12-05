import { defineConfig } from 'vitest/config';

const buildDate = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'Europe/Zurich',
}).format(new Date());

export default defineConfig({
  define: {
    APP_BUILD_DATE: JSON.stringify(buildDate),
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});
