/**
 * MusicXML 完整导出器。
 *
 * 核心架构：
 * - GeneralObjectExporter: 任意对象 → Score → XML 字符串
 * - ScoreExporter: Score → <score-partwise> 根 + <part-list> + 遍历 parts
 * - PartExporter: Part → <part> → 遍历 measures
 * - MeasureExporter: Measure → <measure> → 遍历 elements
 *
 * classesToMethods 分发表。
 * 类名 → 导出方法。每个对象类型有专属的导出逻辑。
 */
import { SongXmlDebug } from '@engine/debug'
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el, renderToXml } from '@engine/musicxml/renderToXml'
import { XML_DECLARATION, DIVISIONS_PER_QUARTER, MUSICXML_VERSION, SOFTWARE } from '@engine/common/constants'
import { opFrac, fracEqual, fracAdd, fracSub, fracGreater, fracLess } from '@engine/common/numberTools'
import type { OffsetQL } from '@engine/common/numberTools'
import { Score } from '@engine/stream/Score'
import { Part } from '@engine/stream/Score'
import { Measure } from '@engine/stream/measure'
import { makeNotation, makeTies, splitElementsToCompleteTuplets } from '@engine/stream/makeNotation'
import { makeAccidentals } from '@engine/stream/makeAccidentals'
import { Note } from '@engine/note/Note'
import { Rest } from '@engine/note/Rest'
import { Chord } from '@engine/chord/Chord'
import { Tie, type T_TieType } from '@engine/note/Tie'
import { Duration as I_DurationCtor } from '@engine/duration/Duration'
import { Clef } from '@engine/clef/Clef'
import { KeySignature } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { MetronomeMark } from '@engine/tempo/MetronomeMark'
import { Dynamic } from '@engine/dynamics/Dynamic'
import { Barline } from '@engine/bar/Barline'
import { Repeat } from '@engine/bar/Repeat'
import { Instrument } from '@engine/instrument'
import { Metadata } from '@engine/metadata'
import { Interval } from '@engine/interval/Interval'
import { TextBox } from '@engine/text'
import { ScoreLayout } from '@engine/layout'
import { Slur, Glissando } from '@engine/spanner/Spanners'
import { SpannerBundle } from '@engine/spanner/Spanners'
import type { Spanner as SpannerType } from '@engine/spanner/Spanner'
import type { SongXmlObject } from '@engine/base'
import { Fraction } from '@engine/common/Fraction'
import isNil from 'lodash/isNil'
import isObject from 'lodash/isObject'
import defaultTo from 'lodash/defaultTo'
import { joinPartStaffsInPlace, joinableGroupsHasContent } from '@engine/musicxml/partStaffExporter'

/**
 * 完整 MusicXML 导出器。
 */
export class GeneralObjectExporter {
  static className = 'GeneralObjectExporter'
  score: Score
  /** 【仅供对比/调试】关闭小节补尾休止符。 */
  disablePadding: boolean

  constructor(score: Score, options: { disablePadding?: boolean } = {}) {
    this.score = score
    this.disablePadding = defaultTo(options.disablePadding, false)
  }

  parse(): string {
    return new ScoreExporter(this.score, { disablePadding: this.disablePadding }).parse()
  }
}

/**
 * Score 级导出器。
 */
export class ScoreExporter {
  static className = 'ScoreExporter'
  score: Score
  /** 【仅供对比/调试】关闭小节补尾休止符。 */
  disablePadding: boolean

  constructor(score: Score, options: { disablePadding?: boolean } = {}) {
    this.score = score
    this.disablePadding = defaultTo(options.disablePadding, false)
  }

  parse(): string {
    const tree = this.toElement()
    return XML_DECLARATION + renderToXml(tree).replace(XML_DECLARATION, '')
  }

  toElement(): ReactElement {
    const children: ReactElement[] = []

    // 多 staff join：导出前把同组 PartStaff 合并为单 Part。
    // 守卫：仅当 root PartStaff 的 measure 有元素时才 join（导入侧 separateOutPartStaves
    // 的元素分配若未产出元素，跳过 join 避免破坏导出）。
    if (joinableGroupsHasContent(this.score)) {
      joinPartStaffsInPlace(this.score)
    }

    // 若 Score 持有 Metadata 对象，用其 toElements（含 work/movement/identification/miscellaneous
    //  ScoreExporter 走 metadata）；否则回退到 score.title/composer 便捷字段。
    const md = this.score.metadata
    if (isDefined(md)) {
      children.push(...md.toElements())
      this.setEncodingFromMetadata(md, children)
    } else {
      this.setTitles(children)
      this.setIdentification(children)
    }
    // Score 上的 TextBox → <credit>
    this.setTextBoxCredits(children)
    this.setDefaults(children)
    children.push(this.setPartList())

    // 收集 Score 上的布局元素（ScoreLayout/PageLayout/SystemLayout）
    const layoutPrints = this.collectLayoutPrints()

    // 【用户明确要求的功能】计算各 part 最大时长，用于补全短 part 的尾部休止。
    // 单 part：补到最后一个小节填满；多 part：所有 part 补到最长 part 的总时长。
    // padToTotalLength 在 disablePadding 模式下仍保留（多 part 补齐是  本身行为
    //
    const padToTotalLength = Math.max(...this.score.parts.map(p => Number(p.highestTime)))

    for (let i = 0; i < this.score.parts.length; i++) {
      const partExporter = new PartExporter(this.score.parts[i], padToTotalLength, this.disablePadding)
      // 第一个 part 的第一个 measure 注入 <print>
      if (i === 0 && layoutPrints.length > 0) {
        partExporter.printElements = layoutPrints
      }
      children.push(partExporter.parse())
    }

    return el('score-partwise', { version: MUSICXML_VERSION }, ...children)
  }

