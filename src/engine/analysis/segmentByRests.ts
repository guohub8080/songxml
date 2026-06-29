/**
 * 按休止符分段。
 *
 * 将 Part 按 Rests 和 Clefs 切分为连续旋律段（segments）
 * 或返回相邻音符间的音程列表。
 *
 * :
 * - Segmenter.getSegmentsList：按 Rest/Clef 分段
 * - Segmenter.getIntervalList：相邻 Note 间的 Interval
 */

import isDefined from '@engine/common/isDefined'
import type { SongXmlObject } from '@engine/base'
import type { Stream } from '@engine/stream/base'
import { Interval } from '@engine/interval/Interval'
import isNil from 'lodash/isNil'

/**
 * 分段器。
 */
export class Segmenter {
  static className = 'Segmenter'
  /**
   * 按 Rest 和 Clef 将 Part 切分为连续旋律段
   * 。
   *
   *
   *     → [[C], [D, E], [F]]
   *
   * @param workOrPart 要切分的 Stream
   * @param removeEmptyLists 是否移除空段（默认 true）
   * @returns Note 列表的列表
   */
  static getSegmentsList(
    workOrPart: Stream,
    removeEmptyLists = true,
  ): SongXmlObject[][] {
    const segments: SongXmlObject[][] = []
    let thisSegment: SongXmlObject[] = []

    // recurse 获取所有 Note/Rest/Clef
    const elements = [...workOrPart.recurse()].filter(e =>
      e.classes.includes('Note') ||
      e.classes.includes('Rest') ||
      e.classes.includes('Clef'),
    )

    for (let i = 0; i < elements.length; i++) {
      const n = elements[i]
      if (n.classes.includes('Note')) {
        thisSegment.push(n)
        // 最后一段
        if (i === elements.length - 1) {
          segments.push(thisSegment)
        }
      }
      if (n.classes.includes('Rest') || n.classes.includes('Clef')) {
        segments.push(thisSegment)
        thisSegment = []
        continue
      }
    }

    // 移除空段
    if (removeEmptyLists) {
      for (let i = segments.length - 1; i >= 0; i--) {
        if (segments[i].length === 0) {
          segments.splice(i, 1)
        }
      }
    }

    return segments
  }

  /**
   * 返回相邻 Note 之间的音程列表
   * 。
   *
   *
   *
   * @param workOrPart 要分析的 Stream
   * @returns Interval 列表
   */
  static getIntervalList(workOrPart: Stream): Interval[] {
    const intervalList: Interval[] = []

    const elements = [...workOrPart.recurse()].filter(e =>
      e.classes.includes('Note') ||
      e.classes.includes('Rest') ||
      e.classes.includes('Clef'),
    )

    for (let i = 0; i < elements.length - 1; i++) {
      const n1 = elements[i]
      // 跳过 Rest/Clef
      if (n1.classes.includes('Rest') || n1.classes.includes('Clef')) continue
      const n2 = elements[i + 1]
      // 跳过 Rest/Clef
      if (n2.classes.includes('Rest') || n2.classes.includes('Clef')) continue

      // 创建 Interval）
      const pitch1 = (n1 as unknown as { pitch: { nameWithOctave: string } }).pitch
      const pitch2 = (n2 as unknown as { pitch: { nameWithOctave: string } }).pitch
      if (isDefined(pitch1) && isDefined(pitch2)) {
        try {
          const interval = new Interval(pitch1.nameWithOctave, pitch2.nameWithOctave)
          intervalList.push(interval)
        } catch {
          // 忽略无法创建 Interval 的情况
        }
      }
    }

    return intervalList
  }
}
