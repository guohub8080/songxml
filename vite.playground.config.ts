import { defineConfig } from 'vite'
import { resolve } from 'path'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  root: resolve(__dirname, 'playground'),
  resolve: {
    alias: [
      // 更长的路径放前面，避免前缀匹配冲突
      // playground 通过别名消费库的构建产物（dist/esm），等价于真实安装场景
      { find: 'songxml/engine', replacement: resolve(__dirname, 'dist/esm/engine/index.mjs') },
      { find: 'songxml/note', replacement: resolve(__dirname, 'dist/esm/note/index.mjs') },
      { find: 'songxml/chord', replacement: resolve(__dirname, 'dist/esm/chord/index.mjs') },
      { find: 'songxml/clef', replacement: resolve(__dirname, 'dist/esm/clef/index.mjs') },
      { find: 'songxml/key', replacement: resolve(__dirname, 'dist/esm/key/index.mjs') },
      { find: 'songxml/meter', replacement: resolve(__dirname, 'dist/esm/meter/index.mjs') },
      { find: 'songxml/tempo', replacement: resolve(__dirname, 'dist/esm/tempo/index.mjs') },
      { find: 'songxml/stream', replacement: resolve(__dirname, 'dist/esm/stream/index.mjs') },
      { find: 'songxml/musicxml', replacement: resolve(__dirname, 'dist/esm/musicxml/index.mjs') },
      // 精确匹配主包（不再导出 engine 内部，仅兼容旧代码）
      { find: /^songxml$/, replacement: resolve(__dirname, 'dist/esm/index.mjs') },
    ],
  },
  build: {
    outDir: resolve(__dirname, 'dist-playground'),
    sourcemap: true,
  },
})
