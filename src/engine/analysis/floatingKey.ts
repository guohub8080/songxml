/**
 * 浮动调性分析。
 *
 * FloatingKey 分析器：用固定大小的滑动窗口在小节级别近似给出乐谱中任意位置的调性
 * 平滑强调非和弦音等的小节。
 *
 * 依赖：Stream 的 measure 切片与调性分析（analyzeKey）。当前 analyzeKey 返回单一最佳
 * 调性（不含 alternateInterpretations 的相关系数），因此 smoothInterpretationByMeasure
 * 简化为基于窗口内主调性的多数投票。
 */

import isDefined from '@engine/common/isDefined'
import { Stream } from '@engine/stream/base'
import { Key } from '@engine/key/KeySignature'
import { analyzeKey } from '@engine/analysis/keyAnalysis'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/** FloatingKey 异常。 */
export class FloatingKeyException extends Error {
  static className = 'FloatingKeyException'
  constructor(message: string) { super(message); this.name = 'FloatingKeyException' }
}

/**
 * 权重除法算法。
 * 把相关系数除以 (|距离| + 1)，距离越近权重越大。
 *
 * ```
 * divide(4.0, -1)  // 2.0
 * ```
 */
export function divide(coefficient: number, distance: number): number {
  return coefficient / (Math.abs(distance) + 1)
}

/**
 * 浮动调性分析器。
 *
 * `windowSize`（默认 4）决定决策时观察多少个小节
 * `weightAlgorithm`（默认 divide）决定按距离缩放小节权重。
 */
export class KeyAnalyzer {
  static className = 'KeyAnalyzer'
  /** 待分析的 Stream（Part 或 Score）。 */
  stream: Stream
  /** 窗口大小（每侧观察多少小节，默认 4）。 */
  windowSize = 4
  /** 各小节的原始调性分析结果。 */
  rawKeyByMeasure: (Key | undefined)[] = []
  /** 小节总数。 */
  numMeasures: number
  /** 权重算法（默认 divide）。 */
  weightAlgorithm: (coefficient: number, distance: number) => number = divide

  constructor(s: Stream | undefined) {
    if (isNil(s)) throw new FloatingKeyException('Need a Stream to initialize')
    this.stream = s
    // 取 measure 数量
    const measures = (s as unknown as {
      getElementsByClass: (c: string) => { stream: () => { length: number } }
    }).getElementsByClass('Measure').stream()
    this.numMeasures = measures.length
    if (this.numMeasures === 0) {
      throw new FloatingKeyException('Stream must have Measures inside it')
    }
  }

  /**
   * 执行分析：先取各小节原始调性，再平滑。
   *
   */
  run(): Key[] {
    this.getRawKeyByMeasure()
    return this.smoothInterpretationByMeasure()
  }

  /**
   * 获取各小节的原始调性。
   * 空小节（无音符）返回 undefined。
   */
  getRawKeyByMeasure(): (Key | undefined)[] {
    const keyByMeasure: (Key | undefined)[] = []
    const measures = (this.stream as unknown as {
      getElementsByClass: (c: string) => { stream: () => unknown[] }
    }).getElementsByClass('Measure').stream()
    for (let i = 0; i < this.numMeasures; i++) {
      const m = measures[i] as unknown as Stream
      if (isNil(m)) {
        keyByMeasure.push(undefined)
        continue
      }
      const notes = (m as unknown as { notes: unknown[] }).notes
      if (notes.length === 0) {
        keyByMeasure.push(undefined)
      } else {
        keyByMeasure.push(analyzeKey(m))
      }
    }
    this.rawKeyByMeasure = keyByMeasure
    return keyByMeasure
  }

  /**
   * 按窗口平滑各小节的调性。
   *
   * 简化：基于窗口内的原始调性多数投票（TS analyzeKey 不提供相关系数）。
   */
  smoothInterpretationByMeasure(): Key[] {
    const smoothed: Key[] = []
    for (let i = 0; i < this.numMeasures; i++) {
      const votes = new Map<string, number>()
      for (let j = -this.windowSize; j <= this.windowSize; j++) {
        const mNum = i + j
        if (mNum < 0 || mNum >= this.numMeasures) continue
        const mk = this.rawKeyByMeasure[mNum]
        if (isNil(mk)) continue
        const name = (mk as unknown as { tonic: string; mode: string })
        const key2 = `${name.tonic}:${name.mode}`
        const weight = j === 0 ? 1.0 : this.weightAlgorithm(1.0, j)
        votes.set(key2, defaultTo(votes.get(key2), 0) + weight)
      }
      // 选权重最大的调性，回退到本小节原始调性
      let bestName: string | undefined
      let bestWeight = -1
      for (const [name, weight] of votes) {
        if (weight > bestWeight) {
          bestWeight = weight
          bestName = name
        }
      }
      if (isDefined(bestName)) {
        const [tonic, mode] = bestName.split(':')
        smoothed.push(new Key({ tonic, mode: mode as 'major' | 'minor' }))
      } else if (isDefined(this.rawKeyByMeasure[i])) {
        smoothed.push(this.rawKeyByMeasure[i] as Key)
      }
    }
    return smoothed
  }
}
