/**
 * vitest 全局 setup。
 *
 * 导入 @engine/index 触发通用注册中心（@engine/registry）的全部注册：
 * Duration / Chord / Tie / Beam / Harmony / Layout / makeNotation / makeBeams /
 * makeAccidentals / Voice。使所有测试文件无需各自手动注册。
 *
 * 原先各测试文件用 `(globalThis as ...).__songxmlXxx = _module` 散落注册，
 * 现统一由本文件 + registry.ts 接管。
 */
import '@engine/index'
// converter 的 write 注册（base.write 委托需要）也一并触发
import '@engine/converter'
