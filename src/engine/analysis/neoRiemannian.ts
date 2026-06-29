/**
 * Neo-Riemannian 和弦变换。
 *
 * L = Leading-tone exchange（导音交换）
 * P = Parallel（平行/同名异模式）
 * R = Relative（关系大小调）
 */

import isDefined from '@engine/common/isDefined'
import { Chord } from '@engine/chord/Chord'
import { Pitch } from '@engine/pitch/Pitch'
import isNil from 'lodash/isNil'

/** Neo-Riemannian 异常。 */
export class LRPException extends Error {
  static className = 'LRPException'
  constructor(message: string) { super(message); this.name = 'LRPException' }
}

/**
 * 检查 pitchClass set 是否匹配某个循环 interval pattern。
 * pattern 是逗号分隔的 interval 字符串（如 "4,3,5"）。
 * 检查所有轮转是否匹配。
 */
function matchesCyclicPattern(sorted3: number[], pattern: string): boolean {
  const intervals = [
    (sorted3[1] - sorted3[0] + 12) % 12,
    (sorted3[2] - sorted3[1] + 12) % 12,
    (sorted3[0] - sorted3[2] + 12) % 12,
  ]
  // 检查所有轮转
  for (let i = 0; i < 3; i++) {
    const rotated = [intervals[i], intervals[(i + 1) % 3], intervals[(i + 2) % 3]].join(',')
    if (rotated === pattern) return true
  }
  return false
}

/**
 * 判断和弦的音高集合是否为大三和弦。
 * Major triad cyclic pattern: 4,3,5
 */
function isMajorTriadSet(pcs: number[]): boolean {
  const sorted = [...new Set(pcs)].sort((a, b) => a - b)
  if (sorted.length !== 3) return false
  return matchesCyclicPattern(sorted, '4,3,5')
}

/**
 * 判断和弦的音高集合是否为小三和弦。
 * Minor triad cyclic pattern: 3,4,5
 */
function isMinorTriadSet(pcs: number[]): boolean {
  const sorted = [...new Set(pcs)].sort((a, b) => a - b)
  if (sorted.length !== 3) return false
  return matchesCyclicPattern(sorted, '3,4,5')
}

function getPCs(c: Chord): number[] {
  return c.pitches.map(p => p.pitchClass)
}

/** 找根音的 pitchClass（三和弦中满足 root→third=M3/m3, root→fifth=P5 的音） */
function findRootPC(pcs: number[], thirdInterval: number): number {
  for (const pc of pcs) {
    const hasThird = pcs.some(q => (q - pc + 12) % 12 === thirdInterval)
    const hasFifth = pcs.some(q => (q - pc + 12) % 12 === 7)
    if (hasThird && hasFifth) return pc
  }
  return Math.min(...pcs)
}

/**
 * 单音变换：转置指定 pitchClass 的音。
 */
function singlePitchTransform(c: Chord, transposeSemitones: number, matchingPC: number): Chord {
  const pitchNames: string[] = []
  for (const p of c.pitches) {
    if ((p.pitchClass + 12) % 12 === matchingPC) {
      const newP = new Pitch('C4')
      newP.midi = p.midi + transposeSemitones
      pitchNames.push(newP.nameWithOctave)
    } else {
      pitchNames.push(p.nameWithOctave)
    }
  }
  return new Chord(pitchNames)
}

/**
 * L 变换。
 * Major triad：根音降 m2（-1 semitone）
 * Minor triad：五音升 m2（+1 semitone）
 */
export function L(c: Chord, raiseException = true): Chord {
  const pcs = getPCs(c)
  if (isMajorTriadSet(pcs)) {
    const rootPC = findRootPC(pcs, 4)
    return singlePitchTransform(c, -1, rootPC)
  } else if (isMinorTriadSet(pcs)) {
    const rootPC = findRootPC(pcs, 3)
    const fifthPC = (rootPC + 7) % 12
    return singlePitchTransform(c, 1, fifthPC)
  } else {
    if (raiseException) throw new LRPException('Cannot perform L on this chord: not a major or minor triad')
    return c
  }
}

/**
 * P 变换。
 * Major → Minor（三音降半音），Minor → Major（三音升半音）
 */
export function P(c: Chord, raiseException = true): Chord {
  const pcs = getPCs(c)
  if (isMajorTriadSet(pcs)) {
    const rootPC = findRootPC(pcs, 4)
    const thirdPC = (rootPC + 4) % 12
    return singlePitchTransform(c, -1, thirdPC)
  } else if (isMinorTriadSet(pcs)) {
    const rootPC = findRootPC(pcs, 3)
    const thirdPC = (rootPC + 3) % 12
    return singlePitchTransform(c, 1, thirdPC)
  } else {
    if (raiseException) throw new LRPException('Cannot perform P on this chord: not a Major or Minor triad')
    return c
  }
}

/**
 * R 变换。
 * Major → 相对 minor（五音升 M2 = +2），Minor → 相对 major（根音降 M2 = -2）
 */
export function R(c: Chord, raiseException = true): Chord {
  const pcs = getPCs(c)
  if (isMajorTriadSet(pcs)) {
    const rootPC = findRootPC(pcs, 4)
    const fifthPC = (rootPC + 7) % 12
    return singlePitchTransform(c, 2, fifthPC)
  } else if (isMinorTriadSet(pcs)) {
    const rootPC = findRootPC(pcs, 3)
    return singlePitchTransform(c, -2, rootPC)
  } else {
    if (raiseException) throw new LRPException('Cannot perform R on this chord: not a Major or Minor triad')
    return c
  }
}

/**
 * 检查两个和弦是否通过 Neo-Riemannian 变换相关。
 */
export function isNeoR(c1: Chord, c2: Chord, transforms = 'LRP'): string | null {
  const transformMap: Record<string, (c: Chord) => Chord> = { L, P, R }
  const targetPCs = getPCs(c2).sort((a, b) => a - b).join(',')
  for (const letter of transforms) {
    const fn = transformMap[letter]
    if (isDefined(fn)) {
      try {
        const result = fn(c1)
        const resultPCs = getPCs(result).sort((a, b) => a - b).join(',')
        if (resultPCs === targetPCs) return letter
      } catch {
        // 变换不适用
      }
    }
  }
  return null
}
