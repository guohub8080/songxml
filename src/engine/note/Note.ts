import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import type { Fraction } from '@engine/common/Fraction'
import { opFrac, fracSub, type OffsetQL } from '@engine/common/numberTools'
import type { SongXmlObject } from '@engine/base'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { printObjectStyleAlignAttrs } from '@engine/musicxml/exportStyle'
import { NotRest } from '@engine/note/GeneralNote'
import { Pitch } from '@engine/pitch/Pitch'
import { Duration, type T_DurationValue } from '@engine/duration/Duration'
import { accidentalToElement } from '@engine/pitch/Accidental'
import { Tie, type T_TieType } from './Tie'
import { Beam, type T_BeamMode } from '@engine/beam/Beam'
import { Lyric, type I_LyricConfig } from './Lyric'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'

/** Note 配置（除 pitch 外的属性）。 */
export interface I_NoteConfig {
  /** 时值，quarterLength（数字）或元组 [分子,分母]；默认 1（四分）。 */
  duration?: T_DurationValue
  /** 连音线。 */
  tie?: T_TieType
  /** 连杠（多条）。 */
  beams?: Array<{ level: number; mode: T_BeamMode }>
  /** 歌词。 */
  lyric?: string | I_LyricConfig
  /** 声部号，默认 1。 */
  voice?: number
  /** 是否和弦中的后续音（内部用，产出 `<chord/>`）。 */
  chord?: boolean
}

/**
 * 音符（ `note.Note`）。
 *
 * 构造接受 pitch 字符串或配置对象：
 * - `new Note('C#4')` —— 位置参数传音名字符串
 * - `new Note('C#4', { duration: 1, lyric: '你' })` —— 字符串 + 配置对象
 * - `new Note(pitchInstance, { duration: 1 })` —— 传 Pitch 对象
 * - `new Note({ duration: 1 })` —— 无 pitch 默认 C4
 *
 * 产出 `<note>` 元素，子元素严格遵循 MusicXML schema 顺序：
 * `[<chord/>] <pitch> <duration> [<tie>] <voice> <type> [<dot>...] [<accidental>] [<stem>] [<notehead>] [<beam>...] [<notations>] [<lyric>]`
 */
export class Note extends NotRest {
  static className = 'Note'
  override readonly isNote = true
  override classSortOrder = 20
  readonly pitch: Pitch
  protected _noteDuration: Duration
  override get duration(): Duration { return this._noteDuration }
  override set duration(value: Duration) { this._noteDuration = value }
  readonly voice: number
  /**
   * staff 编号（多 staff join 时设置，输出 `<staff>N</staff>`）。
   * undefined/0 时不输出。
   */
  staffNumber: number | undefined
  /** 是否和弦成员（决定是否输出 `<chord/>`）。 */
  readonly isChordMember: boolean

  constructor(pitch?: string | Pitch, config: I_NoteConfig = {}) {
    super()
    if (pitch instanceof Pitch) {
      this.pitch = pitch
    } else if (isString(pitch)) {
      this.pitch = new Pitch(pitch)
    } else {
      this.pitch = new Pitch('C4') // 默认 C4
    }
    this._noteDuration = new Duration(defaultTo(config.duration, 1))
    this.tie = isNil(config.tie) ? undefined : new Tie(config.tie)
    this.beams = (defaultTo(config.beams, [])).map(b => {
      const beam = new Beam()
      beam.number = b.level
      return beam
    })
    this.lyric = isNil(config.lyric) ? undefined : new Lyric(config.lyric)
    this.voice = defaultTo(config.voice, 1)
    this.isChordMember = config.chord === true
  }

  /**
   * 深拷贝（覆盖 base.clone，确保 pitch/duration 等独立）。
   */
  override clone(): this {
    const newNote = super.clone()
    // 深拷贝 readonly pitch（通过 Object.defineProperty 绕过 readonly）
    Object.defineProperty(newNote, 'pitch', {
      value: this.pitch.clone(),
      writable: false,
      configurable: true,
      enumerable: true,
    })
    return newNote
  }

