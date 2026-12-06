import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The SPA runs on its own port, like the lab's create-react-app setup (http://localhost:3000).
// The backend allows this origin through CORS (backend CORS_ORIGIN).
export default defineConfig({
  plugins: [react()],
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
});
