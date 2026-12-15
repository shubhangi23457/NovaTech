import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The public path comes from VITE_BASE so the same code works everywhere:
//   Vercel / Netlify / local        -> "/"            (default)
//   GitHub Pages project site       -> "/<repo-name>/" (set in .github/workflows/deploy.yml)


const normalizeBase = (value) => {
  const trimmed = String(value || '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ''); // .env files + real environment variables
  return {
    base: normalizeBase(env.VITE_BASE),
    plugins: [react()],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
          },
        },
      },
    },
    
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.js',
      css: false,
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html'],
        include: ['src/**/*.{js,jsx,ts,tsx}'],
        exclude: ['src/test/**', 'src/main.jsx'],
      },
    },
  };
});
