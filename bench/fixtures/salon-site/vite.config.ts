import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // The booking API is a separate service (see docs/api.md). In development it runs on :8787.
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