  override get quarterLength(): OffsetQL {
    return opFrac(this.duration.quarterLength)
  }

  /**
   * 在指定 quarterLength 处切分音符。
   * 返回 { left, right }：left ql=quarterLength tie=start, right ql=剩余 tie=stop。
   *
   */
  override splitAtQuarterLength(q: OffsetQL): { left: Note; right: Note } {
    const totalQl = this.quarterLength
    const rightQl = fracSub(totalQl, q)
    const left = new Note(this.pitch, {
      duration: q,
      voice: this.voice,
      tie: 'start',
    })
    const right = new Note(this.pitch, {
      duration: rightQl,
      voice: this.voice,
      tie: 'stop',
    })
    return { left, right }
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = []

    // 1. 和弦标记（非首个音）
    if (this.isChordMember) children.push(el('chord'))

    // 2. grace（在 pitch 之前）
    const isGrace = this.duration.isGrace === true
    if (isGrace) {
      const graceAttrs: Record<string, unknown> = {}
      const slash = (this.duration as unknown as { slash?: boolean | null }).slash
      if (slash === true) graceAttrs.slash = 'yes'
      else if (slash === false) graceAttrs.slash = 'no'
      children.push(el('grace', Object.keys(graceAttrs).length > 0 ? graceAttrs : undefined))
    }

    // 3. pitch
    children.push(this.pitch.toElement())

    // 4. duration（grace note 跳过）
    if (!isGrace) {
      children.push(this.duration.durationElement())
    }

    // 4. tie（听感延音
    // continue 同样拆成 stop+start 两个 <tie> 标签。
    if (isDefined(this.tie)) {
      if (this.tie.type === 'continue') {
        children.push(el('tie', { type: 'stop' }))
        children.push(el('tie', { type: 'start' }))
      } else {
        children.push(this.tie.toElement())
      }
    }

    // 5. voice（默认 voice=1 不输出，对齐 Python 单声部 currentVoiceId=None）
    // 多声部模式下 MeasureExporter 设 _forceVoiceId > 0 时强制输出
    if (this._forceVoiceId !== undefined) {
      children.push(el('voice', undefined, this._forceVoiceId))
    } else if (this.voice !== 1) {
      children.push(el('voice', undefined, this.voice))
    }

    // 6. type / dot / time-modification
    // 顺序: type → dot → accidental → time-modification
    // 所以先输出 type+dot，然后 accidental，最后 time-modification
    const notationEls = this.duration.notationChildren()
    // notationChildren 返回 [type?, dot*, time-modification?]
    // time-modification 是最后一个元素（如果有 tuplet）
    const hasTuplet = this.duration.tuplets.length > 0
    if (hasTuplet && notationEls.length > 0) {
      // 最后一个元素是 time-modification，分离它
      const tmEl = notationEls[notationEls.length - 1]
      children.push(...notationEls.slice(0, -1))
      // 6b. staff
      if (isDefined(this.staffNumber) && this.staffNumber > 0) {
        children.push(el('staff', undefined, this.staffNumber))
      }
      // 7. accidental
      const acc = this.pitch.accidental
      if (acc?.displayStatus === true) {
        children.push(accidentalToElement(acc.alter))
      } else if (isNil(acc?.displayStatus) && this.pitch.hasAccidental) {
        children.push(accidentalToElement(this.pitch.alter!))
      }
      // 7b. time-modification
      children.push(tmEl)
    } else {
      children.push(...notationEls)
      // 6b. staff
      if (isDefined(this.staffNumber) && this.staffNumber > 0) {
        children.push(el('staff', undefined, this.staffNumber))
      }
      // 7. accidental
      const acc = this.pitch.accidental
      if (acc?.displayStatus === true) {
        children.push(accidentalToElement(acc.alter))
      } else if (isNil(acc?.displayStatus) && this.pitch.hasAccidental) {
        children.push(accidentalToElement(this.pitch.alter!))
      }
    }

    // 8. stem（仅当显式设置时输出，默认不输出 <stem>）
    // 顺序：stem 在 beam/notations 之前
    if (this.stemDirection === 'noStem') {
      children.push(el('stem', undefined, 'none'))
    } else if (this.stemDirection === 'up' || this.stemDirection === 'down' || this.stemDirection === 'double') {
      children.push(el('stem', undefined, this.stemDirection))
    }

    // 9. notehead：非默认时输出，或有 style.color 时也输出（对齐 Python dealWithNotehead）
    // Python 默认输出 parentheses="no"
    const stObj = (this as unknown as { style?: { color?: string } }).style
    const hasColor = isDefined(stObj) && isDefined(stObj.color) && stObj.color !== ''
    if (isDefined(this.notehead) && (this.notehead !== 'normal' || hasColor)) {
      const nhAttrs: Record<string, string> = { parentheses: 'no' }
      if (hasColor) nhAttrs.color = defaultTo(stObj!.color, '')
      children.push(el('notehead', nhAttrs, this.notehead))
    }

    // 10. beam（beam 在 stem 之后、notations 之前）
    for (const b of this.beams) children.push(b.toElement())

    // 11. notations（tied + articulations + technical + ornaments）
    const notationsChildren = this.buildNotations()
    if (notationsChildren.length > 0) {
      children.push(el('notations', undefined, ...notationsChildren))
    }

    // 12. lyric
    if (this.lyrics.length > 0 && isDefined(this.lyrics[0])) {
      children.push(this.lyrics[0].toElement())
    }

    // 13. print_style + print-object
    const attrs = printObjectStyleAlignAttrs(this)

    return el('note', Object.keys(attrs).length > 0 ? attrs : undefined, ...children)
  }

