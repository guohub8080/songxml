import { defineConfig } from 'vite'
import { resolve } from 'path'
import react from '@vitejs/plugin-react'

// 设 SONGXML_DEBUG=true 启用调试插桩（SongXmlDebug 受 __SONGXML_DEBUG__ 开关控制）
const DEBUG = process.env.SONGXML_DEBUG === 'true'

export default defineConfig({
  plugins: [react()],
  define: {
    __SONGXML_DEBUG__: DEBUG,
  },
  resolve: {
    alias: {
      '@engine': resolve(__dirname, 'src/engine'),
    },
  },
  build: {
    lib: {
      entry: {
        'engine/index': resolve(__dirname, 'src/engine/index.ts'),
      },
      formats: ['es', 'cjs'],
    },
    rollupOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime', 'lodash', /^lodash\//, 'fraction.js', 'midi-file', 'fflate'],
      output: [
        {
          format: 'es',
          dir: 'dist/esm',
          preserveModules: true,
          preserveModulesRoot: 'src/engine',
          entryFileNames: '[name].mjs',
        },
        {
          format: 'cjs',
          dir: 'dist/cjs',
          preserveModules: true,
          preserveModulesRoot: 'src/engine',
          entryFileNames: '[name].cjs',
        },
      ],
    },
    sourcemap: true,
    outDir: 'dist',
    emptyOutDir: true,
  },
})
