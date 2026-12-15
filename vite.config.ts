import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: true },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        // Keep the large libraries cacheable across changes to the quiz screens.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js']
        }
      }
    }
  }
})
