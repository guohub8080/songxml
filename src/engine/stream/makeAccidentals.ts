/**
 * 临时记号显示的逐小节协调器。
 *
 * 遍历 measures，维护 pitchPast（本小节）、pitchPastMeasure（上一小节）、
 * tiePitchSet，对每个 Note/Chord 调用单音决策算法（pitch/accidentals.ts 的
 * `updateAccidentalDisplay`）。
 *
 * 本文件只负责"小节遍历/状态协调"，不涉及单音规则——那是 pitch/accidentals.ts
 * 的职责。依赖方向：stream → pitch（单向）。
 */
import isDefined from '@engine/common/isDefined'
import { Accidental } from '@engine/pitch/Accidental'
import { fracLess, fracGreater, type OffsetQL } from '@engine/common/numberTools'
import {
  updateAccidentalDisplay,
  type I_KeySigPitch,
  type I_PitchLike,
  type I_PitchLikeHost,
} from '@engine/pitch/accidentals'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

// ============================================================================
// 类型（stream 协调器侧的视图）
// ============================================================================

/** KeySignature 的形状子集（协调器读取调号用）。 */
interface KeySigLike {
  alteredPitches?: Array<{
    step: string
    accidental?: { name: string } | undefined
    alter?: number | undefined
  }>
}

/** Note/Chord 的轻量视图（避免循环依赖）。 */
interface NotRestLike {
  classes: readonly string[]
  pitch?: I_PitchLikeHost
  notes?: NotRestLike[]
  tie?: { type: string } | undefined
  offset: OffsetQL
}

// ============================================================================
// 调号提取
// ============================================================================

/** alter → accidental name（辅助）。 */
function defaultAlterToName(alter: number | undefined): string {
  if (isNil(alter)) return 'natural'
  if (alter > 0) return 'sharp'
  if (alter < 0) return 'flat'
  return 'natural'
}

/** 从 KeySignature 提取调号项（I_KeySigPitch[]）。 */
function extractAlteredPitches(keySig: KeySigLike | undefined | null): I_KeySigPitch[] {
  if (isNil(keySig) || isNil(keySig.alteredPitches)) return []
  return keySig.alteredPitches.map(p => ({
    step: p.step,
    accName: defaultTo(p.accidental?.name, (defaultAlterToName(p.alter))),
  }))
}

// ============================================================================
// Pitch 视图转换
// ============================================================================

/** 把 I_PitchLikeHost 转 I_PitchLike（octave 兜底）。 */
function toPitchLike(p: I_PitchLikeHost): I_PitchLike {
  return {
    step: p.step,
    octave: defaultTo(p.octave, 4),
    name: p.name,
    nameWithOctave: p.nameWithOctave,
    alter: defaultTo(p.alter, 0),
    acc: p.accidental,
    host: p,
  }
}

/** 取一个 NotRest（Note 或 Chord）的所有 pitch（和弦展开）。 */
function pitchesOf(n: NotRestLike): I_PitchLikeHost[] {
  if (isDefined(n.notes) && n.notes.length > 0) {
    // Chord
    return n.notes.map(nn => nn.pitch!).filter(p => isDefined(p))
  }
  if (isDefined(n.pitch)) return [n.pitch]
  return []
}

// ============================================================================
// ornament 的 ornamentalPitch 处理
// ============================================================================

/**
 * 计算 ornament 的 ornamentalPitch 的 accidental displayStatus。
 */