  /**
   * 收集 Score 上的布局元素。
   * 返回应放入 <print> 的布局元素数组。
   */
  private collectLayoutPrints(): ReactElement[] {
    const layouts: ReactElement[] = []
    for (const e of this.score.elements) {
      // 检查是否是布局类（按 classSet 判断，避免直接 import layout 防循环）
      if (e.classes.includes('ScoreLayout') || e.classes.includes('PageLayout') || e.classes.includes('SystemLayout')) {
        const layoutEl = e as unknown as { toElement: () => ReactElement; pageLayout?: { toElement: () => ReactElement }; systemLayout?: { toElement: () => ReactElement } }
        // ScoreLayout 持有 pageLayout/systemLayout
        if (isDefined(layoutEl.pageLayout)) {
          layouts.push(layoutEl.pageLayout.toElement())
        }
        if (isDefined(layoutEl.systemLayout)) {
          layouts.push(layoutEl.systemLayout.toElement())
        }
        // 直接的 PageLayout/SystemLayout
        if (e.classes.includes('PageLayout') || e.classes.includes('SystemLayout')) {
          layouts.push(layoutEl.toElement())
        }
      }
    }
    return layouts
  }

  private setTitles(children: ReactElement[]): void {
    if (isDefined(this.score.title)) {
      children.push(el('work', undefined, el('work-title', undefined, this.score.title)))
    }
    if (isDefined(this.score.composer)) {
      // composer 放 identification
    }
  }

  private setIdentification(children: ReactElement[]): void {
    const encoders: ReactElement[] = [
      el('software', undefined, SOFTWARE),
      el('encoding-date', undefined, new Date().toISOString().split('T')[0]),
      // supports
      el('supports', { element: 'beam', type: 'yes' }),
      el('supports', { element: 'stem', type: 'yes' }),
      el('supports', { element: 'accidental', type: 'yes' }),
    ]
    const creators: ReactElement[] = []
    if (isDefined(this.score.composer)) {
      creators.push(el('creator', { type: 'composer' }, this.score.composer))
    }
    children.push(el('identification', undefined, ...creators, el('encoding', undefined, ...encoders)))
  }

  /**
   * 当 Score 有 Metadata 时，把 `<encoding>`（含 `<supports>`）追加到 identification。
   *（
   *  这里找到它并追加 encoding。）
   */
  private setEncodingFromMetadata(md: Metadata, children: ReactElement[]): void {
    // 找到 metadata.toElements 发的 identification（type === 'identification'）
    const identificationIdx = children.findIndex(c =>
      isObject(c) && (c as { type?: unknown }).type === 'identification')
    const encoders: ReactElement[] = [
      el('software', undefined, SOFTWARE),
      el('encoding-date', undefined, new Date().toISOString().split('T')[0]),
    ]
    // supports
    const supports: ReactElement[] = [
      el('supports', { element: 'beam', type: 'yes' }),
      el('supports', { element: 'stem', type: 'yes' }),
      el('supports', { element: 'accidental', type: 'yes' }),
    ]
    const encoding = el('encoding', undefined, ...encoders, ...supports)
    if (identificationIdx >= 0) {
      // 替换为追加 encoding 后的 identification
      const orig = children[identificationIdx] as ReactElement & { props: { children: ReactElement[] } }
      const origChildren = Array.isArray(orig.props.children) ? orig.props.children : [orig.props.children]
      const newIdent = el('identification', undefined, ...origChildren, encoding)
      children[identificationIdx] = newIdent
    }
    // md 用于未来扩展（如 software 列表）；当前 software 走 SOFTWARE 常量
    void md
  }

  /**
   * Score 上的 TextBox → `<credit><credit-words>`。
   */
  private setTextBoxCredits(children: ReactElement[]): void {
    for (const e of this.score.elements) {
      if (!e.classes.includes('TextBox')) continue
      const tb = e as unknown as { content?: string; page?: number }
      const text = defaultTo(tb.content, '')
      if (text === '') continue
      children.push(el('credit',
        { page: defaultTo(tb.page, 1) },
        el('credit-words', undefined, text),
      ))
    }
  }

  private setDefaults(children: ReactElement[]): void {
    children.push(el('defaults', undefined,
      el('scaling', undefined,
        el('millimeters', undefined, 7),
        el('tenths', undefined, 40),
      ),
    ))
  }

  private setPartList(): ReactElement {
    // 收集 Score 上的 StaffGroup spanner
    const staffGroups = this.score.elements.filter(
      e => e.classes.includes('StaffGroup'),
    ) as unknown as Array<{
      isFirst: (e: unknown) => boolean
      isLast: (e: unknown) => boolean
      name?: string
      abbreviation?: string
      symbol?: string
      barTogether: boolean | 'Mensurstrich'
      style?: { hideObjectOnPrint?: boolean }
    }>

    const partListChildren: ReactElement[] = []
    // part-group number 按出现顺序递增（ 约定从 1 开始
    let partGroupIndex = 1
    // 已分配 number 的 spanner → number
    const sgToNumber = new Map<unknown, number>()

    for (const part of this.score.parts) {
      // part-group type="start"（若该 part 是某 StaffGroup 的首部
      for (const sg of staffGroups) {
        if (sgToNumber.has(sg)) continue
        if (sg.isFirst(part)) {
          partListChildren.push(this.staffGroupToXmlPartGroup(sg, partGroupIndex))
          sgToNumber.set(sg, partGroupIndex)
          partGroupIndex += 1
        }
      }

      // score-part：用户没设 name 时输出空 <part-name/>
      const sp: ReactElement[] = [el('part-name', undefined, part.name)]
      // score-instrument + midi-instrument（从 part 上的 Instrument）
      const inst = part.elements.find(e => e instanceof Instrument) as Instrument | undefined
      if (isDefined(inst)) {
        const instChildren: ReactElement[] = [
          el('instrument-name', undefined, defaultTo(inst.instrumentName, '')),
        ]
        if (isDefined(inst.instrumentAbbreviation)) {
          instChildren.push(el('instrument-abbreviation', undefined, inst.instrumentAbbreviation))
        }
        sp.push(el('score-instrument', { id: `${part.id}-I1` }, ...instChildren))
        if (isDefined(inst.midiProgram)) {
          sp.push(el('midi-instrument', { id: `${part.id}-I1` },
            el('midi-channel', undefined, defaultTo(inst.midiChannel, 0) + 1),
            el('midi-program', undefined, inst.midiProgram + 1),
          ))
        }
      }
      partListChildren.push(el('score-part', { id: part.id }, ...sp))

      // part-group type="stop"（若该 part 是某 StaffGroup 的末部
      for (const sg of staffGroups) {
        if (sg.isLast(part)) {
          const num = sgToNumber.get(sg)
          if (isDefined(num)) {
            partListChildren.push(el('part-group', { number: String(num), type: 'stop' }))
          }
        }
      }
    }

    return el('part-list', undefined, ...partListChildren)
  }

