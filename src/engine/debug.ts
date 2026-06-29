/**
 * 调试日志工具。
 *
 * 用法：
 *   import { SongXmlDebug } from '@engine/debug'
 *   SongXmlDebug('makeBeams', 'group:', notes)   // __SONGXML_DEBUG__=true 时输出
 *
 * 构建：
 *   正常构建（__SONGXML_DEBUG__ = false，SongXmlDebug 为空操作，tree-shaken）
 *   调试构建（__SONGXML_DEBUG__ = true，输出到 stderr）
 */

declare const __SONGXML_DEBUG__: boolean

/** 条件日志：仅 __SONGXML_DEBUG__ 为 true 时输出到 stdout。 */
export function SongXmlDebug(tag: string, ...args: unknown[]): void {
  if (__SONGXML_DEBUG__) {
    // eslint-disable-next-line no-console
    console.log(`[${tag}]`, ...args)
  }
}
