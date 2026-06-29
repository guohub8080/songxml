/**
 * 窗口化分析框架。
 *
 * 提供在乐谱上滑动窗口进行分析的功能。
 * 核心类：WindowedAnalysis，与 DiscreteAnalysis 配合使用。
 */

import isDefined from '@engine/common/isDefined'
import type { Stream } from '@engine/stream/base'
import { TimeSignature } from '@engine/meter/TimeSignature'
import type { DiscreteAnalysis } from '@engine/analysis/discrete'
import isNil from 'lodash/isNil'

/** WindowedAnalysis 异常。 */
export class WindowedAnalysisException extends Error {
  static className = 'WindowedAnalysisException'
  constructor(message: string) { super(message); this.name = 'WindowedAnalysisException' }
}

/**
 * 窗口化分析。
 *
 * 将乐谱分成最小窗口（1/4 拍），然后按指定窗口大小滑动分析。
 */
export class WindowedAnalysis {
  static className = 'WindowedAnalysis'
  /** 分析处理器（需有 process 方法）。 */
  processor: DiscreteAnalysis
  /** 原始乐谱。 */
  private _srcStream: Stream
  /** 按最小窗口（1/4 拍）切分的乐谱。 */
  private _windowedStream: Stream

  constructor(streamObj: Stream, analysisProcessor: DiscreteAnalysis) {
    this.processor = analysisProcessor
    // 如果含 Part 级子流，展平
    const hasPartLike = streamObj.getElementsByClass('Stream' as never).length > 0
    this._srcStream = hasPartLike ? streamObj.flatten() : streamObj
    // 创建最小窗口流
    this._windowedStream = this.getMinimumWindowStream()
  }

  /**
   * 创建最小窗口流。
   * 按 1/4 拍切分为 Measure 序列。
   */
  getMinimumWindowStream(timeSignature = '1/4'): Stream {
    // 创建含 1/4 TimeSignature 的 Stream
    const meterStream = new (this._srcStream.constructor as new () => Stream)()
    meterStream.insert(0, new TimeSignature(timeSignature) as never)
    // 按 1/4 拍分小节
    const measured = this._srcStream.makeMeasures(true)
    // 注：makeMeasures 使用乐谱自身的 TimeSignature。
    // 完整版需要传入 meterStream 参数，但我们的 makeMeasures 暂不支持。
    return measured
  }

  /**
   * 执行窗口化分析。
   *
   * @param windowSize 窗口大小（最小窗口数）
   * @param windowType 'overlap'（滑动重叠）/ 'noOverlap'（不重叠）/ 'adjacentAverage'（邻接平均）
   * @returns [data, colors] 两个数组
   */
  analyze(windowSize: number, windowType: 'overlap' | 'noOverlap' | 'adjacentAverage' = 'overlap'): [unknown[], string[]] {
    const measures = this._windowedStream.getElementsByClass('Stream' as never)
    const maxWindowCount = measures.length

    let windowCount: number
    if (windowType === 'overlap') {
      windowCount = maxWindowCount - windowSize + 1
    } else if (windowType === 'noOverlap') {
      windowCount = Math.floor(maxWindowCount / windowSize) + 1
    } else {  // adjacentAverage
      windowCount = maxWindowCount
    }

    if (windowCount < 1) windowCount = 1

    const data: unknown[] = new Array(windowCount).fill(0)
    const colors: string[] = new Array(windowCount).fill('#ffffff')

    if (windowType === 'overlap') {
      for (let i = 0; i < windowCount; i++) {
        // 创建包含 windowSize 个 measure 的子流
        const current = this._srcStream.cloneEmpty()
        for (let j = i; j < Math.min(i + windowSize, maxWindowCount); j++) {
          const m = measures[j]
          if (isDefined(m)) {
            current.insert(m.offset, m as never)
          }
        }
        try {
          const result = this.processor.process(current)
          data[i] = result
          colors[i] = this.processor.getColors(result)
        } catch {
          data[i] = undefined
          colors[i] = '#ffffff'
        }
      }
    } else if (windowType === 'noOverlap') {
      let start = 0
      let i = 0
      while (start < maxWindowCount) {
        const end = Math.min(start + windowSize, maxWindowCount)
        const current = this._srcStream.cloneEmpty()
        for (let j = start; j < end; j++) {
          const m = measures[j]
          if (isDefined(m)) {
            current.insert(m.offset, m as never)
          }
        }
        try {
          const result = this.processor.process(current)
          data[i] = result
          colors[i] = this.processor.getColors(result)
        } catch {
          data[i] = undefined
          colors[i] = '#ffffff'
        }
        start += windowSize
        i++
      }
    } else {  // adjacentAverage
      for (let i = 0; i < windowCount; i++) {
        const half = Math.floor(windowSize / 2)
        const start = Math.max(0, i - half)
        const end = Math.min(maxWindowCount, i + half + 1)
        const current = this._srcStream.cloneEmpty()
        for (let j = start; j < end; j++) {
          const m = measures[j]
          if (isDefined(m)) {
            current.insert(m.offset, m as never)
          }
        }
        try {
          const result = this.processor.process(current)
          data[i] = result
          colors[i] = this.processor.getColors(result)
        } catch {
          data[i] = undefined
          colors[i] = '#ffffff'
        }
      }
    }

    return [data, colors]
  }
}
