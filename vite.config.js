import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  plugins: [
    {
      name: 'non-module-transform',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html.replace(
            /<script type="module" crossorigin src="([^"]+)"><\/script>/g,
            '<script defer src="$1"></script>'
          );
        },
      },
    },
  ],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'esbuild',
    // Inline GLB models as data URIs so they load from file:// inside the Android WebView
    assetsInlineLimit: 33554432,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'PaybackGame',
        inlineDynamicImports: true,
        entryFileNames: 'assets/[name].js',
      },
    },
  },
});
