/**
 * 罗马数字和弦标记。
 *
 * 构造：`new RomanNumeral('V7', key)` — 在指定调性中构建和弦。
 * 核心属性：figure, root, quality, scaleDegree, pitches, inversion。
 */

import { Pitch } from '@engine/pitch/Pitch'
import { Chord } from '@engine/chord/Chord'
import type { Key } from '@engine/key/KeySignature'
import defaultTo from 'lodash/defaultTo'

// 音阶度数 → 罗马数字
const DEGREE_TO_ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const ROMAN_TO_DEGREE: Record<string, number> = {
  I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7,
  i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7,
}

/** 大调/小调各音阶度数的三和弦品质（自然音阶上的三和弦） */
const MAJOR_TRIAD_QUALITIES = ['major', 'minor', 'minor', 'major', 'major', 'minor', 'diminished']
const MINOR_TRIAD_QUALITIES = ['minor', 'diminished', 'major', 'minor', 'minor', 'major', 'major']

/**
 * 罗马数字和弦标记。
 *
 * `new RomanNumeral('V7', key)` → G-B-D-F in C major
 * `new RomanNumeral('vi', key)` → A-C-E in C major
 */
export class RomanNumeral extends Chord {
  static className = 'RomanNumeral'
  /** 罗马数字标记（如 'V7', 'vi', 'ii6'） */
  readonly figure: string
  /** 音阶度数（1-7） */
  readonly scaleDegree: number
  /** 所属调性 */
  readonly key: Key

  constructor(figure: string, key: Key) {
    const { degree, isMajor, inversion, seventh, isDiminished, isAugmented, frontAlter } = parseRomanFigure(figure)
    let rootPitch = getScaleDegreePitch(degree, key)
    // 前置变音记号（b/#）调整根音
    if (frontAlter !== 0) {
      rootPitch = new Pitch({ step: rootPitch.step, octave: rootPitch.octave, alter: defaultTo(rootPitch.alter, 0) + frontAlter })
    }
    const naturalQuality = getNaturalQuality(degree, key)
    const pitches = buildChordPitches(rootPitch, degree, key, figure, naturalQuality, seventh, inversion)

    // 应用转位：第一转位 = 把根音提高八度（E-G-C → E-G-C5, bass=E）
    // 第二转位 = 把根音和三音都提高八度
    const orderedPitches = pitches.map((p, i) => {
      if (inversion > 0 && i < inversion) return raiseOctave(p)
      return p
    })

    super(orderedPitches.map(p => p.nameWithOctave), { duration: 1 })
    this.figure = figure
    this.scaleDegree = degree
    this.key = key
  }
}

/**
 * 解析罗马数字标记（如 'V7', 'vi', 'ii°6', 'V65'）。
 */