function resolveOrnamentalAccDisplay(
  ornament: { classes: readonly string[]; direction?: string },
  srcHost: I_PitchLikeHost,
  alteredPitches: I_KeySigPitch[],
  pitchPast: I_PitchLike[],
  pitchPastMeasure: I_PitchLike[],
  cautionaryPitchClass: boolean,
  cautionaryAll: boolean,
  overrideStatus: boolean,
  cautionaryNotImmediateRepeat: boolean,
  /**
   * 起始调号的 alteredPitches（即整个遍历开始时的调号）。
   *
   * ornamental pitch 的 alter 来自其最近调号（由上方 alteredPitches 决定），
   * 但内部 updateAccidentalDisplay 用来判断显示与否的 alteredPitches
   * 来自起始调号（整个遍历不更新，mid-measure 换调号不影响它）。
   *
   * 本参数即起始调号的 alteredPitches；
   * 若不传则回退到 alteredPitches（最近调号）。
   */
  initialAlteredPitches?: I_KeySigPitch[],
): void {
  const STEP_LIST = 'CDEFGAB'
  // 转位 ±2 并计算正确的八度
  const transposeStepAndOctave = (step: string, octave: number, interval: number): { step: string; octave: number } => {
    const idx = STEP_LIST.indexOf(step)
    const newIdx = ((idx + interval) % 7 + 7) % 7
    let newOctave = octave
    // 上行跨越 B→C 边界 → 八度 +1
    if (interval > 0 && newIdx < idx) newOctave++
    // 下行跨越 C→B 边界 → 八度 -1
    if (interval < 0 && newIdx > idx) newOctave--
    return { step: STEP_LIST[newIdx], octave: newOctave }
  }

  const srcStep = srcHost.step
  const srcOctave = defaultTo(srcHost.octave, 4)
  const isTurn = ornament.classes.includes('Turn')
  const isMordent = ornament.classes.includes('GeneralMordent') || ornament.classes.includes('Mordent')
  const isTrill = ornament.classes.includes('Trill')

  type OrnPitchInfo = { step: string; octave: number; placement: 'above' | 'below' }
  const ornPitches: OrnPitchInfo[] = []

  if (isTurn) {
    const up = transposeStepAndOctave(srcStep, srcOctave, 1)
    const down = transposeStepAndOctave(srcStep, srcOctave, -1)
    ornPitches.push({ step: up.step, octave: up.octave, placement: 'above' })
    ornPitches.push({ step: down.step, octave: down.octave, placement: 'below' })
  } else if (isMordent || isTrill) {
    const dir = defaultTo(ornament.direction, 'up')
    const transposed = transposeStepAndOctave(srcStep, srcOctave, dir === 'up' ? 1 : -1)
    ornPitches.push({
      step: transposed.step,
      octave: transposed.octave,
      placement: dir === 'down' ? 'below' : 'above',
    })
  }

  type AccMark = { name: string; placement: string }
  const marks: AccMark[] = []

  for (const ornPitch of ornPitches) {
    const ksEntry = alteredPitches.find(ap => ap.step === ornPitch.step)
    const ornAccName = ksEntry?.accName
    const ornAlter = ornAccName === 'sharp' ? 1 : ornAccName === 'flat' ? -1 : 0

    const ornAcc = ornAlter !== 0 ? new Accidental(ornAlter) : undefined
    const ornName = ornPitch.step + (ornAlter > 0 ? '#' : ornAlter < 0 ? '-' : '')
    // 用临时 host（而非 srcHost），避免 noneToNatural/setDisplayStatus 把
    // accidental 写回源音的 pitch（源音 C3 不应因为 ornament 的 D3 而获得 natural）。
    const tempHost: I_PitchLikeHost = {
      step: ornPitch.step,
      octave: ornPitch.octave,
      name: ornName,
      nameWithOctave: ornName + ornPitch.octave,
      alter: ornAlter,
      accidental: ornAcc,
    }
    const ornPitchLike: I_PitchLike = {
      step: ornPitch.step,
      octave: ornPitch.octave,
      name: ornName,
      nameWithOctave: ornName + ornPitch.octave,
      alter: ornAlter,
      acc: ornAcc,
      host: tempHost,
    }

    updateAccidentalDisplay({
      pitch: ornPitchLike,
      pitchPast: pitchPast,
      pitchPastMeasure: pitchPastMeasure,
      pitchPastMeasureAll: pitchPastMeasure,
      // updateAccidentalDisplay 用起始调号的 alteredPitches（不随
      // mid-measure 换调号更新），而 ornPitch 的 alter 已由上方 alteredPitches
      // （最近调号）决定。
      alteredPitches: defaultTo(initialAlteredPitches, alteredPitches),
      tiePitchSet: new Set<string>(),
      cautionaryPitchClass,
      cautionaryAll,
      cautionaryNotImmediateRepeat,
      overrideStatus,
    })

    if (isDefined(ornPitchLike.acc) && ornPitchLike.acc.displayStatus === true) {
      marks.push({ name: ornPitchLike.acc.name, placement: ornPitch.placement })
    }
  }

  ;(ornament as { _ornamentalAccidentalMarks?: AccMark[] })._ornamentalAccidentalMarks = marks
}