  /**
   * 把 StaffGroup spanner 转为 `<part-group type="start">`。
   * 含 group-name/group-name-display（hideObjectOnPrint）/group-abbreviation/group-symbol/group-barline。
   */
  private staffGroupToXmlPartGroup(sg: {
    name?: string
    abbreviation?: string
    symbol?: string
    barTogether: boolean | 'Mensurstrich'
    style?: { hideObjectOnPrint?: boolean }
  }, number: number): ReactElement {
    const children: ReactElement[] = []
    if (isDefined(sg.name)) {
      children.push(el('group-name', undefined, sg.name))
      if (sg.style?.hideObjectOnPrint === true) {
        children.push(el('group-name-display', { 'print-object': 'no' }))
      }
    }
    if (isDefined(sg.abbreviation)) {
      children.push(el('group-abbreviation', undefined, sg.abbreviation))
    }
    if (isDefined(sg.symbol)) {
      children.push(el('group-symbol', undefined, sg.symbol))
    }
    // group-barline
    let barText = 'yes'
    if (sg.barTogether === false) barText = 'no'
    else if (sg.barTogether === 'Mensurstrich') barText = 'Mensurstrich'
    children.push(el('group-barline', undefined, barText))
    return el('part-group', { number: String(number), type: 'start' }, ...children)
  }
}

/**
 * 把 complex duration 的元素拆分成多个标准音值元素。
 *
 * ：导出前对每个 measure 调用 splitAtDurations(recurse=True)，把无法用单个
 * type+dots 表示的时值（如 1.25q = quarter+16th）拆成多个音，Note/Chord 用 tie 链连接。
 *
 * 实现
 * - 元素的 duration.components 有多个（type='complex'）时才拆分
 * - 第一个子元素 replace 原元素（同 offset），其余依次 insert
 * - Note/Chord：第一个 tie=start，中间 continue，最后 stop（沿用原 tie 时由 resolveTieTypes 处理）
 * - Rest：无需 tie
 *
 * @param measures makeNotation 产出的小节数组（原地修改其 _elements）
 */
function splitAtDurationsPass(measures: readonly Measure[]): void {
  for (const m of measures) {
    // 取快照（遍历中会修改 _elements）
    const snapshot = [...m.elements]
    for (const e of snapshot) {
      if (!(e instanceof Note) && !(e instanceof Rest) && !(e instanceof Chord)) continue
      const dur = (e as { duration: { components: ReadonlyArray<{ type: string; quarterLength: { toNumber(): number } }>; tuplets: readonly unknown[] } }).duration
      // 有 tuplet 的不在此拆分（三连音由 makeTupletBrackets 处理）
      if (dur.tuplets.length > 0) continue
      const comps = dur.components
      if (comps.length <= 1) continue
      // 只有一个组件但 inexpressible 也不拆（无法分解）
      if (comps.length === 1) continue

      const subElements = splitElementByComponents(e, comps.map(c => c.quarterLength.toNumber()))
      if (subElements.length <= 1) continue

      // 用第一个子元素替换原元素（同 offset），其余依次 insert
      const els = (m as unknown as { _elements: SongXmlObject[] })._elements
      const pos = els.indexOf(e)
      if (pos < 0) continue
      els[pos] = subElements[0]
      subElements[0].offset = e.offset
      // 回填 activeSite（与 coreInsert 一致）
      ;(subElements[0] as { activeSite?: unknown }).activeSite = m
      let accOffset = fracAdd(e.offset, subElements[0].quarterLength)
      for (let k = 1; k < subElements.length; k++) {
        const sub = subElements[k]
        sub.offset = accOffset
        ;(sub as { activeSite?: unknown }).activeSite = m
        els.push(sub)
        accOffset = fracAdd(accOffset, sub.quarterLength)
      }

      // 拆分后更新 spanner 锚点。
      // 若被拆分元素是某 spanner 的 first，则首个子元素成为新的 first；
      // 若是 last，则末个子元素成为新的 last。
      // 这样 slur stop / ottava stop 等会落在末个拆分片段上（而非首个）。
      const spannerSites = (e as unknown as {
        getSpannerSites: () => Array<{
          getFirst: () => SongXmlObject
          getLast: () => SongXmlObject
          replaceSpannedElement: (old: SongXmlObject, replacement: SongXmlObject) => void
        }>
      }).getSpannerSites()
      for (const sp of spannerSites) {
        if (sp.getFirst() === e) {
          sp.replaceSpannedElement(e, subElements[0])
        }
        if (sp.getLast() === e) {
          sp.replaceSpannedElement(e, subElements[subElements.length - 1])
        }
      }

      // 标记需要重排序（导出时 measure.elements getter 会 sortElements）
      ;(m as unknown as { isSorted: boolean }).isSorted = false
    }
  }
}