function parseRomanFigure(figure: string): {
  degree: number
  isMajor: boolean
  inversion: number
  seventh: boolean
  isDiminished: boolean
  isAugmented: boolean
  frontAlter: number
} {
  // 匹配：可选前置 b/# + 罗马数字 + 可选的 °/+/7/6/65/43/42 等
  const match = figure.match(/^([b#]?)([IViv]+)(°|o|\+)?(7|65|43|42|6|64|63|61)?$/)
  if (!match) throw new Error(`Cannot parse roman figure: ${figure}`)
  const [, frontAcc, romanPart, modifier, suffix] = match
  const degree = defaultTo(ROMAN_TO_DEGREE[romanPart.toUpperCase()], 1)
  const isMajor = romanPart === romanPart.toUpperCase()
  const isDiminished = modifier === '°' || modifier === 'o'
  const isAugmented = modifier === '+'
  const seventh = suffix === '7' || suffix === '65' || suffix === '43' || suffix === '42'
  // 前置变音记号：b = -1, # = +1
  const frontAlter = frontAcc === 'b' ? -1 : (frontAcc === '#' ? 1 : 0)
  // 转位判定
  let inversion = 0
  if (suffix === '6') inversion = 1
  else if (suffix === '64') inversion = 2
  else if (suffix === '65') inversion = 1
  else if (suffix === '43') inversion = 2
  else if (suffix === '42') inversion = 3
  return { degree, isMajor, inversion, seventh, isDiminished, isAugmented, frontAlter }
}

/**
 * 获取某音阶度数的根音 Pitch。
 */
function getScaleDegreePitch(degree: number, key: Key): Pitch {
  // 获取调式音阶
  const stepNames = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
  const tonic = key.tonic
  const tonicStep = stepNames.indexOf(tonic[0].toUpperCase())
  const tonicAlter = tonic.length > 1 ? (tonic[1] === '#' ? 1 : (tonic[1] === '-' ? -1 : 0)) : 0

  // 音阶模式
  const isMinor = key.mode === 'minor' || key.mode === 'aeolian'
  const pattern = isMinor ? [2, 1, 2, 2, 1, 2, 2] : [2, 2, 1, 2, 2, 2, 1]

  // 累计半音到目标度数
  let semis = 0
  for (let i = 0; i < degree - 1; i++) semis += pattern[i]

  const tonicPitch = new Pitch({ step: tonic[0].toUpperCase(), octave: 4, alter: tonicAlter })
  const targetPs = tonicPitch.ps + semis

  // 找 step
  const targetStepIdx = (tonicStep + degree - 1) % 7
  const octAdj = Math.floor((tonicStep + degree - 1) / 7)
  const stepName = stepNames[targetStepIdx]
  const natPs = new Pitch({ step: stepName, octave: 4 + octAdj, alter: 0 }).ps
  const alter = targetPs - natPs
  return new Pitch({ step: stepName, octave: 4 + octAdj, alter })
}

/**
 * 获取自然音阶上某度数的和弦品质。
 */
function getNaturalQuality(degree: number, key: Key): 'major' | 'minor' | 'diminished' | 'augmented' {
  const isMinor = key.mode === 'minor' || key.mode === 'aeolian'
  const qualities = isMinor ? MINOR_TRIAD_QUALITIES : MAJOR_TRIAD_QUALITIES
  return qualities[degree - 1] as 'major' | 'minor' | 'diminished' | 'augmented'
}

/**
 * 构建和弦的所有 Pitch（根音、三音、五音、七音 + 转位）。
 */
function buildChordPitches(
  root: Pitch,
  degree: number,
  key: Key,
  figure: string,
  naturalQuality: string,
  seventh: boolean,
  inversion: number,
): Pitch[] {
  // 基于自然音阶的三度叠置
  // 根音 = degree, 三音 = degree+2, 五音 = degree+4, 七音 = degree+6
  const intervals = seventh ? [0, 2, 4, 6] : [0, 2, 4]
  const pitches: Pitch[] = []
  for (const interval of intervals) {
    const targetDegree = ((degree - 1 + interval) % 7) + 1
    pitches.push(getScaleDegreePitch(targetDegree, key))
  }
  // 如果 figure 指定了 °/+/m/M 等，需要调整半音
  const parsed = parseRomanFigure(figure)
  // 大写罗马 = 大三和弦（或保持自然品质），小写 = 小三和弦
  // ° = 减，+ = 增
  if (parsed.isDiminished) {
    // 减五音：降五音
    pitches[2] = lowerPitch(pitches[2])
    // 减三和弦还需要降三音（如果自然是大三）
    if (naturalQuality === 'major') {
      pitches[1] = lowerPitch(pitches[1])
    }
  } else if (parsed.isAugmented) {
    // 增五音：升五音
    pitches[2] = raisePitch(pitches[2])
  }
  // 处理大写/小写对自然品质的修正
  if (parsed.isMajor && naturalQuality === 'minor' && !parsed.isDiminished && !parsed.isAugmented) {
    // 大写罗马在自然小调上 → 升三音（和声小调的 V/I/IV）
    pitches[1] = raisePitch(pitches[1])
  }
  return pitches
}

function lowerPitch(p: Pitch): Pitch {
  return new Pitch({ step: p.step, octave: defaultTo(p.octave, 4), alter: defaultTo(p.alter, 0) - 1 })
}

function raisePitch(p: Pitch): Pitch {
  return new Pitch({ step: p.step, octave: defaultTo(p.octave, 4), alter: defaultTo(p.alter, 0) + 1 })
}

function raiseOctave(p: Pitch): Pitch {
  return new Pitch({ step: p.step, octave: defaultTo(p.octave, 4) + 1, alter: p.alter })
}
