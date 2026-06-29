/**
 * 离散分析框架。
 *
 * 包含：
 * - DiscreteAnalysis：基类
 * - KeyWeightKeyAnalysis：调性分析基类
 * - KrumhanslSchmuckler：Krumhansl-Schmuckler 调性检测
 * - AardenEssen：Aarden-Essen 权重
 * - SimpleWeights：简单权重
 * - Ambitus：音域分析
 */

import type { Stream } from '@engine/stream/base'
import type { KeySignature } from '@engine/key/KeySignature'
import { Key } from '@engine/key/KeySignature'
import { Note } from '@engine/note/Note'
import { Chord } from '@engine/chord/Chord'
import { Fraction } from '@engine/common/Fraction'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/** OffsetQL → number（统计分析边界，profile 是数值直方图）。 */
function qlToNumber(v: number | Fraction): number {
  return v instanceof Fraction ? v.toNumber() : v
}

/** DiscreteAnalysis 异常。 */
export class DiscreteAnalysisException extends Error {
  static className = 'DiscreteAnalysisException'
  constructor(message: string) { super(message); this.name = 'DiscreteAnalysisException' }
}

/**
 * 离散分析基类。
 *
 * 每个分析方法返回一个离散数值结果和一个颜色。
 */
export abstract class DiscreteAnalysis {
  static className = 'DiscreteAnalysis'
  name = ''
  identifiers: string[] = []
  protected _referenceStream: Stream | undefined
  solutionsFound: Array<{ solution: unknown; color: string }> = []
  alternativeSolutions: unknown[] = []

  constructor(referenceStream?: Stream) {
    this._referenceStream = referenceStream
  }

  /** RGB → Hex 颜色转换。 */
  protected rgbToHex(rgb: [number, number, number]): string {
    const [r, g, b] = [Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2])]
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
  }

  /** 清除已找到的解。 */
  clearSolutionsFound(): void {
    this.solutionsFound = []
    this.alternativeSolutions = []
  }

  /** 处理整个 Stream。 */
  abstract process(sStream: Stream): unknown

  /** 获取单个 subStream 的解。 */
  abstract getSolution(subStream: Stream): unknown

  /** 解的字符串表示。 */
  solutionString(solution: unknown): string {
    return String(solution)
  }

  /** 获取解的颜色。 */
  getColors(solution: unknown): string {
    return '#ffffff'
  }
}

/**
 * Pearson 相关系数计算。
 */
function pearsonCorrelation(a: number[], b: number[]): number {
  const n = a.length
  if (n !== b.length || n === 0) return 0
  const sumA = a.reduce((s, x) => s + x, 0)
  const sumB = b.reduce((s, x) => s + x, 0)
  const meanA = sumA / n
  const meanB = sumB / n
  let num = 0
  let denA = 0
  let denB = 0
  for (let i = 0; i < n; i++) {
    num += (a[i] - meanA) * (b[i] - meanB)
    denA += (a[i] - meanA) ** 2
    denB += (b[i] - meanB) ** 2
  }
  const den = Math.sqrt(denA * denB)
  return den === 0 ? 0 : num / den
}

/**
 * 调性权重分析基类。
 *
 * 使用 pitch-class profile 与调性权重做相关分析。
 */
export abstract class KeyWeightKeyAnalysis extends DiscreteAnalysis {
  static className = 'KeyWeightKeyAnalysis'
  /** 获取权重（子类覆盖）。 */
  abstract getWeights(weightType: 'major' | 'minor'): number[]

  /**
   * 从 Stream 提取 pitch-class profile。
   */
  getPitchClassDistribution(stream: Stream): number[] {
    const profile = new Array(12).fill(0)
    const notes = [...stream.recurse()].filter(e =>
      e.classes.includes('Note') || e.classes.includes('Chord'),
    ) as Array<Note | Chord>
    for (const n of notes) {
      if (n instanceof Note) {
        const pc = n.pitch.pitchClass
        profile[pc] += n.duration ? qlToNumber(n.quarterLength) : 1
      } else if (n instanceof Chord) {
        for (const p of n.pitches) {
          profile[p.pitchClass] += qlToNumber(n.quarterLength)
        }
      }
    }
    return profile
  }

