import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
export default defineConfig({ base: './', plugins: [preact()], server: { port: 5183, strictPort: true }, build: { outDir: 'dist', target: 'es2022', assetsInlineLimit: f => (f.endsWith('.webp') ? false : undefined) } });
