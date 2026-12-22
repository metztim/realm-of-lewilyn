import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

// Builds the practice page: the game beside a chat, with nothing to install and no server. The chat's own files are in
// demo/public and are copied as they are. The game is built as one plain script with its fonts inside, so that it also
// runs in a frame that is given no origin of its own.
const plain: Plugin = {
  name: 'plain-script', enforce: 'post',
  transformIndexHtml: html => html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<script defer src="$1"></script>').replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
};
export default defineConfig({
  root: 'demo', base: './', plugins: [preact(), plain],
  build: { outDir: '../dist-demo', emptyOutDir: true, target: 'es2022', modulePreload: false, assetsInlineLimit: 1e7, rollupOptions: { input: 'demo/game.html', output: { format: 'iife', entryFileNames: 'game.js', assetFileNames: 'game[extname]' } } },
});