/**
 * 把 Interval 转为 `<transpose>` 元素。
 *
 * diatonic = directedGeneric mod 7（带符号），chromatic = semitones mod 12（带符号）
 * 超过八度的部分用 `<octave-change>`。
 */
export function intervalToXmlTranspose(i: Interval): ReactElement {
  const genericSteps = i.directedGeneric
  let musicxmlOctaveShift = Math.floor((Math.abs(genericSteps) - 1) / 7)
  let musicxmlDiatonic = (Math.abs(genericSteps) - 1) % 7
  let musicxmlChromatic = Math.abs(i.semitones) % 12
  if (genericSteps < 0) {
    musicxmlDiatonic *= -1
    musicxmlOctaveShift *= -1
    musicxmlChromatic *= -1
  }
  const children: ReactElement[] = [
    el('diatonic', undefined, musicxmlDiatonic),
    el('chromatic', undefined, musicxmlChromatic),
  ]
  if (musicxmlOctaveShift !== 0) {
    children.push(el('octave-change', undefined, musicxmlOctaveShift))
  }
  return el('transpose', undefined, ...children)
}

/**
 * 把单个元素按组件 quarterLength 列表拆成多个子元素。
 * - Note：同 pitch，tie 链 start→continue→...→stop（若原已有 tie 则沿用 resolveTieTypes 规则）
 * - Rest：无 tie
 * - Chord：所有声部同步 tie
 */
function splitElementByComponents(e: Note | Rest | Chord, componentQls: number[]): SongXmlObject[] {
  if (e instanceof Note) {
    //
    // 逐次切分，tie 链沿用原 tie 状态。原 tie=start 时链为 start→continue→...→continue
    // （不是 stop，因为 tie 会延续到下一个 measure 的 tie-stop 音）
    // 原 tie=none 时链为 start→continue→...→stop（全新 tie）。
    const tieTypes = computeTieChain(e.tie, componentQls.length)
    // 保存原始 expressions/articulations（retainOrigin 模式下 sub=e 会覆盖这些）
    const origExpressions = [...e.expressions]
    const origArticulations = [...e.articulations]
    const out: Note[] = []
    for (let i = 0; i < componentQls.length; i++) {
      let sub: Note
      if (i === 0) {
        // splitAtDurations retainOrigin：第一个子元素 = 原对象本身
        sub = e
        ;(sub as unknown as { _noteDuration: I_DurationCtor })._noteDuration = new I_DurationCtor(componentQls[i])
        sub.tie = isDefined(tieTypes[i]) ? new Tie(tieTypes[i] as T_TieType) : undefined
      } else {
        const clonedPitch = e.pitch.clone()
        sub = new Note(clonedPitch, {
          duration: componentQls[i],
          voice: e.voice,
          tie: defaultTo(tieTypes[i], undefined) as T_TieType | undefined,
        })
      }
      //
      // splitAtDurations 在 makeAccidentals 之后跑，新创建的 tie stop/continue 子元素
      // 未经过 R1 处理，必须显式设 displayStatus=false（ 的 makeAccidentals
      // 对 tie 延续端一律不显示临时记号）。
      if (tieTypes[i] === 'stop' || tieTypes[i] === 'continue') {
        const acc = (sub.pitch as { accidental?: { displayStatus: boolean | undefined } }).accidental
        if (isDefined(acc)) acc.displayStatus = false
      }
      // 按 tieAttach 分发 expressions/articulations（同 splitAtQuarterLength 行为）：
      // 用 origExpressions/origArticulations 而非 e.expressions（retainOrigin 模式下
      // sub=e 会覆盖 e.expressions，导致后续 i>0 的循环读到错误数据）。
      const isTrillExpr = (exp: unknown): boolean => {
        const classes = (exp as { classes?: readonly string[] }).classes
        return !!classes && classes.includes('Trill') && !classes.includes('Tremolo')
      }
      const tieType = defaultTo(tieTypes[i], undefined)
      const isTieStop = tieType === 'stop' || tieType === 'continue'
      if (i === 0) {
        sub.expressions = origExpressions.filter(exp => {
          const ta = defaultTo((exp as { tieAttach?: string }).tieAttach, 'all')
          return ta === 'first' || ta === 'all'
        })
        sub.articulations = origArticulations.filter(art => {
          const ta = defaultTo((art as { tieAttach?: string }).tieAttach, 'all')
          return ta === 'first' || ta === 'all'
        })
      }
      if (i === componentQls.length - 1) {
        const lastExprs = origExpressions.filter(exp => {
          const ta = defaultTo((exp as { tieAttach?: string }).tieAttach, 'all')
          if (isTrillExpr(exp) && isTieStop) return false
          return ta === 'last' || ta === 'all'
        })
        const lastArts = origArticulations.filter(art => {
          const ta = defaultTo((art as { tieAttach?: string }).tieAttach, 'all')
          return ta === 'last' || ta === 'all'
        })
        if (i === 0) {
          // 只有一个组件时合并 first+last
          sub.expressions = [...sub.expressions, ...lastExprs]
          sub.articulations = [...sub.articulations, ...lastArts]
        } else {
          sub.expressions = lastExprs
          sub.articulations = lastArts
        }
      }
      out.push(sub)
    }
    return out
  }
  if (e instanceof Rest) {
    return componentQls.map(q => new Rest({ duration: q }))
  }
  if (e instanceof Chord) {
    // Chord 拆分：每个声部同步 tie 链
    const out: Chord[] = []
    for (let i = 0; i < componentQls.length; i++) {
      // 用 clone 的 pitch 构造 Note（保留 accidental displayStatus），而非直接传 Pitch 给 Chord
      // （Chord 构造函数会把 Pitch 转成新 Note，丢失 accidental 状态）
      const subNotes = e.notes.map(n => new Note(n.pitch.clone(), {
        duration: componentQls[i],
        voice: e.voice,
      }))
      out.push(new Chord(subNotes, {
        duration: componentQls[i],
        voice: e.voice,
      }))
    }
    // 每个声部用各自的现有 tie 计算 tie 链
    for (let voiceIdx = 0; voiceIdx < e.notes.length; voiceIdx++) {
      const chain = computeTieChain(e.notes[voiceIdx].tie, componentQls.length)
      for (let i = 0; i < componentQls.length; i++) {
        const n = out[i].notes[voiceIdx]
        ;(n as { tie?: Tie }).tie = chain[i] ? new Tie(chain[i] as T_TieType) : undefined
        // tie stop/continue 端不显示 accidental
        if (chain[i] === 'stop' || chain[i] === 'continue') {
          const acc = (n.pitch as { accidental?: { displayStatus: boolean | undefined } }).accidental
          if (isDefined(acc)) acc.displayStatus = false
        }
      }
    }
    return out
  }
  return [e]
}

