/**
 * 调性分析。
 *
 * 使用 Krumhansl-Schmuckler 算法（音高类别分布与调性模板的相关系数）
 * 自动检测调性。 的 analysis.key.KeyAnalyzer。
 */

import { Pitch } from '@engine/pitch/Pitch'
import { Key } from '@engine/key/KeySignature'
import { Stream } from '@engine/stream/base'

// Krumhansl-Schmuckler 调性模板（大调和小调）
//  key
const MAJOR_WEIGHTS = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
]
const MINOR_WEIGHTS = [
  6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
]

const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const MINOR_NAMES = ['a', 'a#', 'b', 'c', 'c#', 'd', 'd#', 'e', 'e#', 'f', 'f#', 'g#']

// 大调主音名（index = pitchClass of tonic → name）
const MAJOR_TONICS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
// 小调主音名
const MINOR_TONICS = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b']

/**
 * 分析 Stream 的调性）。
 *
 * 使用 Krumhansl-Schmuckler 算法：
 * 1. 统计所有 pitch 的 pitchClass 分布
 * 2. 对 12 个大调 + 12 个小调的模板做相关系数计算
 * 3. 返回相关系数最高的调
 */
export function analyzeKey(stream: Stream): Key {
  // 收集所有 pitchClass
  const pcProfile = new Array(12).fill(0)
  for (const p of stream.pitches) {
    const pc = p.pitchClass
    pcProfile[pc] += 1
  }

  // 计算每个调的相关系数
  let bestCorr = -Infinity
  let bestKey: { tonic: string; mode: string } = { tonic: 'C', mode: 'major' }

  for (let i = 0; i < 12; i++) {
    // 大调
    const majorCorr = correlation(pcProfile, MAJOR_WEIGHTS, i)
    if (majorCorr > bestCorr) {
      bestCorr = majorCorr
      bestKey = { tonic: MAJOR_TONICS[i], mode: 'major' }
    }
    // 小调
    const minorCorr = correlation(pcProfile, MINOR_WEIGHTS, i)
    if (minorCorr > bestCorr) {
      bestCorr = minorCorr
      bestKey = { tonic: MINOR_TONICS[i], mode: 'minor' }
    }
  }

  // 将小写主音名转为大写 step + alter
  const tonicStep = bestKey.tonic[0].toUpperCase()
  const tonicAlter = bestKey.tonic.length > 1
    ? (bestKey.tonic[1] === '#' ? 1 : (bestKey.tonic[1] === 'b' || bestKey.tonic[1] === '-' ? -1 : 0))
    : 0
  const tonicName = tonicStep + (tonicAlter !== 0 ? (tonicAlter > 0 ? '#' : '-') : '')

  return new Key({ tonic: tonicName, mode: bestKey.mode })
}

/**
 * 计算分布与旋转模板的 Pearson 相关系数。
 */
function correlation(profile: number[], template: number[], rotation: number): number {
  const n = 12
  const rotated = new Array(n)
  for (let i = 0; i < n; i++) {
    rotated[i] = template[((i - rotation) % n + n) % n]
  }
  // Pearson r
  const meanP = profile.reduce((a, b) => a + b, 0) / n
  const meanT = rotated.reduce((a, b) => a + b, 0) / n
  let num = 0, denP = 0, denT = 0
  for (let i = 0; i < n; i++) {
    const dp = profile[i] - meanP
    const dt = rotated[i] - meanT
    num += dp * dt
    denP += dp * dp
    denT += dt * dt
  }
  const denom = Math.sqrt(denP * denT)
  return denom === 0 ? 0 : num / denom
}
