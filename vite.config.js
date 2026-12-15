import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Netlify publishes `dist`. During `npm run dev` / `npm run preview` the
// /api/register call has no Netlify Function behind it (404), which the app
// treats as local-preview mode so the booking flow can still be tested.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
});
