import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) }, build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 }, server: { host: '127.0.0.1' } });
