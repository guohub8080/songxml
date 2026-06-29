/**
 * 单音临时记号显示决策算法。
 *
 * 按顺序走 R0-R17 规则，命中即短路，决定单个音的 Accidental.displayStatus。
 * 规则覆盖：调号冲突、同小节前文、跨小节 cautionary、tie、立即重复、和弦内冲突等。
 *
 * 本文件只负责"单音决策"，不涉及小节遍历/协调——那是 stream/makeAccidentals.ts
 * 的职责。
 */
import isDefined from '@engine/common/isDefined'
import { Accidental } from './Accidental'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

// ============================================================================
// 调号 helper
// ============================================================================

/** 调号项（如 D 大调的 F#/C#）。 */
export interface I_KeySigPitch {
  /** step（字母 C-D-E-F-G-A-B）。 */
  step: string
  /** accidental name（'sharp'/'flat'）。 */
  accName: string
}

/** 本音的 step 且 accidental.name 都匹配调号某项 → true。 */
export function nameInKeySignature(pitch: I_PitchLike, alteredPitches: I_KeySigPitch[]): boolean {
  const accName = defaultTo(pitch.acc?.name, 'natural')
  return alteredPitches.some(ap => ap.step === pitch.step && ap.accName === accName)
}

/** 本音 step 出现在调号 → true。 */
export function stepInKeySignature(pitch: I_PitchLike, alteredPitches: I_KeySigPitch[]): boolean {
  return alteredPitches.some(ap => ap.step === pitch.step)
}

// ============================================================================
// Pitch 的轻量视图（避免循环依赖）
// ============================================================================

export interface I_PitchLike {
  step: string
  octave: number
  name: string         // 'F#'（含升降，无八度）
  nameWithOctave: string
  alter: number
  acc?: Accidental | undefined  // pitch.accidental
  host: I_PitchLikeHost  // 原始 Pitch 引用，用于写回 displayStatus
}

/** 持有 Pitch 的对象（Note 或 Pitch 本身）。 */
export interface I_PitchLikeHost {
  step: string
  octave: number | undefined
  name: string
  nameWithOctave: string
  alter: number | undefined
  accidental?: Accidental | undefined
}

// ============================================================================
// updateAccidentalDisplay 的参数
// ============================================================================

export interface I_UpdateParams {
  pitch: I_PitchLike
  pitchPast: I_PitchLike[]            // 本小节已处理
  pitchPastMeasure: I_PitchLike[]     // 上一小节全部（过滤后，供 R10 等用）
  pitchPastMeasureAll: I_PitchLike[]  // 上一小节全部（未过滤，供 R1 tie 继承用）
  alteredPitches: I_KeySigPitch[]
  tiePitchSet: Set<string>
  cautionaryPitchClass: boolean
  cautionaryAll: boolean
  cautionaryNotImmediateRepeat: boolean
  overrideStatus: boolean
  otherSimultaneousPitches?: I_PitchLike[]  // 和弦内其他音
}

/** 若 pitch.acc 为空，挂上一个 natural accidental。 */
function noneToNatural(pitch: I_PitchLike): void {
  if (isNil(pitch.acc)) {
    pitch.acc = new Accidental('natural')
    // 写回原 Pitch（让后续 Note.toElement 能读到）
    pitch.host.accidental = pitch.acc
  }
}

/** 设 displayStatus，先确保有 accidental 对象。 */
function setDisplayStatus(pitch: I_PitchLike, v: boolean): void {
  noneToNatural(pitch)
  pitch.acc!.displayStatus = v
}

/** step → pitchClass（C=0...B=11，无 alter）。 */
const STEP_TO_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

// ============================================================================
// 核心算法：单音决策 R0-R17
// ============================================================================

/**
 * 单音决策。
 * 按顺序走 R0-R17 规则，命中即短路。
 */