// ============================================================================
// 逐小节协调器（核心入口）
// ============================================================================

/**
 * 逐小节协调器。
 *
 * 遍历 measures，维护 pitchPast（本小节）、pitchPastMeasure（上一小节）、
 * tiePitchSet，对每个 Note/Chord 调 updateAccidentalDisplay。
 *
 * @param measures 小节数组（每个有 .elements 和可选 .keySignature）
 * @param initialKeySig 初始调号（第一个 measure 无调号时用）
 */
export function makeAccidentals(
  measures: Array<{
    elements: readonly NotRestLike[]
    keySignature?: KeySigLike | null
  }>,
  initialKeySig?: KeySigLike | null,
  options: {
    cautionaryPitchClass?: boolean
    cautionaryAll?: boolean
    cautionaryNotImmediateRepeat?: boolean
    overrideStatus?: boolean
  } = {},
): void {
  const cautionaryPitchClass = defaultTo(options.cautionaryPitchClass, true)
  const cautionaryAll = defaultTo(options.cautionaryAll, false)
  const cautionaryNotImmediateRepeat = defaultTo(options.cautionaryNotImmediateRepeat, true)
  const overrideStatus = defaultTo(options.overrideStatus, false)

  let alteredPitches: I_KeySigPitch[] = extractAlteredPitches(initialKeySig)
  let pitchPastMeasure: I_PitchLike[] = []
  let pitchPastMeasureAll: I_PitchLike[] = []  // 未过滤，供 R1 tie 继承
  let tiePitchSet = new Set<string>()
  // 追踪 mid_key 变更，跨 measure 有效。
  // resolveOrnamentalPitches 用 srcObj.getContextByClass(KeySignature) 搜索整个 stream。
  // effectiveAlteredPitches 模拟此行为：遇到 KeySignature 元素就更新，跨 measure 持续。
  let effectiveAlteredPitches = alteredPitches

  for (const m of measures) {
    // 更新调号
    if (isDefined(m.keySignature)) {
      alteredPitches = extractAlteredPitches(m.keySignature)
      effectiveAlteredPitches = alteredPitches
    }

    const pitchPast: I_PitchLike[] = []
    const elements = [...m.elements].sort((a, b) => (fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0))
    const thisMeasurePitches: I_PitchLike[] = []
    // pitchPastMeasure =
    // measuresOnly[i-1].pitches + ornamentalPitches(measuresOnly[i-1])。
    // 即真实音高在前，ornamental pitches 在后（不交织）。
    // 此处先单独收集本 measure 的 ornamental pitches，measure 结束时再合并。
    const thisMeasureOrnamentals: I_PitchLike[] = []

    for (const e of elements) {
      // mid-measure 调号变更：更新 effectiveAlteredPitches
      if (e.classes.includes('KeySignature')) {
        effectiveAlteredPitches = extractAlteredPitches(e as unknown as KeySigLike)
      }
      // 只处理 Note/Chord（含 pitch）
      if (e.classes.includes('Rest')) continue
      const hosts = pitchesOf(e)
      if (hosts.length === 0) continue

      // 和弦：其他音作为 otherSimultaneousPitches
      const pitchLikes = hosts.map(toPitchLike)

      for (let i = 0; i < pitchLikes.length; i++) {
        const p = pitchLikes[i]
        // 关键：pitchLikes[i].acc 引用的是 pitch.accidental，设 displayStatus 会写回原对象
        const otherSimultaneous = pitchLikes.length > 1
          ? pitchLikes.filter((_, j) => j !== i)
          : undefined

        updateAccidentalDisplay({
          pitch: p,
          pitchPast,
          pitchPastMeasure,
          pitchPastMeasureAll,
          alteredPitches,
          tiePitchSet,
          cautionaryPitchClass,
          cautionaryAll,
          cautionaryNotImmediateRepeat,
          overrideStatus,
          otherSimultaneousPitches: otherSimultaneous,
        })
      }

      // pitchPast.append(e.pitch) ALWAYS
      pitchPast.push(...pitchLikes)

      // 处理 ornament（在 pitchPast.push 之后）
      const expAny = e as { expressions?: Array<{ classes: readonly string[]; direction?: string }> }
      // 用 effectiveAlteredPitches（跨 measure 的 mid_key 有效）。
      // resolveOrnamentalPitches 搜索 note 的整个 context 找最近的 KeySignature。
      // effectiveAlteredPitches 在元素循环中随 KeySignature 变更更新。
      let ornAlteredPitches = effectiveAlteredPitches
      if (isDefined(expAny?.expressions)) {
        // 先在当前 measure 的 elements 中反向搜索（mid_key 在本 measure 内可能更近）。
        for (let j = elements.indexOf(e) - 1; j >= 0; j--) {
          if (elements[j].classes.includes('KeySignature')) {
            ornAlteredPitches = extractAlteredPitches(elements[j] as unknown as KeySigLike)
            break
          }
        }
        for (const orn of expAny.expressions) {
          if (!orn.classes.includes('Ornament')) continue
          resolveOrnamentalAccDisplay(orn, hosts[hosts.length - 1], ornAlteredPitches,
            pitchPast, pitchPastMeasure,
            cautionaryPitchClass, cautionaryAll, overrideStatus, cautionaryNotImmediateRepeat,
            // updateAccidentalDisplay 用起始调号的 alteredPitches，
            // 即 measure 级 alteredPitches（不在 mid-measure 换调号时更新）。
            alteredPitches)
        }
      }

      thisMeasurePitches.push(...pitchLikes)

      // makeOrnamentalAccidentals:
      // pitchPast += orn.ornamentalPitches
      // ornamentalPitches 是 resolveOrnamentalPitches 产生的 Pitch 对象，
      // 经过 updateAccidentalDisplay 后可能获得 accidental（如 R10 触发 natural）。
      // 这些 ornamental pitch 加入 pitchPast 后，在下一小节的 R8b 中匹配同名 step，
      // 阻止 R10 误触发 cautionary natural。
      //
      // 关键：ornamental pitch 的 acc 状态必须反映 updateAccidentalDisplay 的结果。
      // resolveOrnamentalAccDisplay 内部调 updateAccidentalDisplay 在 tempHost 上。
      // 如果结果产生了 acc-mark（displayStatus=True），说明 ornamental pitch
      // 获得了 accidental（可能是 R10 触发的 natural）。
      // 此时 ornamental pitch 的 acc 应为该 accidental（natural/sharp/flat）。
      if (isDefined(expAny?.expressions)) {
        const srcP = hosts[hosts.length - 1]
        const STEP_LIST = 'CDEFGAB'
        const transposeStep = (step: string, octave: number, interval: number) => {
          const idx = STEP_LIST.indexOf(step)
          const newIdx = ((idx + interval) % 7 + 7) % 7
          let newOct = octave
          if (interval > 0 && newIdx < idx) newOct++
          if (interval < 0 && newIdx > idx) newOct--
          return { step: STEP_LIST[newIdx], octave: newOct }
        }
        for (const orn of expAny.expressions) {
          if (!orn.classes.includes('Ornament')) continue
          const isTurn = orn.classes.includes('Turn')
          const isMordent = orn.classes.includes('GeneralMordent') || orn.classes.includes('Mordent')
          const isTrill = orn.classes.includes('Trill')
          const intervals: number[] = []
          if (isTurn) intervals.push(1, -1)
          else if (isMordent || isTrill) {
            const dir = defaultTo((orn as { direction?: string }).direction, 'up')
            intervals.push(dir === 'up' ? 1 : -1)
          }
          // 检查 resolveOrnamentalAccDisplay 是否产生了 acc-mark
          const ornMarks = (orn as { _ornamentalAccidentalMarks?: Array<{ name: string; placement: string }> })._ornamentalAccidentalMarks
          for (let mi = 0; mi < intervals.length; mi++) {
            const interval = intervals[mi]
            const tp = transposeStep(srcP.step, defaultTo(srcP.octave, 4), interval)
            const ksEntry = ornAlteredPitches.find(ap => ap.step === tp.step)
            const ornAccName = ksEntry?.accName
            const ornAlter = ornAccName === 'sharp' ? 1 : ornAccName === 'flat' ? -1 : 0
            const ornName = tp.step + (ornAlter > 0 ? '#' : ornAlter < 0 ? '-' : '')
            // 确定 ornamental pitch 的 acc 状态：
            // 如果 resolveOrnamentalAccDisplay 为这个 interval 产生了 acc-mark，
            // 说明 updateAccidentalDisplay 创建了 accidental（如 natural from R10）。
            // acc-mark 的 name 就是 accidental name。
            let accForResult: Accidental | undefined = ornAlter !== 0 ? new Accidental(ornAlter) : undefined
            const placement = interval > 0 ? 'above' : 'below'
            if (isDefined(ornMarks)) {
              const matchingMark = ornMarks.find(mk => mk.placement === placement)
              if (isDefined(matchingMark)) {
                // acc-mark 存在 → ornamental pitch 有 accidental with displayStatus=True
                accForResult = new Accidental(matchingMark.name)
                accForResult.displayStatus = true
              } else if (isDefined(accForResult)) {
                // 无 acc-mark → resolveOrnamentalAccDisplay 的 updateAccidentalDisplay
                // 判定不显示（如调号内音），displayStatus=False。
                // 经过 updateAccidentalDisplay 后调号内音 displayStatus=False（非 True）。
                accForResult.displayStatus = false
              }
            }
            const ornPL: I_PitchLike = {
              step: tp.step, octave: tp.octave,
              name: tp.step + (accForResult ? (accForResult.name === 'sharp' ? '#' : accForResult.name === 'flat' ? '-' : '') : ''),
              nameWithOctave: tp.step + tp.octave,
              alter: accForResult ? accForResult.alter : ornAlter,
              acc: accForResult, host: srcP,
            }
            pitchPast.push(ornPL)
            thisMeasureOrnamentals.push(ornPL)
          }
        }
      }

      // 维护 tiePitchSet：先 clear，若本音 tie 非 stop 则加入
      tiePitchSet.clear()
      for (const p of pitchLikes) {
        if (isDefined(e.tie) && e.tie.type !== 'stop') {
          tiePitchSet.add(p.nameWithOctave)
        }
      }
    }

    // pitchPastMeasure = measuresOnly[i-1].pitches + ornamentalPitches(measuresOnly[i-1])。
    // 即真实音高在前，ornamental pitches 在后（不交织）。
    // thisMeasurePitches 只含真实音高；thisMeasureOrnamentals 单独收集 ornament pitches。
    const combined = [...thisMeasurePitches, ...thisMeasureOrnamentals]
    pitchPastMeasureAll = combined
    pitchPastMeasure = combined
  }
}
