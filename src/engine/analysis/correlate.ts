/**
 * 流相关性分析。
 *
 * 查找 Stream 中两类对象之间的时间重叠关系。
 * 核心类：ActivityMatch（音符-力度等的相关性分析）。
 */

import type { Stream } from '@engine/stream/base'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { Dynamic } from '@engine/dynamics/Dynamic'
import { fracAdd, fracLessOrEqual } from '@engine/common/numberTools'
import defaultTo from 'lodash/defaultTo'

/** Correlate 异常。 */
export class CorrelateException extends Error {
  static className = 'CorrelateException'
  constructor(message: string) { super(message); this.name = 'CorrelateException' }
}

/**
 * 活动匹配分析。
 *
 * 查找一种对象在另一种对象活动时是否也活跃。
 * 例如：每个音符响起时的力度是什么。
 */
export class ActivityMatch {
  static className = 'ActivityMatch'
  streamObj: Stream
  data: Array<{ src: Note | Chord; dst: unknown[] }> | undefined

  constructor(streamObj: Stream) {
    if (!streamObj.isStream) {
      throw new CorrelateException('non-stream provided as argument')
    }
    this.streamObj = streamObj
  }

  /**
   * 执行分析，查找 src 类型和 dst 类型的重叠。
   *
   * @param srcClassName 源类名（默认 'Note'/'Chord'）
   * @param dstClassName 目标类名（默认 'Dynamic'）
   * @returns Array of { src, dst: [...] }
   */
  findActive(
    srcClassName: string[] = ['Note', 'Chord'],
    dstClassName: string = 'Dynamic',
  ): Array<{ src: Note | Chord; dst: unknown[] }> {
    const post: Array<{ src: Note | Chord; dst: unknown[] }> = []

    // 展平 stream 并获取所有 src 元素
    const flat = this.streamObj.flatten()
    const srcElements = flat.getElementsByClassName('Note')
      .filter(e => srcClassName.includes('Note')) as Array<Note | Chord>
    const srcChords = flat.getElementsByClassName('Chord')
    const allSrc = [...srcElements, ...srcChords] as Array<Note | Chord>

    for (const el of allSrc) {
      post.push({ src: el, dst: [] })
    }

    // 获取所有 dst 元素
    const dstElements = flat.getElementsByClassName(dstClassName)

    for (const dstEl of dstElements) {
      const dstStart = dstEl.offset
      const dstEnd = fracAdd(dstStart, dstEl.quarterLength)

      for (const entry of post) {
        // 检查 src 元素是否在 dst 元素的时间范围内
        if (fracLessOrEqual(dstStart, entry.src.offset) && fracLessOrEqual(entry.src.offset, dstEnd)) {
          entry.dst.push(dstEl)
        }
      }
    }

    this.data = post
    return post
  }

  /**
   * 音高→力度相关性分析。
   *
   * @returns Array of { pitch, dynamic } 数据点
   */
  pitchToDynamic(): Array<{ pitch: string; dynamic: string }> {
    const data = this.findActive()
    const result: Array<{ pitch: string; dynamic: string }> = []

    for (const entry of data) {
      if (entry.dst.length === 0) continue
      const pitchName = entry.src instanceof Note
        ? entry.src.pitch.nameWithOctave
        : defaultTo(entry.src.pitches[0]?.nameWithOctave, '')
      for (const dyn of entry.dst) {
        const dynValue = defaultTo((dyn as { value?: string }).value, '')
        result.push({ pitch: pitchName, dynamic: dynValue })
      }
    }

    if (result.length === 0) {
      throw new CorrelateException('cannot create correlation: no matching objects found')
    }

    return result
  }
}