/**
 * 计算切分后各子元素的 tie 链。
 *
 * 规则：
 * - 原 tie 为 none：start → continue → ... → stop（全新 tie 链）
 * - 原 tie 为 start：start → continue → ... → continue（tie 延续到下个 measure）
 * - 原 tie 为 stop：continue → continue → ... → stop
 * - 原 tie 为 continue：continue → continue → ... → continue
 *
 * @param existingTie 原元素的 tie（可能 undefined）
 * @param nParts 切分成的子元素数
 * @returns 各子元素的 tie type 数组（无 tie 的位置为 null）
 */
function computeTieChain(existingTie: Tie | undefined, nParts: number): (T_TieType | null)[] {
  if (nParts === 1) {
    return [existingTie ? existingTie.type : null]
  }
  // 第一个子元素的 tie 类型
  let firstTie: T_TieType
  if (isNil(existingTie)) {
    firstTie = 'start'
  } else if (existingTie.type === 'start') {
    firstTie = 'start'
  } else {
    // stop / continue → 第一个变 continue
    firstTie = 'continue'
  }
  // 最后一个子元素的 tie 类型
  let lastTie: T_TieType
  if (isNil(existingTie)) {
    lastTie = 'stop'
  } else if (existingTie.type === 'start' || existingTie.type === 'continue') {
    // 原 tie 延续到后面 → 最后一个仍 continue
    lastTie = 'continue'
  } else {
    // 原 tie 是 stop → 最后一个 stop
    lastTie = 'stop'
  }
  const chain: (T_TieType | null)[] = []
  for (let i = 0; i < nParts; i++) {
    if (i === 0) chain.push(firstTie)
    else if (i === nParts - 1) chain.push(lastTie)
    else chain.push('continue')
  }
  return chain
}

/**
 * 对 measure 补 hidden rest 填满小节尾部空隙。
 *
 * 对齐 Python m21ToXml.py:404 的 makeRests(fillGaps=True, hideRests=True,
 * timeRangeFromBarDuration=True)——导出前对每个 measure 补全到 barDuration，
 * 补的 rest 设 hideObjectOnPrint=true（导出时输出 print-object="no" print-spacing="yes"）。
 */
function fillHiddenRests(m: Measure): void {
  const mTs = (m as { activeTimeSignature?: TimeSignature | null, timeSignature?: TimeSignature | null })
  const ts = defaultTo(mTs.activeTimeSignature, mTs.timeSignature)
  if (isNil(ts)) return
  // 多声部 measure：填充在各 Voice 内处理，不在 measure 级别加全休止
  if (m.elements.some(e => e.classes.includes('Voice'))) return
  const barQL: OffsetQL = ts.measureQuarterLength
  // 计算已用时长（各元素 offset+ql 的最大值）
  let used: OffsetQL = 0
  for (const e of m.elements) {
    if (e.classes.includes('Note') || e.classes.includes('Rest') || e.classes.includes('Chord')) {
      const end = fracAdd(e.offset, e.quarterLength)
      if (fracGreater(end, used)) used = end
    }
  }
  if (fracLess(used, barQL)) {
    const gapQl = fracSub(barQL, used)
    const rest = new Rest({ duration: gapQl })
    ;(rest as unknown as { style: { hideObjectOnPrint: boolean } }).style.hideObjectOnPrint = true
    rest.offset = used
    m.insert(used, rest as unknown as SongXmlObject)
  }
}

/**
 * Part 级导出器。
 */
export class PartExporter {
  static className = 'PartExporter'
  part: Part
  /** 注入到第一个 measure 的 <print> 布局元素（由 ScoreExporter 设置）。 */
  printElements: ReactElement[] = []
  /**
   * 补全目标总时长（【用户明确要求的功能】）。
   * 传给 makeNotation 的 padToTotalLength，用于补全未填满的小节。
   */
  padToTotalLength: number
  /** 【仅供对比/调试】关闭小节补尾休止符。 */
  disablePadding: boolean

  constructor(part: Part, padToTotalLength = 0, disablePadding = false) {
    this.part = part
    this.padToTotalLength = padToTotalLength
    this.disablePadding = disablePadding
  }