export function updateAccidentalDisplay(p: I_UpdateParams): void {
  const pitch = p.pitch
  const acc = pitch.acc

  // R0a：overrideStatus=false 且 acc 已有明确 displayStatus → 直接 return
  if (!p.overrideStatus && isDefined(acc) && (acc.displayStatus === true || acc.displayStatus === false)) {
    return
  }
  // R0b：displayType='never'
  if (isDefined(acc) && acc.displayType === 'never') {
    if (isDefined(acc)) acc.displayStatus = false
    return
  }

  // R1：tie（lastNoteWasTied）
  const lastNoteWasTied = p.tiePitchSet.has(pitch.nameWithOctave)
  if (lastNoteWasTied) {
    if (isDefined(acc)) {
      acc.displayStatus = acc.displayType === 'even-tied'
      return
    }
    return
  }

  // R2：同和弦同 step 冲突
  if (isDefined(p.otherSimultaneousPitches) && p.otherSimultaneousPitches.length > 0 && p.cautionaryPitchClass) {
    const conflict = p.otherSimultaneousPitches.some(op =>
      op.step === pitch.step && (() => {
        // pitchClass 不同（用 alter 判断）
        const pcSelf = (pitch.alter + STEP_TO_PC[pitch.step]) % 12
        const pcOther = (op.alter + STEP_TO_PC[op.step]) % 12
        return pcSelf !== pcOther
      })(),
    )
    if (conflict) {
      setDisplayStatus(pitch, true)
      return
    }
  }

  const pitchPastAll = [...p.pitchPastMeasure, ...p.pitchPast]

  // ---- 无历史音分支（本音是第一个）----
  if (pitchPastAll.length === 0) {
    if (isDefined(acc) && isNil(acc.displayStatus)) {
      // R3a
      if (acc.name === 'natural') {
        acc.displayStatus = stepInKeySignature(pitch, p.alteredPitches)
      } else {
        acc.displayStatus = !nameInKeySignature(pitch, p.alteredPitches)
      }
    }
    // R3b：在调号内但被设为 true → false
    if (isDefined(acc) && acc.displayStatus === true && nameInKeySignature(pitch, p.alteredPitches)) {
      acc.displayStatus = false
    }
    // R3c：无 acc 或 natural，但 step 在调号里 → 显示 natural
    if ((isNil(acc) || acc.name === 'natural') && stepInKeySignature(pitch, p.alteredPitches)) {
      setDisplayStatus(pitch, true)
    }
    return
  }

  // ---- 有历史音分支 ----

  // R4：同小节同 step 同 octave 冲突
  for (let i = p.pitchPast.length - 1; i >= 0; i--) {
    const pp = p.pitchPast[i]
    if (pp.step === pitch.step && pp.octave === pitch.octave) {
      if (pp.name !== pitch.name) {
        setDisplayStatus(pitch, true)
        return
      }
      break
    }
  }

  // R5：cautionaryAll
  if (p.cautionaryAll || (isDefined(acc) && (acc.displayType === 'even-tied' || acc.displayType === 'always'))) {
    setDisplayStatus(pitch, true)
    return
  }

  // 构造 pSelf（cautionaryPitchClass 时去八度）
  const useCautionary = p.cautionaryPitchClass && (isDefined(acc) && acc.displayType !== 'if-absolutely-necessary')
  const pSelfName = useCautionary ? pitch.name : pitch.nameWithOctave

  const outOfMeasureLength = p.pitchPastMeasure.length
  let displayAccidentalIfNoPreviousAccidentals = false
  let setFromPitchPast = false

  // 反序遍历历史音
  for (let i = pitchPastAll.length - 1; i >= 0; i--) {
    const pPast = pitchPastAll[i]
    const pPastInMeasure = i >= outOfMeasureLength

    // continuousRepeatsInMeasure：
    // pPast 跨小节（i < outOfMeasureLength）→ false
    // 同小节 → 检查 i 到末尾是否都是同 nameWithOctave。
    let continuousRepeatsInMeasure: boolean
    if (!pPastInMeasure) {
      continuousRepeatsInMeasure = false
      if (isDefined(acc) && acc.displayType === 'if-absolutely-necessary') {
        break  // pitch
      }
    } else {
      continuousRepeatsInMeasure = true
      for (let j = i; j < pitchPastAll.length; j++) {
        if (pitchPastAll[j].nameWithOctave !== pitch.nameWithOctave) {
          continuousRepeatsInMeasure = false
          break
        }
      }
    }

    // octaveMatch
    const octaveMatch = pitch.octave === pPast.octave

    // R6：跨小节首个音、有 acc、不在调号
    if (!pPastInMeasure && isDefined(acc) && !nameInKeySignature(pitch, p.alteredPitches)) {
      acc.displayStatus = true
      setFromPitchPast = true
      return
    }

    // 构造 pPast 比较对象
    const pPastName = useCautionary ? pPast.name : pPast.nameWithOctave

    // step 不同则跳过
    if (pPast.step !== pitch.step) {
      continue
    }

    // 当 pPast 与 pitch 同 name 同 octave 时，这是最近的同名音
    // 处理完它后不再搜索更早的音（避免 R10 误触发，如 C#5→C4 当中间已有 C4 natural）。
    // 此处显式 break 停止搜索。
    const sameNameSameOctave = pPast.name === pitch.name && pPast.octave === pitch.octave

    const pPastAcc = pPast.acc
    const pPastIsNatural = isNil(pPastAcc) || pPastAcc.name === 'natural'

    // R7：立即重复且上一个已显示
    if (continuousRepeatsInMeasure && isDefined(pPastAcc) && pPastAcc.displayStatus === true) {
      if (isDefined(acc)) acc.displayStatus = false
      setFromPitchPast = true
      return
    }

    // R8：立即重复、同 acc 名
    // 要求 pPast.accidental is not None AND pSelf.accidental is not None
    if (continuousRepeatsInMeasure
        && isDefined(acc) && isDefined(pPastAcc)
        && acc.name === pPastAcc.name) {
      if (!nameInKeySignature(pitch, p.alteredPitches)) {
        if (!octaveMatch || pPastAcc.displayStatus === false) {
          displayAccidentalIfNoPreviousAccidentals = true
          continue
        }
        if (isDefined(acc)) acc.displayStatus = false
        setFromPitchPast = true
        break
      } else {
        if (!octaveMatch && stepInKeySignature(pitch, p.alteredPitches)) {
          setDisplayStatus(pitch, true)
        } else {
          if (isDefined(acc)) acc.displayStatus = false
        }
        setFromPitchPast = true
        break
      }
    }

    // R8b：An to A（过去 natural、现在无 acc 或 natural）
    // 关键规则：pPast 有显式 natural 且当前无 acc/natural 时
    // 根据调号和 contRep 决定是否再显示 natural，然后 **break**（停止搜索更早的音）。
    // 这是阻止 R10 误触发的关键（如 C#5→C4 中间有 C5 natural 时）。
    if (isDefined(pPastAcc) && pPastAcc.name === 'natural'
        && (isNil(acc) || acc.name === 'natural')) {
      if (continuousRepeatsInMeasure) {
        if (stepInKeySignature(pitch, p.alteredPitches) && !octaveMatch) {
          setDisplayStatus(pitch, true)
        } else if (isDefined(acc)) {
          acc.displayStatus = false
        }
      } else if (stepInKeySignature(pitch, p.alteredPitches) && p.cautionaryNotImmediateRepeat) {
        setDisplayStatus(pitch, true)
      } else if (stepInKeySignature(pitch, p.alteredPitches) && !p.cautionaryNotImmediateRepeat && !pPastInMeasure) {
        setDisplayStatus(pitch, true)
      } else if (isDefined(acc)) {
        acc.displayStatus = false
      }
      setFromPitchPast = true
      break
    }

    // R9：过去是 natural、现在有显式 natural acc
    // 要求 acc is not None。acc=None 时循环继续 → R17 处理。
    if (pPastIsNatural && isDefined(acc) && acc.name !== 'natural') {
      acc.displayStatus = true
      setFromPitchPast = true
      break
    }

    // R9b：过去与现在 acc 名不同、都非 natural
    if (isDefined(acc) && isDefined(pPastAcc)
        && pPastAcc.name !== acc.name
        && acc.name !== 'natural' && pPastAcc.name !== 'natural') {
      if (octaveMatch || (isDefined(acc) && acc.displayType !== 'if-absolutely-necessary')) {
        acc.displayStatus = true
        setFromPitchPast = true
        break
      }
    }

    // R9c：过去无 acc、现在有 acc
    if (isNil(pPastAcc) && isDefined(acc)) {
      if (acc.name === 'natural') {
        acc.displayStatus = stepInKeySignature(pitch, p.alteredPitches)
      } else {
        acc.displayStatus = true
      }
      setFromPitchPast = true
      break
    }

    // R10：过去非 natural、name 不同
    if (!pPastIsNatural && pPast.name !== pitch.name
        && (isNil(acc) || acc.displayStatus === false)) {
      if (!octaveMatch && (!p.cautionaryPitchClass
          || (isDefined(acc) && acc.displayType === 'if-absolutely-necessary'))) {
        continue
      }
      setDisplayStatus(pitch, true)
      setFromPitchPast = true
      break
    }

    // R11：非立即重复的同名
    if (!continuousRepeatsInMeasure && pSelfName === pPastName) {
      if (isDefined(acc) && isDefined(pPastAcc)
          && acc.name === pPastAcc.name
          && octaveMatch) {
        if (!p.cautionaryNotImmediateRepeat && pPastAcc.displayStatus !== false) {
          if (isDefined(acc)) acc.displayStatus = false
          setFromPitchPast = true
          return
        }
        if (pPastAcc.displayStatus === false) {
          displayAccidentalIfNoPreviousAccidentals = true
          continue
        }
        if (isDefined(acc)) {
          acc.displayStatus = !nameInKeySignature(pitch, p.alteredPitches)
        }
        setFromPitchPast = true
        return
      }
    }

    // 没有 sameNameSameOctave break——靠 if-elif 结构隐式处理。
    // 一旦某个 elif 匹配，它 break/return。如果不匹配，继续循环到更早的音。
  }

  // R15：displayAccidentalIfNoPreviousAccidentals
  if (displayAccidentalIfNoPreviousAccidentals) {
    if (!nameInKeySignature(pitch, p.alteredPitches)) {
      setDisplayStatus(pitch, true)
      return
    }
    if (isDefined(acc)) acc.displayStatus = false
    return
  }

  // R16：未被历史设定且有 acc
  if (!setFromPitchPast && isDefined(acc)) {
    acc.displayStatus = acc.name === 'natural'
      ? stepInKeySignature(pitch, p.alteredPitches)
      : !nameInKeySignature(pitch, p.alteredPitches)
    return
  }

  // R17：未被设定且无 acc，但 step 在调号 → 显示 natural
  if (!setFromPitchPast && isNil(acc) && stepInKeySignature(pitch, p.alteredPitches)) {
    setDisplayStatus(pitch, true)
  }
}
