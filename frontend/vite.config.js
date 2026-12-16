import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Permintaan /api dan /uploads diteruskan ke backend agar tidak ada masalah CORS saat development
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
    },
  },
});