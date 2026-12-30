import { defineConfig } from 'tsdown'

// `scripts/build-css.mjs` writes `dist/style.css` afterwards.
export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  platform: 'neutral',
  target: 'es2022',
  dts: true,
  sourcemap: true,
  minify: false,
  clean: true,
  treeshake: true,
  external: ['react', 'react-dom', 'react/jsx-runtime', /^@openwizard\/core(\/.*)?$/],
})
