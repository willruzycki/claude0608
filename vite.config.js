import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // bind all interfaces so localhost works over IPv4 and IPv6
  },
  test: {
    environment: 'node',
    // Default suite = the pure-engine unit tests (fast, env-agnostic).
    // The jsdom UI smoke test lives in src/App.test.jsx and is run via
    // `npm run test:ui` (needs the jsdom environment).
    include: ['src/lib/**/*.test.js'],
  },
});
