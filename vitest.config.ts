import { defineConfig } from 'vitest/config'
import { resolve } from 'path'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: {
    __SONGXML_DEBUG__: false,
  },
  resolve: {
    alias: {
      '@engine': resolve(__dirname, 'src/engine'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/engine/**/*.test.{ts,tsx}'],
    // 全局注册中心 setup：触发 @engine/index 的全部 register，
    // 所有测试无需各自手动注册 Duration/Chord/Tie/Beam/makeNotation 等。
    setupFiles: ['tests/setup.ts'],
  },
})
