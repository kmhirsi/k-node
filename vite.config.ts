import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const buildDate = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'Europe/Zurich',
}).format(new Date());

export default defineConfig({
  plugins: [tailwindcss()],
  define: {
    APP_BUILD_DATE: JSON.stringify(buildDate),
  },
});