  parse(): ReactElement {
    // 若 part 已含 Measure（如导入后再导出），直接使用，不再跑 makeNotation。
    const existingMeasures = this.part.getElementsByClass(Measure)
    let measures: Measure[]
    if (existingMeasures.length > 0) {
      measures = [...existingMeasures] as Measure[]
      // 导入后导出的场景： Stream.makeNotation（base
      // 即使已有 measure 也跑 makeAccidentals + makeTies：
      // - makeAccidentals 设 displayStatus（调号还原号）
      // - makeTies 把溢出小节的音符拆分 + 加 tie
      const firstKey = this.part.getElementsByClass(KeySignature)[0] as KeySignature | undefined
      // makeAccidentals 的 NotRestLike.offset 仍为 number（边界接口待对齐 OffsetQL），
      // 这里 cast 规避 Measure.elements 的 OffsetQL 与 NotRestLike.offset:number 不兼容。
      makeAccidentals(measures as unknown as Parameters<typeof makeAccidentals>[0], firstKey)
      // TimeSignature 在 measure.timeSignature（导入侧设），不在 Part._elements
      const firstTs = (measures[0] as { timeSignature?: TimeSignature }).timeSignature
      if (isDefined(firstTs)) {
        makeTies(measures, firstTs)
      }
      // splitElementsToCompleteTuplets
      for (const m of measures) {
        splitElementsToCompleteTuplets(m)
      }
    } else {
      const measuresStream = makeNotation(this.part, {
        padToTotalLength: this.padToTotalLength,
        disablePadding: this.disablePadding,
      })
      measures = measuresStream.getElementsByClass(Measure) as Measure[]
    }

    // 对齐 Python GeneralObjectExporter.parse 的 makeRests(hideRests=True)：
    // 导出前对每个 measure 补 hidden rest 填满小节尾部空隙。
    // Python 在 m21ToXml.py:404 对整个 stream 调 makeRests(fillGaps=True,
    // hideRests=True, timeRangeFromBarDuration=True)，本库逐 measure 补。
    for (const m of measures) {
      fillHiddenRests(m)
    }

    // Ottava 范围内的音转 sounding pitch：
    // performTransposition 在 splitAtDurations 之前运行。
    // 这样 splitAtDurations clone pitch 时继承已转调的 pitch。
    for (const sp of this.part.spanners as SpannerType[]) {
      if (sp.classes.includes('Ottava')) {
        const ottava = sp as unknown as { performTransposition?: () => void }
        if (isDefined(ottava.performTransposition)) ottava.performTransposition()
      }
    }

    // 拆分 complex duration 元素为多个标准音值。
    // 在 performTransposition 之后（clone pitch 继承转调结果）。
    splitAtDurationsPass(measures)

    // 从 part 收集所有 spanner，构造 bundle 并分配 idLocal。
    // idLocal 作为 slur/wedge/ottava 的 number 属性，用于 start/stop 配对。
    const spannerBundle = new SpannerBundle(this.part.spanners as SpannerType[])
    spannerBundle.setIdLocals()

    const measureElements: ReactElement[] = []
    for (let i = 0; i < measures.length; i++) {
      const exporter = new MeasureExporter(measures[i], spannerBundle)
      if (i === 0 && this.printElements.length > 0) {
        exporter.printElements = this.printElements
      }
      measureElements.push(exporter.parse())
    }
    return el('part', { id: this.part.id }, ...measureElements)
  }
}

/**
 * Measure 级导出器。
 *
 * 含完整 classesToMethods 分发表。
 */
export class MeasureExporter {
  static className = 'MeasureExporter'
  measure: Measure
  /** 该 part 的 spanner 容器（由 PartExporter 注入*/
  spannerBundle: SpannerBundle
  /** 注入的 <print> 布局元素（由 PartExporter 设置，仅第一个 measure）。 */
  printElements: ReactElement[] = []

  constructor(measure: Measure, spannerBundle: SpannerBundle = new SpannerBundle()) {
    this.measure = measure
    this.spannerBundle = spannerBundle
  }

  parse(): ReactElement {
    const children: ReactElement[] = []

    // 回填每个 Rest 的 _barDuration。
    // 判断全小节休止需要知道小节容量，任意位置的 rest 都可能正好填满小节）
    const barDur = this.measure.barDuration.quarterLength.toNumber()
    for (const e of this.measure.elements) {
      if (e instanceof Rest) {
        ;(e as unknown as { _barDuration?: number })._barDuration = barDur
      }
    }

    // 0. <print>（布局，仅第一个 measure）
    if (this.printElements.length > 0) {
      children.push(el('print', { 'new-page': 'yes' }, ...this.printElements))
    }

    // 0.5 <ending type="start">（若本 measure 是某 RepeatBracket 的首锚点
    const endingStart = this.endingElement('start')
    if (isDefined(endingStart)) children.push(endingStart)

    // 1. <attributes>
    const attrEl = this.setMxAttributes()
    if (isDefined(attrEl)) children.push(attrEl)

    // 2. 遍历元素，按 classesToMethods 分发
    // 多声部：先处理非 Voice 元素 + backup，然后逐 Voice（0-based index）+ backup
    const sortedElements = [...this.measure.elements].sort((a, b) => fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0)
    const voiceStreams = sortedElements.filter(e => e.classes.includes('Voice'))
    if (voiceStreams.length > 0) {
      const barDur = this.measure.barDuration.quarterLength
      const backupDur = Math.round(Number(barDur) * DIVISIONS_PER_QUARTER)
      // 非 Voice 元素先处理（Clef/TimeSig/Barline 等）
      const nonVoiceElements = sortedElements.filter(e => !e.classes.includes('Voice'))
      const nonVoiceEndOffset = this.processElementGroup(nonVoiceElements, children)
      // backup 回到 0（仅有进度时）
      if (nonVoiceEndOffset > 0) {
        children.push(el('backup', undefined, el('duration', undefined, backupDur)))
      }
      // 逐 Voice 遍历（0-based index = voice 标签值）
      for (let vi = 0; vi < voiceStreams.length; vi++) {
        const vs = voiceStreams[vi] as unknown as { elements: readonly SongXmlObject[] }
        const voiceElements = [...vs.elements]
        // 设 _forceVoiceId 让 Note/Rest 输出 <voice>vi</voice>
        for (const e of voiceElements) {
          ;(e as unknown as { _forceVoiceId: number | undefined })._forceVoiceId = vi
        }
        const voiceEndOffset = this.processElementGroup(voiceElements, children)
        // 清除 _forceVoiceId
        for (const e of voiceElements) {
          ;(e as unknown as { _forceVoiceId: number | undefined })._forceVoiceId = undefined
        }
        // 非最后一个 Voice 且有进度：backup
        if (vi < voiceStreams.length - 1 && voiceEndOffset > 0) {
          children.push(el('backup', undefined, el('duration', undefined, backupDur)))
        }
      }
    } else {
      // 单声部：直接遍历所有元素
      this.processElementGroup(sortedElements, children)
    }

    // 3. barline（左/右）
    for (const endEl of this.measure.endElements) {
      children.push(...this.parseOneElement(endEl))
    }

    // 最终小节：final barline（light-heavy）
    if (this.measure.includeFinalBarline) {
      children.push(
        el('barline', { location: 'right' },
          el('bar-style', undefined, 'light-heavy'),
        ),
      )
    }

    // 4. <ending type="stop">（若本 measure 是某 RepeatBracket 的末锚点）
    const endingStop = this.endingElement('stop')
    if (isDefined(endingStop)) children.push(endingStop)

    return el('measure', { number: this.measure.number, implicit: 'no' }, ...children)
  }

