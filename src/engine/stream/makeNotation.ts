import { Stream } from '@engine/stream/base'
import { getVoiceCtor } from '@engine/registry'
import isDefined from '@engine/common/isDefined'
import { Measure } from '@engine/stream/measure'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { Tie, type T_TieType } from '@engine/note/Tie'
import { Clef } from '@engine/clef/Clef'
import { KeySignature } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Dynamic } from '@engine/dynamics/Dynamic'
import { Barline } from '@engine/bar/Barline'
import { Fraction } from '@engine/common/Fraction'
import {
  opFrac,
  fracAdd, fracSub, fracMul, fracDiv,
  fracEqual, fracLess, fracGreater, fracLessOrEqual, fracGreaterOrEqual,
  type OffsetQL,
} from '@engine/common/numberTools'
import { Tuplet, durationTupleFromQuarterLength } from '@engine/duration/Duration'
import { Duration } from '@engine/duration/Duration'
import type { T_BeamType, T_BeamDirection } from '@engine/beam/Beam'
import { makeAccidentals } from '@engine/stream/makeAccidentals'
import { setStemDirectionsForBeamedNotes } from '@engine/stream/setStemDirections'
import { makeBeams } from '@engine/stream/makeBeams'
// re-export 保持已有 import 路径兼容
export { makeAccidentals, makeBeams }
import { Accidental } from '@engine/pitch/Accidental'
import type { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/** 默认拍号（用户不指定时）。 */
const DEFAULT_TIME = new TimeSignature({ beats: 4, beatType: 4 })

/**
 * 把一个 flat 的 Part（Stream）自动切成 Measure 序列。
 * 返回一个新的 Stream，包含若干 Measure。
 *
 * 自动分小节（makeNotation）。
 *
 * 两阶段：makeMeasures + makeTies：
 * 1. makeMeasures：按音符**起始 offset** 分配到小节（允许溢出，不切分）
 * 2. makeTies：第二趟扫描，把溢出音符用 splitAtQuarterLength 切分 + 加 tie
 *
 * @param part 要分小节的 Part
 * @param options.padToTotalLength 补全目标总时长（quarterLength）。
 *   【用户明确要求的功能】：
 *   - 不传或 0：不自动补全
 *   - 传入 N：把每个未填满的小节用休止符补到拍号容量
 *     并在必要时追加空小节直到总时长达到 N
 */
export function makeNotation(part: Stream, options: { padToTotalLength?: number; disablePadding?: boolean } = {}): Stream {
  // 分离属性（clef/key/time/metronome）与内容（note/rest/chord）
  const { clefs, keySignatures, timeSignatures, metronome, directions, contents } = splitAttributesAndContents(part)
  const firstTs = timeSignatures[0].ts
  // firstKey/firstClef 只取 offset===0 的（小节起始属性）。
  // 若仅有 mid-measure 变更（offset > 0），则首小节无此属性。
  const firstKey = keySignatures.length > 0 && keySignatures[0].offset === 0 ? keySignatures[0].key : undefined
  const firstClef = clefs.length > 0 && clefs[0].offset === 0 ? clefs[0].clef : undefined

  // 阶段 A：按 offset 创建空 Measure，按起始 offset 分配元素（允许溢出）
  const measures = assignToMeasures(contents, timeSignatures)

  // 中途换拍号/调号的 measure 附加属性
  // activeTimeSignature 每个 measure 都设（沿用活跃拍号，供 barDuration 计算）
  // timeSignature 仅在拍号变更的 measure 设（用于 MusicXML `<time>` 输出）。
  // mid-measure 拍号变更：插入 measure.elements 中。
  let runningClef = firstClef

  // 第一个 measure 设置 divisions/clef/key/time
  if (measures.length > 0) {
    const m0 = measures[0]
    m0.includeDivisions = true
    if (isDefined(firstClef)) m0.clef = firstClef
    if (isDefined(firstKey)) m0.keySignature = firstKey
    m0.timeSignature = firstTs
    m0.activeTimeSignature = firstTs
    m0.activeClef = firstClef
    // mid-measure 拍号变更在 M1 内：插入元素列表。
    // 之前此循环从 i=1 开始，M1 的 mid-measure 变更被漏掉。
    for (const tsEntry of timeSignatures) {
      if (fracGreater(tsEntry.offset, 0) && fracLess(tsEntry.offset, m0.barDuration.quarterLength)) {
        const localOffset = tsEntry.offset
        tsEntry.ts.offset = localOffset
        m0.insert(localOffset, tsEntry.ts as unknown as SongXmlObject)
      }
    }
    // mid-measure 调号变更在 M1 内
    for (const keyEntry of keySignatures) {
      if (fracGreater(keyEntry.offset, 0) && fracLess(keyEntry.offset, m0.barDuration.quarterLength)) {
        const localOffset = keyEntry.offset
        keyEntry.key.offset = localOffset
        m0.insert(localOffset, keyEntry.key as unknown as SongXmlObject)
      }
    }
  }

  // 中途换拍号/调号的 measure 附加属性
  // 每个 measure 用 getElementAtOrBefore(m.offset) 取活跃拍号，
  // 若与上一个 measure 的拍号不同 → 设 m.timeSignature（输出 <time>）。
  // 这处理 mid-measure 拍号变更：mid_ts offset 不在 measure 边界上，
  // 但下一个 measure 起始处的活跃拍号已变 → 输出 <time>。
  let lastTs: TimeSignature | null = firstTs
  // M0 的 timeSignature/activeTimeSignature 已在前面设置。
  // 此循环从 i=1 开始（M0 的 mid-measure 变更已在前面特殊处理中插入）。
  for (let i = 1; i < measures.length; i++) {
    const m = measures[i]
    // 取 measure offset 处的活跃拍号
    const activeTs = activeTimeSignature(timeSignatures, m.offset)
    if (activeTs !== lastTs) {
      // 拍号变了（或第一个 measure）→ 设 m.timeSignature 输出 <time>
      m.timeSignature = activeTs
      lastTs = activeTs
    }
    m.activeTimeSignature = activeTs
    // 调号：同理，只在 measure 起始精确匹配时设
    const keyChange = keySignatures.find(k => fracEqual(k.offset, m.offset))
    if (isDefined(keyChange)) {
      m.keySignature = keyChange.key
    }
    // mid-measure 拍号变更：不在 measure 起始但在 measure 内部
    for (const tsEntry of timeSignatures) {
      if (fracGreater(tsEntry.offset, m.offset) && fracLess(tsEntry.offset, fracAdd(m.offset, m.barDuration.quarterLength))) {
        // 这是 mid-measure 变更，插入到 measure 的元素列表中
        const localOffset = fracSub(tsEntry.offset, m.offset)
        tsEntry.ts.offset = localOffset
        m.insert(localOffset, tsEntry.ts as unknown as SongXmlObject)
      }
    }
    // mid-measure 调号变更：插入元素列表
    for (const keyEntry of keySignatures) {
      if (fracGreater(keyEntry.offset, m.offset) && fracLess(keyEntry.offset, fracAdd(m.offset, m.barDuration.quarterLength))) {
        const localOffset = fracSub(keyEntry.offset, m.offset)
        keyEntry.key.offset = localOffset
        m.insert(localOffset, keyEntry.key as unknown as SongXmlObject)
      }
    }
    // 谱号：measure 起始的换谱号 → 更新 runningClef 并设到 m.clef（输出 <clef>）；
    // 所有 measure 都设 activeClef（供 stem direction 等用，不输出 <clef>）。
    // 注意：mid-measure clef 变更在前面循环（line 148-156）插入到 measure 元素中，
    // 但不在此处更新 runningClef。所以这里也要检查"上一个 measure 内的 mid-measure clef"
    // 是否已经改变了 runningClef。实际上 runningClef 在 mid-measure clef 插入时
    // 不会被更新（那里只 insert），所以这里需要额外检查：任何 offset < m.offset 的
    // clef 变更都应该反映在 runningClef 中。
    // 简化做法：遍历所有 clefs，找 offset <= m.offset 的最后一个，作为 runningClef。
    let lastClefBeforeMeasure: Clef | undefined
    for (const cl of clefs) {
      if (fracLessOrEqual(cl.offset, m.offset)) {
        lastClefBeforeMeasure = cl.clef
      }
    }
    if (isDefined(lastClefBeforeMeasure)) {
      runningClef = lastClefBeforeMeasure
    }
    const clefChange = clefs.find(cl => fracEqual(cl.offset, m.offset))
    if (isDefined(clefChange)) {
      m.clef = clefChange.clef  // 变更点输出 <clef>
    }
    m.activeClef = runningClef
  }

  // 阶段 D：临时记号显示（makeAccidentals 在 makeTies 之前）
  makeAccidentals(measures, firstKey)

  // 阶段 B：切分溢出音符 + 加 tie
  makeTies(measures, firstTs)

  // 阶段 B1：补全不完整三连音组
  for (const m of measures) {
    splitElementsToCompleteTuplets(m)
    // 合并被 split 不必要拆开的 tuplet 组
    consolidateCompletedTuplets(m)
  }

  // 阶段 B2：tuplet brackets
  for (const m of measures) {
    makeTupletBracketsAll([m])
  }

  // 阶段 C：补全小节剩余空间
  padTrailingRests(measures, firstTs, defaultTo(options.padToTotalLength, 0), defaultTo(options.disablePadding, false))

  // direction 类元素（Dynamic 等）按活跃拍号分配到 measure
  for (const dir of directions) {
    // 用活跃拍号（支持 mid_ts 变更后 barQL 不同）
    const activeTs = activeTimeSignature(timeSignatures, dir.offset)
    void activeTs
    // 找到 dir.offset 落在哪个 measure（按 measure.offset 二分查找）
    let idx = 0
    for (let mi = 0; mi < measures.length; mi++) {
      if (fracLessOrEqual(measures[mi].offset, dir.offset)) idx = mi
      else break
    }
    const m = measures[idx]
    const localOffset = fracSub(dir.offset, m.offset)
    m.insert(localOffset, dir)
  }

  // 中途换谱号（clefs[1:]）按 offset 分配到 measure 的位置
  //
  for (let ci = 1; ci < clefs.length; ci++) {
    const { clef: midClef, offset } = clefs[ci]
    const barQL = firstTs.measureQuarterLength.toNumber()
    const idx = Math.min(Math.floor(Fraction.from(offset).toNumber() / barQL), measures.length - 1)
    const m = measures[idx]
    const localOffset = fracSub(offset, m.offset)
    m.insert(localOffset, midClef as unknown as SongXmlObject)
  }

  // 阶段 E：连杠
  makeBeams(measures, firstTs)

  // 阶段 F：stem 方向
  setStemDirectionsForBeamedNotes(measures)

  // 最后一个 measure 标记 final barline
  if (measures.length > 0) {
    measures[measures.length - 1].includeFinalBarline = true
  }

  // metronome 进第一个 measure（作为 direction）
  // 注意：metronome 不进 _elements（它是 direction 不是 note），单独处理
  const result = new Stream()
  for (const m of measures) {
    result.coreInsert(m.offset, m)
  }
  // 记录 metronome 供 toElement 用（附到第一个 measure 的元素列表头部）
  if (measures.length > 0 && isDefined(metronome)) {
    measures[0].insert(0, metronome)
  }

  return result
}

/**
 * 修正 tie-stop/continue 音的 displayStatus。
 *
 * 若按"先 makeAccidentals 后 makeTies"的顺序，makeAccidentals 会先给原始音设 displayStatus
 * （如调号还原音设 ds=true + 创建 natural accidental）；随后 makeTies 的 splitAtQuarterLength
 * 通过 deepcopy 保留 accidental，并对 tie-stop 设 ds=false。
 *
 * 本库顺序相反：makeTies → makeAccidentals。tie-stop 创建时（makeTies）acc=nil，
 * 而 makeAccidentals 的 R1（tie 规则）对 acc=nil 的音直接 return 不设 displayStatus。
 * 这导致调号还原音的 tie-stop 没有 acc.displayStatus=false，pitchPastMeasure 不过滤它，
 * 后续音误触发 R9c/R10。
 *
 * 此函数补正：对 tie-stop/continue 且 acc=nil 的音，若其 step 在调号里（说明是调号还原音）
 * 创建 natural accidental 设 ds=false。
 */
function fixTieStopDisplayStatus(measures: Measure[], keySig: KeySignature | undefined): void {
  if (isNil(keySig) || isNil(keySig.alteredPitches)) return
  const alteredSteps = new Set<string>()
  for (const ap of keySig.alteredPitches) {
    alteredSteps.add(ap.step)
  }
  if (alteredSteps.size === 0) return

  for (const m of measures) {
    for (const e of m.elements) {
      if (e instanceof Note || e instanceof Chord) {
        const notes = e instanceof Chord ? [...e.notes] : [e]
        for (const n of notes) {
          if (isDefined(n.tie) && (n.tie.type === 'stop' || n.tie.type === 'continue')) {
            const pitch = n.pitch as { accidental?: { displayStatus: boolean | undefined }, step: string }
            // 仅当 acc=nil 且 step 在调号里时补正
            if (isNil(pitch.accidental) && alteredSteps.has(pitch.step)) {
              pitch.accidental = new Accidental('natural')
              pitch.accidental.displayStatus = false
            }
          }
        }
      }
    }
  }
}

/** 从 part 分离属性对象与内容元素。 */
function splitAttributesAndContents(part: Stream): {
  /** 所有谱号（带 offset），支持中途换谱号。第一个是初始谱号。 */
  clefs: Array<{ clef: Clef; offset: OffsetQL }>
  /** 所有调号（带 offset），支持中途换调号。 */
  keySignatures: Array<{ key: KeySignature; offset: OffsetQL }>
  /** 所有拍号（带 offset），支持中途换拍号。第一个是初始拍号。 */
  timeSignatures: Array<{ ts: TimeSignature; offset: OffsetQL }>
  metronome: MetronomeMark | undefined
  /** direction 类元素（Dynamic 等），保留 offset，分配到 measure。 */
  directions: SongXmlObject[]
  contents: SongXmlObject[]
} {
  const clefs: Array<{ clef: Clef; offset: OffsetQL }> = []
  const keySignatures: Array<{ key: KeySignature; offset: OffsetQL }> = []
  const timeSignatures: Array<{ ts: TimeSignature; offset: OffsetQL }> = []
  let metronome: MetronomeMark | undefined
  const directions: SongXmlObject[] = []
  const contents: SongXmlObject[] = []

  for (const e of part.elements) {
    if (e instanceof Clef) clefs.push({ clef: e, offset: e.offset })
    else if (e instanceof KeySignature) keySignatures.push({ key: e, offset: e.offset })
    else if (e instanceof TimeSignature) timeSignatures.push({ ts: e, offset: e.offset })
    else if (e instanceof MetronomeMark) metronome = e
    else if (e instanceof Dynamic) directions.push(e)
    else if (e instanceof Barline) { /* flat stream 下的 Barline/Repeat 不输出 */ }
    else contents.push(e)
  }
  // 默认 4/4（无拍号时）
  if (timeSignatures.length === 0) {
    timeSignatures.push({ ts: DEFAULT_TIME, offset: 0 })
  }
  return { clefs, keySignatures, timeSignatures, metronome, directions, contents }
}

/**
 * 取 offset 处的活跃拍号（最后一个 offset <= 当前位置的拍号）。
 * 等价于 getElementAtOrBefore。
 */
function activeTimeSignature(timeSignatures: Array<{ ts: TimeSignature; offset: OffsetQL }>, offset: OffsetQL): TimeSignature {
  let active = timeSignatures[0].ts
  for (const t of timeSignatures) {
    if (fracLessOrEqual(t.offset, offset)) active = t.ts
    else break
  }
  return active
}

/**
 * 阶段 A：创建空 Measure 并按起始 offset 分配元素（允许溢出，不切分）。
 *
 * 支持可变拍号：每个 measure 的容量取当时的活跃拍号。
 */
function assignToMeasures(contents: SongXmlObject[], timeSignatures: Array<{ ts: TimeSignature; offset: OffsetQL }>): Measure[] {
  if (contents.length === 0) {
    // 空内容：补一个空小节
    const m = new Measure()
    m.number = 1
    m.offset = 0
    return [m]
  }

  // oMax 用 Fraction 精确累加，避免三连音等分数时值的浮点误差
  // （如 4/3 × 3 用 float 算出 4.0000000001，多创建一个小节）
  const oMaxF = contents.reduce((mx, e) => {
    const end = Fraction.from(e.offset).add(Fraction.from(e.quarterLength))
    return end.greaterThan(mx) ? end : mx
  }, new Fraction(0))
  const oMax = oMaxF.toNumber()

  // 创建足够多的空 Measure，每个容量取当时的活跃拍号（可变拍号支持）
  // 检测 Part 里已有的 Voice 子 Stream（对齐 Python：makeMeasures 不自动创建 Voice，
  // 而是保留已有的 Voice 容器）
  const existingVoices = contents.filter(e => e.classes.includes('Voice'))
  const hasVoices = existingVoices.length > 0

  const measures: Measure[] = []
  let o = 0
  let num = 1
  while (true) {
    const ts = activeTimeSignature(timeSignatures, o)
    const barQL = ts.measureQuarterLength.toNumber()
    const m = new Measure()
    m.number = num
    m.offset = o
    // 多声部：在每个 Measure 内创建对应数量的空 Voice（0-based id）
    if (hasVoices) {
      for (let vi = 0; vi < existingVoices.length; vi++) {
        const v = new (getVoiceCtor())(vi)
        ;(v as unknown as { id: string }).id = String(vi)
        m.insert(0, v as unknown as SongXmlObject)
      }
    }
    measures.push(m)
    o += barQL
    if (o >= oMax) break
    num++
    // 防止无限循环（barQL=0）
    if (barQL <= 0) break
  }

  // 按起始 offset 分配元素到 Measure
  for (const e of contents) {
    // Voice 子 Stream：把它的元素分配到每个 measure 的对应 Voice
    if (e.classes.includes('Voice')) {
      const voiceIdx = existingVoices.indexOf(e)
      const srcElements = (e as unknown as { elements: readonly SongXmlObject[] }).elements
      for (const ve of srcElements) {
        const start = ve.offset
        let idx = 0
        for (let i = 0; i < measures.length; i++) {
          if (fracLessOrEqual(measures[i].offset, start)) idx = i
          else break
        }
        const m = measures[idx]
        const localOffset = fracSub(start, m.offset)
        const voices = m.elements.filter(el => el.classes.includes('Voice'))
        if (voiceIdx >= 0 && voiceIdx < voices.length) {
          (voices[voiceIdx] as unknown as { insert: (off: OffsetQL, el: SongXmlObject) => void }).insert(localOffset, ve)
        }
      }
      continue
    }

    const start = e.offset
    // 找到 start 落在哪个 measure（按 measure 边界）
    let idx = 0
    for (let i = 0; i < measures.length; i++) {
      if (fracLessOrEqual(measures[i].offset, start)) idx = i
      else break
    }
    const m = measures[idx]
    const localOffset = fracSub(start, m.offset)
    m.insert(localOffset, e)
  }

  return measures
}

/**
 * 阶段 B：切分溢出音符 + 加 tie。
 *
 * tie 链规则：
 * - 无 tie → 左 start，右 stop
 * - 左已是 start → 右 continue
 * - 左已是 stop → 左改 continue，右 stop
 * - 左已是 continue → 右 continue
 */
export function makeTies(measures: Measure[], ts: TimeSignature): void {
  const defaultBarQL = ts.measureQuarterLength

  for (let i = 0; i < measures.length; i++) {
    const m = measures[i]
    // 每个 measure 按活跃拍号算容量（支持中途变拍号），无则用默认
    const mTs = defaultTo((m as { activeTimeSignature?: TimeSignature | null, timeSignature?: TimeSignature | null }).activeTimeSignature,
      (m as { timeSignature?: TimeSignature | null }).timeSignature)
    const barQL = isDefined(mTs) ? mTs.measureQuarterLength : defaultBarQL
    // measure 内元素 offset 是相对的（0 起算），故小节末用 barQL（相对容量）
    const mEnd = barQL
    // 遍历副本（我们会修改 _elements）
    const snapshot = [...m.elements]
    for (const e of snapshot) {
      const eEnd = fracAdd(e.offset, e.quarterLength)
      const overshot = fracSub(eEnd, mEnd)
      if (!fracGreater(overshot, 0)) continue // 不溢出，跳过
      if (fracGreaterOrEqual(e.offset, mEnd)) continue // 起始已超过小节末

      // 当前小节内容纳的时值
      const qLenWithin = fracSub(mEnd, e.offset)
      const { left, right } = splitAtQuarterLength(e, qLenWithin)

      // left 保留原 offset（splitAtQuarterLength 创建新对象，offset 默认 0，必须显式继承）
      left.offset = e.offset
      // 替换 e 为 left（同 offset）
      const idx = m['_elements' as keyof Measure] as unknown as SongXmlObject[]
      const pos = idx.indexOf(e)
      if (pos >= 0) idx[pos] = left

      // 把 right 放到下一个 measure（必要时创建）
      let mNext = measures[i + 1]
      if (isNil(mNext)) {
        mNext = new Measure()
        mNext.number = m.number + 1
        mNext.offset = mEnd
        // 继承当前 measure 的 timeSignature
        const mTs = (m as { timeSignature?: TimeSignature }).timeSignature
        if (isDefined(mTs)) {
          ;(mNext as { timeSignature?: TimeSignature }).timeSignature = mTs
        }
        measures.push(mNext)
      }
      right.offset = mNext.offset
      mNext.insert(0, right)
    }
  }
}

/**
 * 补全不完整三连音组。
 *
 * 当一个三连音组未填满（如只有 1 个 1/3，需 3 个才 1 拍），后面紧跟一个非三连音的长音时
 * 把长音在"三连音组完成点"切开，让三连音组完整。
 *
 * 例：[1/3(三连音), 1(普通), 2/3(三连音)] → [1/3, 2/3(tie), 1/3(tie), 2/3]
 *   第一个 1/3 三连音组需 1 拍，已 1/3，差 2/3；后面的 1 被切成 2/3（补完组）+ 1/3。
 *
 * @param measure 单个小节（原地修改）
 */
export function splitElementsToCompleteTuplets(measure: Measure): void {
  const notesAndRests = [...measure.elements].filter(
    e => e instanceof Note || e instanceof Rest || e instanceof Chord,
  ).sort((a, b) => (fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0))

  let lastTuplet: Tuplet | null = null
  let partialSum = new Fraction(0)

  for (let i = 0; i < notesAndRests.length; i++) {
    const gn = notesAndRests[i]
    const dur = (gn as { duration: Duration }).duration
    // 取 tuplet（显式或反推物化的）
    let tuplet: Tuplet | null = null
    if (dur.tuplets.length > 0) {
      tuplet = dur.tuplets[0]
    } else {
      const resolved = (dur as { resolveTuplet(): { actualNotes: number; normalNotes: number } | null }).resolveTuplet()
      if (resolved) {
        tuplet = new Tuplet(resolved.actualNotes, resolved.normalNotes)
      }
    }

    if (tuplet && (isNil(lastTuplet) || sameTuplet(lastTuplet, tuplet))) {
      lastTuplet = tuplet
      partialSum = partialSum.add(Fraction.from(gn.quarterLength))
    } else {
      lastTuplet = null
      partialSum = new Fraction(0)
      continue
    }

    // ql_to_complete = tuplet.totalTupletLength - partialSum
    const qlToComplete = lastTuplet.totalTupletLength().sub(partialSum)
    if (qlToComplete.equals(new Fraction(0))) {
      lastTuplet = null
      partialSum = new Fraction(0)
      continue
    }

    // 下一个音（紧邻）
    const nextGn = notesAndRests[i + 1]
    if (isNil(nextGn)) continue
    // 必须紧邻（nextGn.offset == gn.offset + gn.quarterLength）
    const gap = Fraction.from(nextGn.offset).sub(Fraction.from(gn.offset).add(Fraction.from(gn.quarterLength)))
    if (!gap.equals(new Fraction(0))) continue

    if (qlToComplete.greaterThan(new Fraction(0)) && fracLess(qlToComplete, nextGn.quarterLength)) {
      // 把 nextGn 在 qlToComplete 处切开
      const qLenWithin: OffsetQL = qlToComplete
      const { left, right } = splitAtQuarterLength(nextGn as unknown as Note | Rest | Chord, qLenWithin)
      // left 替换 nextGn（同 offset），right 紧随其后 insert
      const els = (measure as unknown as { _elements: SongXmlObject[] })._elements
      const pos = els.indexOf(nextGn)
      if (pos >= 0) {
        left.offset = nextGn.offset
        els[pos] = left
      }
      right.offset = fracAdd(nextGn.offset, qLenWithin)
      ;(right as { activeSite?: unknown }).activeSite = measure
      els.push(right)
      ;(measure as unknown as { isSorted: boolean }).isSorted = false
      // 更新 notesAndRests 快照（插入 right）
      notesAndRests.splice(i + 1, 0, right as Note | Rest | Chord)
      // 仅调 nextGn.splitAtQuarterLength(ql_to_complete)，left 段的 duration 由
      // splitAtQuarterLength 内部按 leftQl 重新计算（自然得到对应 tuplet，如 5:4/half.1），
      // 不强制挂 lastTuplet、也不设 bracket=false。
      // bracket 由后续 makeTupletBracketsAll 按 completionCount 统一决定。
      partialSum = new Fraction(0)
      lastTuplet = null
    }
  }
}

/** 两个 Tuplet 是否相等。 */
function sameTuplet(a: Tuplet, b: Tuplet): boolean {
  if (a.numberNotesActual !== b.numberNotesActual) return false
  if (a.numberNotesNormal !== b.numberNotesNormal) return false
  // durationActual/Normal 的 type 也要相同（如 3:2/quarter ≠ 3:2/eighth）
  const aType = a.durationActual?.type
  const bType = b.durationActual?.type
  if (aType !== bType) return false
  // durationActual 的 dots 也要相同
  // （如 7:4/eighth.0 ≠ 7:4/eighth.1，二者 totalTupletLength 不同）
  const aDots = a.durationActual?.dots
  const bDots = b.durationActual?.dots
  return aDots === bDots
}

/**
 * 合并被 splitElementsToCompleteTuplets 不必要拆开的 tuplet 组。
 *
 * splitElementsToCompleteTuplets 会把三连音组后紧邻的普通音符切开补全 tuplet，
 * 产生 tie(start) + tie(stop) 的两段。但如果这个普通音符本来就不该是 tuplet
 * （只是被 split 强制切开），consolidate 把它们合并回单个音符。
 *
 * 合并条件（全部满足）：
 * - 连续（紧邻，无 gap）
 * - 同类型（都是 Note 或都是 Rest）
 * - 若是 Note，同 pitch
 * - 前一个 tie.type 是 start 或 continue，后一个是 stop 或 continue
 * - duration.expressionIsInferred = True
 * - **两个音符的 duration 都必须有 tuplet（len(tuplets)==1）**
 *   对齐 Python TupletSearchState.should_be_tested 的 `len(gn.duration.tuplets) == 1`
 *   条件——没有 tuplet 的普通 tied 音符不该被合并（那是用户预设的 tie，不是 split 产生的）
 *
 * 合并方式：延长第一个的 quarterLength，删除后续元素。
 */
function consolidateCompletedTuplets(measure: Measure): void {
  const els = (measure as unknown as { _elements: SongXmlObject[] })._elements
  const notesAndRests = [...els].filter(
    e => e instanceof Note || e instanceof Rest || e instanceof Chord,
  ).sort((a, b) => (fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0))

  let i = 0
  while (i < notesAndRests.length - 1) {
    const curr = notesAndRests[i]
    const next = notesAndRests[i + 1]
    const currDur = (curr as { duration: Duration }).duration
    const nextDur = (next as { duration: Duration }).duration

    // 必须紧邻
    const gap = Fraction.from(next.offset).sub(fractionFromOffsetQL(curr.offset).add(Fraction.from(curr.quarterLength)))
    if (!gap.equals(new Fraction(0))) { i++; continue }

    // 必须都 expressionIsInferred
    if (!currDur.expressionIsInferred || !nextDur.expressionIsInferred) { i++; continue }

    // 必须都有 tuplet（对齐 Python should_be_tested 的 len(tuplets)==1）
    // 没有 tuplet 的普通 tied 音符不该被合并（那是用户预设的 tie，不是 split 产生的）
    if (currDur.tuplets.length === 0 || nextDur.tuplets.length === 0) { i++; continue }

    // 必须有 tie 链：curr.tie 是 start/continue，next.tie 是 stop/continue
    const currTie = (curr as { tie?: { type?: string } | null }).tie
    const nextTie = (next as { tie?: { type?: string } | null }).tie
    if (isNil(currTie) || isNil(nextTie)) { i++; continue }
    if (currTie.type !== 'start' && currTie.type !== 'continue') { i++; continue }
    if (nextTie.type !== 'stop' && nextTie.type !== 'continue') { i++; continue }

    // 必须同类型 + 同 pitch（Note 的情况）
    if (curr instanceof Note && next instanceof Note) {
      const currPitch = (curr as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave
      const nextPitch = (next as unknown as { pitch: { nameWithOctave: string } }).pitch.nameWithOctave
      if (currPitch !== nextPitch) { i++; continue }
    } else if (curr instanceof Rest && next instanceof Rest) {
      // Rest 同类型 OK
    } else {
      // 类型不同（Note vs Rest 等）不合并
      i++; continue
    }

    // 合并：延长 curr 的 quarterLength，删 next
    const combinedQl = fractionFromOffsetQL(curr.quarterLength).add(Fraction.from(next.quarterLength))
    // 设 quarterLength（重新推断 type/dots）。
    // 注意：set quarterLength 不会清除已有的 _tuplets（_updateComponents 仅在 _tuplets
    // 为空时设新 tuplet）。合并后的 ql 通常是 2 的幂分母（无 tuplet），需要清 tuplet。
    // 用 set type 清（它会清 _tuplets + expressionIsInferred=false），type 从 components 推断。
    currDur.quarterLength = combinedQl
    const comps = (currDur as { components: ReadonlyArray<{ type: string; dots: number }> }).components
    if (comps.length > 0 && comps[0].type !== 'inexpressible') {
      ;(currDur as { type: string }).type = comps[0].type
    }
    // 清除 curr 的 tie（合并后不再需要）
    ;(curr as { tie?: unknown }).tie = undefined
    // 从 els 删除 next
    const pos = els.indexOf(next)
    if (pos >= 0) els.splice(pos, 1)
    ;(measure as unknown as { isSorted: boolean }).isSorted = false
    // 从 notesAndRests 删除 next（不推进 i，继续看能否再合并）
    notesAndRests.splice(i + 1, 1)
  }
}

/** OffsetQL → Fraction（内部辅助）*/
function fractionFromOffsetQL(v: OffsetQL): Fraction {
  return v instanceof Fraction ? v : Fraction.from(v)
}

/**
 * 给连续的三连音组设 tuplet.type = start/stop。
 *
 * 用户只给分数时值（如 1/3），三连音组的 start/stop 标记由此自动算：
 * 扫描 notesAndRests，用 completionCount（累计 QL）与 completionTarget
 * （一组连音的总时长）判定：前一个无 tuplet → start；累计达标或下一个无 tuplet → stop。
 *
 * 单个孤立三连音（前后都无）设为 startStop。
 *
 * 跨小节：状态（completionCount/completionTarget/previousTuplet）跨小节保持，
 * 因此连音组末音即使在下个小节也能正确获得 type='stop'。
 *
 * 注意：Python 对非标准连音（如 7:4 七连音）的 tuplet type 全部设为 'stop'
 * （非正常的 start/startStop/stop 模式），这是 Python 自身的 bug。
 * 本函数 TS 自行实现了正确的 start/stop 逻辑，不照搬 Python 的错误行为。
 */
function makeTupletBracketsAll(measures: Measure[]): void {
  // 第一遍：收集所有小节的 notesAndRests，物化分数时值为 Tuplet。
  interface Entry { el: Note | Rest | Chord; tuplet: Tuplet | null; ql: number }
  const entries: Entry[] = []
  for (const measure of measures) {
    for (const e of measure.elements) {
      if (e instanceof Note || e instanceof Rest || e instanceof Chord) {
        const dur = (e as { duration: Duration }).duration
        let tuplet: Tuplet | null = null
        if (dur.tuplets.length > 0) {
          tuplet = dur.tuplets[0]
        } else {
          // 分数时值：反推连音并物化
          const resolved = (dur as { resolveTuplet(): { actualNotes: number; normalNotes: number } | null }).resolveTuplet()
          if (resolved) {
            const newTup = new Tuplet(resolved.actualNotes, resolved.normalNotes)
            // 设 durationActual/Normal 的 type（用于 <tuplet-actual>/<tuplet-normal> 子元素）
            const ratio = new Fraction(resolved.normalNotes, resolved.actualNotes)
            const normalQl = Fraction.from(e.quarterLength).div(ratio)
            const normalDt = durationTupleFromQuarterLength(normalQl)
            if (normalDt.type !== 'inexpressible') {
              newTup.setDurationType(normalDt.type, normalDt.dots)
            }
            ;(dur as { attachTupletForDisplay(t: Tuplet): void }).attachTupletForDisplay(newTup)
            tuplet = newTup
          }
        }
        entries.push({ el: e, tuplet, ql: Fraction.from(e.quarterLength).toNumber() })
      }
    }
  }
  if (entries.length === 0) return

  // 第二遍：跨小节连续扫描，状态在前/小节间保持。
  let completionCount: number | Fraction = 0
  let completionTarget: number | Fraction | null = null
  let previousTuplet: Tuplet | null = null

  for (let i = 0; i < entries.length; i++) {
    const { tuplet, ql } = entries[i]
    const nextTuplet = i < entries.length - 1 ? entries[i + 1].tuplet : null

    if (isDefined(tuplet)) {
      // opFrac may return Fraction (for non-binary ql like 1/3).
      // Must convert to number before arithmetic to avoid Fraction+number=string bug.
      const prevNum = completionCount instanceof Fraction ? completionCount.toNumber() : (completionCount as number)
      completionCount = opFrac(prevNum + ql)
      // Fraction → number 安全转换（Number(Fraction) 返回 NaN，必须用 toNumber）
      const ccVal = completionCount instanceof Fraction ? completionCount.toNumber() : (completionCount as number)
      const ctVal = completionTarget instanceof Fraction ? completionTarget.toNumber() : (completionTarget as number | null)
      // 前一个无 tuplet → start（并重置 target）
      if (isNil(previousTuplet) || completionTarget === null) {
        if (isNil(nextTuplet)) {
          // 孤立单音三连音
          tuplet.type = 'startStop'
          tuplet.bracket = false
          completionCount = 0
        } else {
          tuplet.type = 'start'
          // 一组连音总时长 = totalTupletLength（numberNotesNormal × durationNormal.ql）
          const ttl = (tuplet as unknown as { totalTupletLength(): Fraction }).totalTupletLength()
          completionTarget = opFrac(ttl.toNumber())
        }
      } else if (isNil(nextTuplet) || ccVal >= defaultTo(ctVal, 0)) {
        // 累计达标或下一个无 tuplet → stop
        tuplet.type = 'stop'
        completionCount = 0
        completionTarget = null
      } else {
        // 中间音
        tuplet.type = null
      }
    } else {
      // 非 tuplet 音：重置
      completionCount = 0
      completionTarget = null
    }
    previousTuplet = tuplet
  }
}

/**
 * 切分音符为左右两半并加 tie。
 *
 * @param e 原始音符
 * @param quarterLength 左半的时值
 * @returns { left, right }：left 时值=quarterLength，right 时值=剩余
 */
function splitAtQuarterLength(e: SongXmlObject, quarterLength: OffsetQL): {
  left: SongXmlObject
  right: SongXmlObject
} {
  if (e instanceof Note) {
    const totalQl = Fraction.from(e.quarterLength)
    const leftQl = Fraction.from(quarterLength)
    const rightQl = totalQl.sub(leftQl)

    // splitAtQuarterLength(retainOrigin=True)：
    // left = 原地修改原对象 e（保留 spanner 引用），right = 新建 Note（clone pitch）。
    // e = self; e.duration = d1; eRemain = deepcopy(self); eRemain.duration = d2
    const left = e  // 原地：left 就是 e 本身
    // right 用 clone pitch（避免共享 Pitch/Accidental 导致 displayStatus 串扰）
    const right = new Note(e.pitch.clone(), {
      duration: rightQl,
      voice: e.voice,
      tie: undefined,
    })

    // tie 链规则
    const { leftTie, rightTie } = resolveTieTypes(e.tie)
    // 原地修改 left(e) 的 tie 和 duration
    if (isDefined(leftTie)) {
      left.tie = new Tie(leftTie)
    } else {
      left.tie = undefined
    }
    // 修改 left 的 duration（原对象）
    ;(left as unknown as { _noteDuration: Duration })._noteDuration = new Duration(leftQl)

    if (isDefined(rightTie)) {
      right.tie = new Tie(rightTie)
    }

    // 按 tieAttach 分发 expressions/articulations
    // 先清空 e 和 eRemain 的 lists，再按 tieAttach 分发
    const origExprs = [...e.expressions]
    const origArts = [...e.articulations]
    left.expressions = []
    left.articulations = []
    right.expressions = []
    right.articulations = []
    for (const exp of origExprs) {
      const ta = defaultTo((exp as { tieAttach?: 'first' | 'last' | 'all' }).tieAttach, 'all')
      const isTrill = exp.classes.includes('Trill') && !exp.classes.includes('Tremolo')
      if (ta === 'first' || ta === 'all') left.expressions.push(exp)
      if ((ta === 'last' || ta === 'all') && !isTrill) right.expressions.push(exp)
    }
    for (const art of origArts) {
      const ta = defaultTo((art as { tieAttach?: 'first' | 'last' | 'all' }).tieAttach, 'all')
      if (ta === 'first' || ta === 'all') left.articulations.push(art)
      if (ta === 'last' || ta === 'all') right.articulations.push(art)
    }

    // 若 pitch 已有 accidental，right 段设 displayStatus=false
    // （remainP.accidental.displayStatus = False）
    if ((rightTie === 'stop' || rightTie === 'continue') && isDefined(e.pitch.accidental)) {
      const rAcc = right.pitch.accidental
      if (isDefined(rAcc)) rAcc.displayStatus = false
    }
    return { left, right }
  }

  if (e instanceof Rest) {
    // Rest 切分：不加 tie，只拆时值。
    // splitAtQuarterLength：deepcopy 原对象后改 quarterLength（不新建）
    // 保留原 Duration 的 linked/type 状态。
    const totalQl = Fraction.from(e.quarterLength)
    const leftQl = Fraction.from(quarterLength)
    const rightQl = totalQl.sub(leftQl)
    const left = new Rest({ duration: leftQl })
    const right = new Rest({ duration: rightQl })
    // 保留原 Duration 的 unlinked 状态
    if (!e.duration.linked) {
      left.duration.linked = false
      right.duration.linked = false
    }
    return { left, right }
  }

  if (e instanceof Chord) {
    const totalQl = Fraction.from(e.quarterLength)
    const leftQl = Fraction.from(quarterLength)
    const rightQl = totalQl.sub(leftQl)
    //
    // left 各声部 tie=start（或沿用已有 tie 链规则），right 各声部 tie=stop/continue。
    const leftNotes = e.notes.map(n => {
      const { leftTie } = resolveTieTypes(n.tie)
      return new Note(n.pitch.clone(), {
        duration: leftQl,
        voice: e.voice,
        tie: leftTie,
      })
    })
    const rightNotes = e.notes.map(n => {
      const { rightTie } = resolveTieTypes(n.tie)
      const rn = new Note(n.pitch.clone(), {
        duration: rightQl,
        voice: e.voice,
        tie: rightTie,
      })
      // tie-stop/continue 的 accidental displayStatus=False
      if ((rightTie === 'stop' || rightTie === 'continue') && isDefined(n.pitch.accidental)) {
        const rAcc = rn.pitch.accidental
        if (isDefined(rAcc)) rAcc.displayStatus = false
      }
      return rn
    })
    const left = new Chord(leftNotes, { duration: leftQl, voice: e.voice })
    const right = new Chord(rightNotes, { duration: rightQl, voice: e.voice })
    // 让 Chord 内部的声部识别为 chord 成员（非首音带 chord 标记）
    for (let i = 1; i < left.notes.length; i++) {
      ;(left.notes[i] as { isChordMember?: boolean }).isChordMember = true
    }
    for (let i = 1; i < right.notes.length; i++) {
      ;(right.notes[i] as { isChordMember?: boolean }).isChordMember = true
    }
    // 复制 expressions/articulations 到 left（延续段不保留
    left.expressions = e.expressions
    left.articulations = e.articulations
    return { left, right }
  }

  // 其他类型不切分
  return { left: e, right: e }
}

/**
 * 计算 tie 链两端的 tie 类型。
 * 返回 { leftTie, rightTie }，供构造 Note 时传入。
 */
function resolveTieTypes(existingTie: Tie | undefined): { leftTie: T_TieType, rightTie: T_TieType } {
  if (isNil(existingTie)) {
    // 无 tie → 左 start，右 stop
    return { leftTie: 'start', rightTie: 'stop' }
  }
  if (existingTie.type === 'start') {
    // 左已是 start → 右 continue
    return { leftTie: 'start', rightTie: 'continue' }
  }
  if (existingTie.type === 'stop') {
    // 左是 stop → 改 continue，右 stop
    return { leftTie: 'continue', rightTie: 'stop' }
  }
  // 左是 continue → 右 continue
  return { leftTie: 'continue', rightTie: 'continue' }
}

/**
 * 阶段 C：补全小节剩余空间。
 *
 * 【用户明确要求的功能】：
 * - phase 1（默认开，disablePadding 时跳过）：每个未填满的小节补到拍号容量
 * - phase 2（多 part 补齐）：补到 padToTotalLength（= 最长 part 的 highestTime）
 *
 * 细节：
 * - 单 part 默认不补尾小节零头（disablePadding 跳过 phase 1）
 * - 多 part 会把短 part 补齐到最长 part（phase 2），用整 measure 全休止 +
 *   最后一个部分 measure 的休止
 */
function padTrailingRests(measures: Measure[], ts: TimeSignature, padToTotalLength = 0, disablePadding = false): void {
  if (measures.length === 0) return
  const barQL = ts.measureQuarterLength // Fraction

  // 1. 补全每个未填满的小节（用休止符填到拍号容量）—— disablePadding 时跳过
  // （单 part 默认不补尾小节零头）
  if (!disablePadding) {
    for (const m of measures) {
      // 多声部 measure：填充在各 Voice 内处理，不在 measure 级别加全休止
      if (m.elements.some(e => e.classes.includes('Voice'))) continue
      const mTs = defaultTo((m as { activeTimeSignature?: TimeSignature | null, timeSignature?: TimeSignature | null }).activeTimeSignature,
        (m as { timeSignature?: TimeSignature | null }).timeSignature)
      const currentBarQL = isDefined(mTs) ? mTs.measureQuarterLength : barQL
      // 计算本小节已用时长（各元素 offset+ql 的最大值）
      const usedF = m.elements.reduce((mx, e) => {
        const end = Fraction.from(e.offset).add(Fraction.from(e.quarterLength))
        return end.greaterThan(mx) ? end : mx
      }, new Fraction(0))
      if (usedF.lessThan(currentBarQL)) {
        const restQl = currentBarQL.sub(usedF)
        const rest = new Rest({ duration: [restQl.num, restQl.den] })
        // 回填小节容量，供 Rest.fullMeasure='auto' 判断是否全小节休止
        ;(rest as { _barDuration?: number })._barDuration = currentBarQL.toNumber()
        // 填充休止符设 hideObjectOnPrint=true（对齐 Python exporter 的 hideRests=True，
        // 导出时输出 print-object="no" print-spacing="yes"）
        ;(rest as unknown as { style: { hideObjectOnPrint: boolean } }).style.hideObjectOnPrint = true
        rest.offset = fracAdd(m.offset, usedF.toNumber())
        m.insert(usedF.toNumber(), rest)
      }
    }
  }

  // 2. 多 part 补齐：补到 padToTotalLength（最长 part 的 highestTime）
  // 短 part 用全休止 measure 补到长 part 的结束点。
  // 按整 measure 推进，最后不足一个 measure 的部分用一个部分时值的 rest。
  if (padToTotalLength > 0) {
    let lastMeasure = measures[measures.length - 1]
    let currentEnd = fracAdd(lastMeasure.offset, lastMeasure.barDuration.quarterLength)
    while (fracLess(currentEnd, padToTotalLength)) {
      // 本段能容纳的时长 = min(剩余到 padToTotalLength, 一个 measure 容量)
      const remainToPad = fracSub(padToTotalLength, currentEnd)
      const thisChunk = Math.min(Number(remainToPad), barQL.toNumber())
      const m = new Measure()
      m.number = lastMeasure.number + 1
      m.offset = currentEnd
      const rest = new Rest({ duration: thisChunk })
      // _barDuration 用小节实际容量（barQL），不是 thisChunk（可能不足一整小节）
      ;(rest as { _barDuration?: number })._barDuration = barQL.toNumber()
      m.insert(0, rest)
      measures.push(m)
      lastMeasure = m
      currentEnd = fracAdd(currentEnd, thisChunk)
    }
  }
}

/**
 * 填充小节内音符间的空隙休止。
 * padTrailingRests 只补尾部，此函数补中间。
 */
export function fillMeasureGaps(measures: Measure[], ts: TimeSignature): void {
  const barQL = ts.measureQuarterLength.toNumber()
  for (const m of measures) {
    const els = [...m.elements].sort((a, b) => (fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0))
    let cursor: OffsetQL = 0
    for (const e of els) {
      // 检测空隙
      if (fracGreater(e.offset, cursor)) {
        const gapQl = fracSub(e.offset, cursor)
        const rest = new Rest({ duration: Fraction.from(gapQl) })
        rest.offset = cursor
        m.insert(cursor, rest)
      }
      cursor = fracAdd(e.offset, e.quarterLength)
    }
    // 尾部空隙由 padTrailingRests 处理
    void barQL
  }
}