  /**
   * 获取解：最相关的调性。
   *
   * @param subStream 要分析的 Stream
   * @returns { key, correlation, alternateKey, alternateCorrelation }
   */
  getSolution(subStream: Stream): {
    key: Key
    correlation: number
    alternateKey: Key | undefined
    alternateCorrelation: number
  } {
    const profile = this.getPitchClassDistribution(subStream)
    const majorWeights = this.getWeights('major')
    const minorWeights = this.getWeights('minor')

    let bestKey: Key | undefined
    let bestCorr = -Infinity
    let bestAlt: Key | undefined
    let bestAltCorr = -Infinity
    // pitchClass → step + alter 映射
    const PC_INFO: Array<{ step: string; alter: number }> = [
      { step: 'C', alter: 0 },   { step: 'C', alter: 1 },   { step: 'D', alter: 0 },
      { step: 'E', alter: -1 },  { step: 'E', alter: 0 },   { step: 'F', alter: 0 },
      { step: 'F', alter: 1 },   { step: 'G', alter: 0 },   { step: 'A', alter: -1 },
      { step: 'A', alter: 0 },   { step: 'B', alter: -1 },  { step: 'B', alter: 0 },
    ]

    for (let i = 0; i < 12; i++) {
      // 轮转 profile 对齐权重
      const rotated = profile.map((_, j) => profile[(j - i + 12) % 12])
      const majorCorr = pearsonCorrelation(rotated, majorWeights)
      const minorCorr = pearsonCorrelation(rotated, minorWeights)

      const { step, alter } = PC_INFO[i]
      if (majorCorr > bestCorr) {
        bestAlt = bestKey
        bestAltCorr = bestCorr
        bestKey = new Key({ tonic: step, alter, mode: 'major' })
        bestCorr = majorCorr
      } else if (majorCorr > bestAltCorr) {
        bestAlt = new Key({ tonic: step, alter, mode: 'major' })
        bestAltCorr = majorCorr
      }
      if (minorCorr > bestCorr) {
        bestAlt = bestKey
        bestAltCorr = bestCorr
        bestKey = new Key({ tonic: step, alter, mode: 'minor' })
        bestCorr = minorCorr
      } else if (minorCorr > bestAltCorr) {
        bestAlt = new Key({ tonic: step, alter, mode: 'minor' })
        bestAltCorr = minorCorr
      }
    }

    return {
      key: defaultTo(bestKey, new Key({ tonic: 'C', mode: 'major' })),
      correlation: bestCorr,
      alternateKey: bestAlt,
      alternateCorrelation: bestAltCorr,
    }
  }

  /**
   * 处理整个 Stream。
   */
  process(sStream: Stream): {
    key: Key
    correlation: number
    alternateKey: Key | undefined
    alternateCorrelation: number
  } {
    return this.getSolution(sStream)
  }
}

/**
 * Krumhansl-Schmuckler/Kessler 调性检测。
 *
 * 权重来自 https://extras.humdrum.org/man/keycor/
 */
export class KrumhanslSchmuckler extends KeyWeightKeyAnalysis {
  static className = 'KrumhanslSchmuckler'
  name = 'Krumhansl Schmuckler/Kessler Key Analysis'
  identifiers = ['krumhansl', 'schmuckler', 'kessler']

  getWeights(weightType: 'major' | 'minor'): number[] {
    if (weightType === 'major') {
      return [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
    } else {
      return [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
    }
  }
}

/** KrumhanslKessler = KrumhanslSchmuckler 的别名。 */
export const KrumhanslKessler = KrumhanslSchmuckler

/**
 * Aarden-Essen 权重调性检测。
 */
export class AardenEssen extends KeyWeightKeyAnalysis {
  static className = 'AardenEssen'
  name = 'Aarden Essen Key Analysis'
  identifiers = ['aarden', 'essen', 'key']

  getWeights(weightType: 'major' | 'minor'): number[] {
    if (weightType === 'major') {
      return [17.7661, 0.145624, 14.9265, 0.160186, 19.8049, 11.3587, 0.291248, 22.062, 0.145624, 8.15494, 0.232998, 4.95122]
    } else {
      return [18.2648, 0.737619, 14.0499, 16.8599, 0.702494, 14.4362, 0.702494, 18.6161, 4.56621, 1.93186, 7.37619, 1.75623]
    }
  }
}

/**
 * SimpleWeights 简单权重。
 */
export class SimpleWeights extends KeyWeightKeyAnalysis {
  static className = 'SimpleWeights'
  name = 'Simple Weight Key Analysis'
  identifiers = ['simple', 'weight']

  getWeights(weightType: 'major' | 'minor'): number[] {
    if (weightType === 'major') {
      return [2, 0, 1, 0, 1, 1, 0, 2, 0, 1, 0, 1]
    } else {
      return [2, 0, 1, 1, 0, 1, 0, 2, 1, 0, 1, 0]
    }
  }
}

/**
 * 音域分析。
 *
 * 计算 Stream 的音高范围（最低音 → 最高音）。
 */
export class Ambitus extends DiscreteAnalysis {
  static className = 'Ambitus'
  name = 'Ambitus'
  identifiers = ['ambitus']

  /**
   * 获取 Stream 中所有音高的最低和最高 pitchClass。
   * @returns [minPitch, maxPitch] 或 undefined（无音高时）
   */
  getSolution(subStream: Stream): [number, number] | undefined {
    const notes = [...subStream.recurse()].filter(e =>
      e.classes.includes('Note') || e.classes.includes('Chord'),
    ) as Array<Note | Chord>
    if (notes.length === 0) return undefined

    let minMidi = Infinity
    let maxMidi = -Infinity
    for (const n of notes) {
      if (n instanceof Note) {
        const midi = n.pitch.midi
        if (midi < minMidi) minMidi = midi
        if (midi > maxMidi) maxMidi = midi
      } else if (n instanceof Chord) {
        for (const p of n.pitches) {
          if (p.midi < minMidi) minMidi = p.midi
          if (p.midi > maxMidi) maxMidi = p.midi
        }
      }
    }
    if (minMidi === Infinity || maxMidi === -Infinity) return undefined
    return [minMidi, maxMidi]
  }

  /**
   * 处理整个 Stream。
   */
  process(sStream: Stream): [number, number] | undefined {
    return this.getSolution(sStream)
  }

  /**
   * 音域的字符串表示。
   */
  solutionString(solution: [number, number] | undefined): string {
    if (isNil(solution)) return 'Unknown'
    const [min, max] = solution
    const semitones = max - min
    return `${semitones} semitones`
  }
}
