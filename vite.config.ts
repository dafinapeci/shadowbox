import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { apiPlugin } from './vite-api-plugin';

export default defineConfig(({ mode }) => {
  // Make .env values (ANTHROPIC_API_KEY) visible to the dev API functions, never to the browser.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [react(), apiPlugin()],
    test: { environment: 'node' },
  };
});
