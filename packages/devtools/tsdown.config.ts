import { defineConfig, type UserConfig } from 'tsdown'

const shared: UserConfig = {
  format: ['esm', 'cjs'],
  platform: 'neutral',
  target: 'es2022',
  dts: true,
  sourcemap: true,
  minify: false,
  treeshake: true,
  external: [
    'react',
    'react-dom',
    'react/jsx-runtime',
    /^@openwizard\/core(\/.*)?$/,
    '@openwizard/http',
  ],
}

// One build per entry, so each emitted declaration file is complete and the API snapshots can
// guard it. `scripts/build-css.mjs` writes `dist/style.css` for both entries afterwards.
export default defineConfig([
  { ...shared, entry: { index: 'src/index.ts' }, clean: true },
  { ...shared, entry: { admin: 'src/admin/index.ts' }, clean: false },
])
