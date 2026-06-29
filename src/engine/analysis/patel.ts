/**
 * Patel 分析工具。
 *
 * Aniruddh D. Patel 的音乐节奏/旋律分析理论：
 * - {@link nPVI}：normalized pairwise variability index（归一化成对变率指数）
 * - {@link melodicIntervalVariability}：melodic interval variability（旋律音程变异性，MIV）
 */

import isDefined from '@engine/common/isDefined'
import { Stream } from '@engine/stream/base'
import { Interval } from '@engine/interval/Interval'
import isNil from 'lodash/isNil'

/**
 * 归一化成对变率指数。
 *
 * 度量相邻元素 quarterLength 的归一化变异。常用于论证不同民族音乐主题的节奏差异。
 *
 * 算法：对每个相邻元素对 (prevQL, thisQL)，若均 > 0，累加
 * `|thisQL - prevQL| / ((thisQL + prevQL) / 2)`，最后 `× 100 / (元素数 - 1)`。
 *
 *  doctest：
 * ```
 * nPVI(parse('C4 D E F G').notesAndRests)     // 0.0（全部等长）
 * nPVI(parse('C4 D8 C4 D8 C4').notesAndRests) // 66.666...
 * ```
 *
 * @param streamForAnalysis 待分析的 Stream（建议先过滤为 notesAndRests）
 */
export function nPVI(streamForAnalysis: Stream): number {
  const s = streamForAnalysis
  const elements = s.elements
  const totalElements = elements.length
  if (totalElements < 2) return 0
  let summation = 0
  let prevQL = (elements[0] as { quarterLength: number }).quarterLength
  for (let i = 1; i < totalElements; i++) {
    const thisQL = (elements[i] as { quarterLength: number }).quarterLength
    if (thisQL > 0 && prevQL > 0) {
      summation += Math.abs(thisQL - prevQL) / ((thisQL + prevQL) / 2.0)
    }
    prevQL = thisQL
  }
  return (summation * 100) / (totalElements - 1)
}

/**
 * 计算数组的标准差（样本标准差
 */
function stdev(values: number[]): number {
  if (values.length < 2) return 0
  const m = values.reduce((a, b) => a + b, 0) / values.length
  const variance = values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1)
  return Math.sqrt(variance)
}

/**
 * 旋律音程变异性。
 *
 * 定义为连续元素之间音程大小（半音数）的变异系数（标准差/均值）× 100
 * （Patel, "Music, Language, and the Brain" p.223）。
 *
 * 依赖 Stream.melodicIntervals。当前 melodicIntervals 为分析功能的存根
 * 返回空数组时会抛出 ValueError（与 一致）。
 *
 * @param streamForAnalysis 待分析的 Stream
 * @throws Error 音程数 < 2（即音符数 < 3）时
 */
export function melodicIntervalVariability(streamForAnalysis: Stream): number {
  const s = streamForAnalysis
  // melodicIntervals 当前为存根；若已实现则用之，否则手动计算连续音符音程
  const intervalStream = s.melodicIntervals() as Interval[]
  if (isDefined(intervalStream) && intervalStream.length > 0) {
    if (intervalStream.length < 2) {
      throw new Error('need at least three notes to have a std-deviation of intervals (and thus a MIV)')
    }
    const semitoneList = intervalStream.map(myInt => Math.abs(myInt.semitones))
    const m = semitoneList.reduce((a, b) => a + b, 0) / semitoneList.length
    if (m === 0) return 0
    return 100 * (stdev(semitoneList) / m)
  }
  // 回退：手动从 notes 计算连续音程
  const notes = s.notes
  if (notes.length < 3) {
    throw new Error('need at least three notes to have a std-deviation of intervals (and thus a MIV)')
  }
  const semitoneList: number[] = []
  for (let i = 1; i < notes.length; i++) {
    const prev = (notes[i - 1] as unknown as { pitch: { ps: number } }).pitch
    const curr = (notes[i] as unknown as { pitch: { ps: number } }).pitch
    semitoneList.push(Math.abs(Math.round(curr.ps - prev.ps)))
  }
  const m = semitoneList.reduce((a, b) => a + b, 0) / semitoneList.length
  if (m === 0) return 0
  return 100 * (stdev(semitoneList) / m)
}
