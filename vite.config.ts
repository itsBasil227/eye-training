import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' حتى يشتغل من أي مسار (مثل GitHub Pages)
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5190, strictPort: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
