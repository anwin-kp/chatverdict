import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// BASE_PATH is set by the GitHub Actions workflow to "/<repo-name>/".
// For a custom domain or a <user>.github.io repo, leave it as "/".
export default defineConfig({
  plugins: [react()],
  base: process.env.BASE_PATH || '/',
})
