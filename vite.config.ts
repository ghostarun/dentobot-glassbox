import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
  const isPortable = process.env.PORTABLE_SINGLEFILE === '1';

  return {
    base: isPortable ? './' : '/',
    publicDir: isPortable ? false : 'public',
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5173
    },
    build: isPortable
      ? {
          outDir: 'dist-portable/.tmp',
          emptyOutDir: true,
          sourcemap: false,
          cssCodeSplit: false,
          assetsInlineLimit: 100_000_000,
          chunkSizeWarningLimit: 6000,
          rollupOptions: {
            output: {
              inlineDynamicImports: true,
              manualChunks: undefined,
              format: 'iife',
              name: 'DentoBotGlassBoxV4'
            }
          }
        }
      : {
          sourcemap: false,
          chunkSizeWarningLimit: 650,
          rollupOptions: {
            output: {
              manualChunks(id) {
                if (id.includes('node_modules')) {
                  if (id.includes('three')) {
                    return 'vendor-three';
                  }
                  if (id.includes('lucide-react')) {
                    return 'vendor-icons';
                  }
                  if (
                    id.includes('react-dom') ||
                    id.includes('react') ||
                    id.includes('scheduler')
                  ) {
                    return 'vendor-react';
                  }
                }
                return undefined;
              }
            }
          }
        }
  };
});