  /**
   * 处理一组元素（按 offset 分组，非 GeneralNote 先于 GeneralNote）。
   * 单声部和多声部共用此逻辑。返回遍历结束时的 offsetInMeasure。
   */
  private processElementGroup(elements: SongXmlObject[], children: ReactElement[]): number {
    let offsetInMeasure = 0
    const sortedElements = [...elements].sort((a, b) => fracLess(a.offset, b.offset) ? -1 : fracGreater(a.offset, b.offset) ? 1 : 0)
    // 按 offset 分组
    const groups: SongXmlObject[][] = []
    let currentGroup: SongXmlObject[] = []
    let currentOffset: OffsetQL | undefined
    for (const e of sortedElements) {
      if (currentOffset === undefined || !fracEqual(e.offset, currentOffset)) {
        if (currentGroup.length > 0) groups.push(currentGroup)
        currentGroup = [e]
        currentOffset = e.offset
      } else {
        currentGroup.push(e)
      }
    }
    if (currentGroup.length > 0) groups.push(currentGroup)

    for (const group of groups) {
      const notesForLater: SongXmlObject[] = []
      for (const e of group) {
        const isGeneralNote = (e as unknown as { classes: readonly string[] }).classes.includes('GeneralNote')
        if (isGeneralNote) {
          notesForLater.push(e)
        } else {
          this.parseOneElementInline(e, offsetInMeasure, children)
        }
      }
      for (const e of notesForLater) {
        this.parseOneElementInline(e, offsetInMeasure, children)
        const elemAny = e as unknown as { quarterLength: number }
        const prevNum = (offsetInMeasure as unknown) instanceof Fraction ? (offsetInMeasure as unknown as { toNumber(): number }).toNumber() : offsetInMeasure
        offsetInMeasure = prevNum + elemAny.quarterLength
      }
    }
    return offsetInMeasure
  }

  private setMxAttributes(): ReactElement | null {
    const children: ReactElement[] = []

    if (this.measure.includeDivisions) {
      children.push(el('divisions', undefined, DIVISIONS_PER_QUARTER))
    }
    if (isDefined(this.measure.keySignature)) children.push(this.measure.keySignature.toElement())
    if (isDefined(this.measure.timeSignature)) children.push(this.measure.timeSignature.toElement())
    if (isDefined(this.measure.clef)) children.push(this.measure.clef.toElement())

    if (children.length === 0) return null
    return el('attributes', undefined, ...children)
  }

  /**
   * classesToMethods 分发表。
   * 按对象类型分发到的导出方法，返回元素数组（Chord 会展平为多个 <note>）。
   *
   * direction 型 spanner（wedge/ottava）通过 relatedSpanners 在元素前后注入 <direction>。
   */
  /**
   * 处理 direction offset 计算 + parseOneElement（内联到 parse 循环中）。
   * 同 setOffsetOptional 行为：非 GeneralNote 的 direction 元素，
   * 若 offset ≠ offsetInMeasure，设 _directionOffsetDiff。
   */
  private parseOneElementInline(e: SongXmlObject, offsetInMeasure: number, children: ReactElement[]): void {
    const isGeneralNote = (e as unknown as { classes: readonly string[] }).classes.includes('GeneralNote')
    if (!isGeneralNote) {
      const dirAny = e as unknown as { offset: number; _directionOffsetDiff?: number | undefined }
      const dirOffset = Number(dirAny.offset)
      const offsetInMeasureNum = (offsetInMeasure as unknown) instanceof Fraction
        ? (offsetInMeasure as unknown as { toNumber(): number }).toNumber() : offsetInMeasure
      const offsetDiff = dirOffset - offsetInMeasureNum
      const isBinaryOffset = isBinaryOffsetFn(dirOffset)
      const hasNumericDifference = !fracEqual(offsetDiff, 0)
      if (!Number.isNaN(dirOffset) && (!isBinaryOffset || hasNumericDifference)) {
        dirAny._directionOffsetDiff = Math.trunc(offsetDiff * DIVISIONS_PER_QUARTER)
      } else {
        dirAny._directionOffsetDiff = undefined
      }
    }
    children.push(...this.parseOneElement(e))
  }