  /**
   * 构建 `<notations>` 的子元素。
   *
   * 构建逻辑：
   * 1. expressions：Ornament 子类 → `<ornaments>` 容器；其他（Fermata 等）→ 直接进 notations
   * 2. articulations：TechnicalIndication → `<technical>` 容器；其他 → `<articulations>` 容器
   * 3. tie → `<tied>`
   * 4. 按顺序：articulations, technical, ornaments（容器最后加）
   *
   * 每个对象的 toElement 返回单个元素（如 `<accent/>`），不自带容器。
   */
  private buildNotations(): ReactElement[] {
    const notations: ReactElement[] = []
    const articulationEls: ReactElement[] = []
    const technicalEls: ReactElement[] = []
    const ornamentEls: ReactElement[] = []

    // 1. expressions
    for (const expObj of this.expressions) {
      const isOrnament = expObj.classes.includes('Ornament')
      const mxExpression = expObj.toElement()
      if (isOrnament) {
        ornamentEls.push(mxExpression)
        // ornament 的 ornamentalPitch accidental-mark
        // 由 makeAccidentals（stream/makeAccidentals.ts）的 resolveOrnamentalAccDisplay 预计算
        const ornMarks = (expObj as { _ornamentalAccidentalMarks?: Array<{ name: string; placement: string }> })._ornamentalAccidentalMarks
        if (isDefined(ornMarks)) {
          for (const mark of ornMarks) {
            ornamentEls.push(el('accidental-mark', { placement: mark.placement }, mark.name))
          }
        }
      } else {
        // Fermata/RehearsalMark 等非 ornament 直接进 notations
        notations.push(mxExpression)
      }
    }

    // 2. articulations
    for (const aObj of this.articulations) {
      const isTechnical = aObj.classes.includes('TechnicalIndication')
      const mxArticulation = aObj.toElement()
      if (isTechnical) {
        technicalEls.push(mxArticulation)
      } else {
        articulationEls.push(mxArticulation)
      }
    }

    // 3. tied（连音线
    // continue 类型在 MusicXML 里用两个标签表示：<tied type="stop"/> + <tied type="start"/>
    // （一个 note 同时收尾前一组 tie 并开启后一组，常见于跨多小节拆分）。
    if (isDefined(this.tie)) {
      if (this.tie.type === 'continue') {
        notations.push(el('tied', { type: 'stop' }))
        notations.push(el('tied', { type: 'start' }))
      } else {
        notations.push(el('tied', { type: this.tie.type }))
      }
    }

    // 3.5 slur / glissando（notations 型 spanner
    // 通过 getSpannerSites 反查跨越本音符的 spanner，按 isFirst/isLast 输出 start/stop。
    // direction 型（wedge/ottava）不在此处理（由 MeasureExporter.relatedSpanners 注入 <direction>）。
    type NotationSpanner = {
      isFirst: (e: unknown) => boolean
      isLast: (e: unknown) => boolean
      toStartElement: () => ReactElement
      toStopElement: () => ReactElement
    }
    const objectSpanners = this.getSpannerSites(['Slur', 'Glissando']) as unknown as NotationSpanner[]
    for (const sp of objectSpanners) {
      // isFirst/isLast 用引用比较。对 Chord 首音 member（新对象），用 _chordRef 回溯到 Chord。
      const chordRef = (this as unknown as { _chordRef?: unknown })._chordRef
      const checkTarget = isDefined(chordRef) ? chordRef : this
      const isFirst = sp.isFirst(checkTarget as SongXmlObject)
      const isLast = sp.isLast(checkTarget as SongXmlObject)
      if (isFirst) {
        notations.push(sp.toStartElement())
      }
      // 同一元素可能既是首又是末
      if (isLast && !isFirst) {
        notations.push(sp.toStopElement())
      }
    }

    // 4. 按顺序追加容器
    // 顺序：articulations → technical → ornaments
    if (articulationEls.length > 0) {
      notations.push(el('articulations', undefined, ...articulationEls))
    }
    if (technicalEls.length > 0) {
      notations.push(el('technical', undefined, ...technicalEls))
    }
    if (ornamentEls.length > 0) {
      notations.push(el('ornaments', undefined, ...ornamentEls))
    }

    // 5. tuplet（三连音/连音组的首尾标记）放最后
    // tuplet 在 notations 列表最末追加。
    // makeTupletBracketsAll 会给连续连音组的首音设 type=start、末音设 stop。
    // 和弦非首音（_chordMemberIndex > 0）不输出 tuplet 标签（只在首音输出）。
    const chordMemberIdx = defaultTo((this as unknown as { _chordMemberIndex?: number })._chordMemberIndex, 0)
    for (const tup of this.duration.tuplets) {
      // 和弦非首音不输出 tuplet 标签（首音规则）
      if (chordMemberIdx > 0) break
      if (tup.type === 'start' || tup.type === 'startStop') {
        const tupletChildren: ReactElement[] = []
        if (tup.durationActual) {
          const actualChildren: ReactElement[] = [
            el('tuplet-number', undefined, String(tup.numberNotesActual)),
            el('tuplet-type', undefined, tup.durationActual.type),
          ]
          // 附点连音：tuplet-dot
          for (let d = 0; d < tup.durationActual.dots; d++) {
            actualChildren.push(el('tuplet-dot'))
          }
          tupletChildren.push(el('tuplet-actual', undefined, ...actualChildren))
        }
        if (tup.durationNormal) {
          const normalChildren: ReactElement[] = [
            el('tuplet-number', undefined, String(tup.numberNotesNormal)),
            el('tuplet-type', undefined, tup.durationNormal.type),
          ]
          for (let d = 0; d < tup.durationNormal.dots; d++) {
            normalChildren.push(el('tuplet-dot'))
          }
          tupletChildren.push(el('tuplet-normal', undefined, ...normalChildren))
        }
        notations.push(el('tuplet',
          { type: 'start', number: '1', bracket: tup.bracket === true ? 'yes' : 'no', placement: tup.placement },
          ...tupletChildren,
        ))
      }
      if (tup.type === 'stop' || tup.type === 'startStop') {
        notations.push(el('tuplet', { type: 'stop', number: '1' }))
      }
    }

    return notations
  }
}
