import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relativo: no GitHub Pages o site fica em /Lume-Literario/, não na raiz.
  base: './',
  plugins: [react()],
  server: { port: 3050 },
});