  parseOneElement(element: unknown): ReactElement[] {
    const out: ReactElement[] = []
    const target = element as SongXmlObject

    // 插桩：对照 Python 的元素处理

    // Spanner 元素本身不作为独立 XML 输出（其 start/stop 锚点已在 note/measure 层面产出）。
    if (isDefined(target) && isObject(target) && 'classes' in target
      && (target as { classes: readonly string[] }).classes.includes('Spanner')) {
      return []
    }

    // direction 型 spanner 的 start（元素之前）
    if (isDefined(this.spannerBundle) && isDefined(target) && isObject(target)) {
      const { preList } = this.relatedSpanners(target)
      out.push(...preList)
    }

    if (element instanceof Chord) {
      // Chord 展平为多个 <note>（首音无 <chord/>，其余带 <chord/>）
      const chordNotes = element.toElements()
      // 对齐 Python：slur/tied 等 notation 型 spanner 的 start/stop 注入到和弦首音
      // relatedSpanners 返回 preList（start direction）和 notationSpanners（slur start/stop）
      if (isDefined(this.spannerBundle)) {
        const { preList, postList } = this.relatedSpanners(target)
        // preList（direction 型如 wedge/ottava）在 chord 之前
        out.push(...preList)
        out.push(...chordNotes)
        // postList（direction 型 stop）在 chord 之后
        out.push(...postList)
      } else {
        out.push(...chordNotes)
      }
    } else if (isDefined(element) && isObject(element) && 'toElement' in element) {
      const mxEl = (element as { toElement: () => ReactElement }).toElement()
      // mid-measure 的 Clef/KeySignature/TimeSignature 包 <attributes>。
      // 若该元素是 measure 起始属性（与 m.clef/keySignature/timeSignature 同一引用），
      // 已在 setMxAttributes 输出过，此处跳过避免重复。
      if (this.shouldWrapInAttributes(element)) {
        out.push(el('attributes', undefined, mxEl))
      } else if (this.isMeasureStartAttribute(element)) {
        // measure 起始属性已在 <attributes> 中输出，跳过
      } else {
        out.push(mxEl)
      }
    }
    // 未知对象：跳过（避免非法 <unsupported> 标签）

    // direction 型 spanner 的 stop（元素之后）
    if (isDefined(this.spannerBundle) && isDefined(target) && isObject(target)) {
      const { postList } = this.relatedSpanners(target)
      out.push(...postList)
    }

    return out
  }

  /**
   * 判断元素是否为 mid-measure 的 attributes 型（Clef/KeySignature/TimeSignature）
   * 且需包 `<attributes>`。
   *
   * measure 起始的 clef/key/time（即 measure.clef/keySignature/timeSignature 引用
   * 的同一对象）已在 setMxAttributes 单独发，不在此包裹；mid-measure 的（不在
   * measure 三个属性引用中）才需要包 `<attributes>`。
   */
  private shouldWrapInAttributes(element: unknown): boolean {
    if (!(element instanceof Clef) && !(element instanceof KeySignature)
      && !(element instanceof TimeSignature)) return false
    // 排除 measure 起始的三个（同一引用）
    if (element === this.measure.clef) return false
    if (element === this.measure.keySignature) return false
    if (element === this.measure.timeSignature) return false
    return true
  }

  /**
   * 判断元素是否是 measure 起始属性（与 m.clef/keySignature/timeSignature 同一引用）。
   * 这些已在 setMxAttributes 的 <attributes> 中输出，不应在 parseOneElement 中重复输出。
   */
  private isMeasureStartAttribute(element: unknown): boolean {
    if (!(element instanceof Clef) && !(element instanceof KeySignature)
      && !(element instanceof TimeSignature)) return false
    return element === this.measure.clef
      || element === this.measure.keySignature
      || element === this.measure.timeSignature
  }

  /**
   * 与目标元素相关的 direction 型 spanner。
   *
   * 返回 {preList, postList}：preList 是应出现在元素之前的 <direction>（wedge/ottava start）
   * postList 是应出现在元素之后的 <direction>（wedge/ottava stop）。
   * 仅处理 direction 型（Ottava/DynamicWedge/Line/PedalMarkSpanner），slur/glissando 在 Note.buildNotations 处理。
   */
  private relatedSpanners(target: SongXmlObject): { preList: ReactElement[]; postList: ReactElement[] } {
    const preList: ReactElement[] = []
    const postList: ReactElement[] = []
    // direction 型 spanner 的类名
    const directionClasses = ['Ottava', 'DynamicWedge', 'Line', 'PedalMarkSpanner']

    for (const className of directionClasses) {
      for (const sp of this.spannerBundle.getByClass(className)) {
        const isFirst = sp.isFirst(target)
        const isLast = sp.isLast(target)
        if (isFirst) preList.push(sp.toStartElement())
        // 同一元素可能既是首又是末（单元素 wedge）
        if (isLast) postList.push(sp.toStopElement())
      }
    }
    return { preList, postList }
  }

  /**
   * 生成 measure 级的 <ending> 元素。
   * 若本 measure 是某 RepeatBracket 的首/末锚点，返回 <ending> 元素；否则 undefined。
   */
  private endingElement(position: 'start' | 'stop'): ReactElement | undefined {
    const rbs = this.spannerBundle.getByClass('RepeatBracket') as unknown as
      Array<{ toStartElement: () => ReactElement; toStopElement: () => ReactElement; isFirst: (e: SongXmlObject) => boolean; isLast: (e: SongXmlObject) => boolean }>
    for (const rb of rbs) {
      if (position === 'start' && rb.isFirst(this.measure as unknown as SongXmlObject)) {
        return rb.toStartElement()
      }
      if (position === 'stop' && rb.isLast(this.measure as unknown as SongXmlObject)) {
        return rb.toStopElement()
      }
    }
    return undefined
  }
}

/**
 * 偏移量是否可用 2 的幂分母精确表示（即不涉及连音）。
 * 这类偏移的 Fraction 与 float == 为 True，不输出 <offset>。
 * 连音偏移（分母非 2 的幂）→ Fraction != float → 输出 <offset>。
 */
function isBinaryOffsetFn(offset: number): boolean {
  if (offset === 0) return true
  const f = Fraction.from(offset)
  const d = f.den
  // 分母是 2 的幂 → 二进制可表示
  return (d & (d - 1)) === 0
}
