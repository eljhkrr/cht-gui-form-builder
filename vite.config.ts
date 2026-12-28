import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained index.html, so it can be hosted anywhere,
// emailed, or opened from a USB stick without a server.
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
});
