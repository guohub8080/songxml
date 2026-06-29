import { opFrac, type OffsetQL } from '@engine/common/numberTools'
import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import { fracEqual } from '@engine/common/numberTools'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { printObjectStyleAlignAttrs } from '@engine/musicxml/exportStyle'
import { GeneralNote } from '@engine/note/GeneralNote'
import { Duration, type T_DurationValue } from '@engine/duration/Duration'
import isNil from 'lodash/isNil'

/** Rest 配置。 */
export interface I_RestConfig {
  /** 时值，quarterLength（数字）或元组 [分子,分母]；默认 1（四分休止）。 */
  duration?: T_DurationValue
  /** 声部号，默认 1。 */
  voice?: number
}

/**
 * 休止符（ `note.Rest`）。
 *
 * 继承 {@link GeneralNote}（与 Note/Chord 同基类），但**不继承 NotRest**
 *（NotRest 持 pitch/volume/notehead/stem，Rest 无这些）。
 * 正确层级：`GeneralNote → { NotRest → Note/Chord, Rest }`。
 * MusicXML：`<note><rest/><duration>...<voice>...<type>...`
 */
export class Rest extends GeneralNote {
  static className = 'Rest'
  override readonly isRest = true
  override classSortOrder = 20
  protected _restDuration: Duration
  override get duration(): Duration { return this._restDuration }
  override set duration(value: Duration) { this._restDuration = value }
  readonly voice: number
  /**
   * 是否为全小节休止。
   * 'auto'（默认）：duration == barDuration 时按全小节休止显示（<rest measure="yes"/>，无 type/dot）。
   * true/'always'：强制全小节显示。
   * false：永不按全小节显示。
   */
  fullMeasure: boolean | 'auto' | 'always' = 'auto'

  constructor(config: I_RestConfig = {}) {
    super()
    this._restDuration = new Duration(defaultTo(config.duration, 1))
    this.voice = defaultTo(config.voice, 1)
  }

  override get quarterLength(): OffsetQL {
    return opFrac(this.duration.quarterLength)
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = []

    // 1. rest（全小节休止用 <rest measure="yes"/>
    if (this.isFullMeasureDisplay) {
      children.push(el('rest', { measure: 'yes' }))
    } else {
      children.push(el('rest'))
    }

    // 2. duration
    children.push(this.duration.durationElement())

    // 3. voice（多声部时由 _forceVoiceId 控制，单声部 voice=1 省略）
    if (this._forceVoiceId !== undefined) {
      children.push(el('voice', undefined, this._forceVoiceId))
    } else if (this.voice !== 1) {
      children.push(el('voice', undefined, this.voice))
    }

    // 4. type / dot / time-modification（全小节休止不输出 type/dot
    if (!this.isFullMeasureDisplay) {
      children.push(...this.duration.notationChildren())
    }

    // 5. tuplet notations（rest 也输出 tuplet start/stop 标签）
    // 同 Note 一样的 tuplet start/stop 流程。
    // makeTupletBracketsAll 会给连音组首音设 type=start、末音设 stop。
    const tupletNotations = this.buildTupletNotations()
    if (tupletNotations.length > 0) {
      children.push(el('notations', undefined, ...tupletNotations))
    }

    // 移除 null（children 不会有 null，但保 TS 安心）
    const clean = children.filter(c => isDefined(c))
    // print-style + print-object
    const attrs = printObjectStyleAlignAttrs(this)
    return el('note', Object.keys(attrs).length > 0 ? attrs : undefined, ...clean)
  }

  /**
   * 是否按全小节休止显示。
   * fullMeasure=true/'always' 或 fullMeasure='auto' 且 _barDuration 匹配时为 true。
   */
  private get isFullMeasureDisplay(): boolean {
    if (this.fullMeasure === true || this.fullMeasure === 'always') return true
    if (this.fullMeasure === 'auto' && isDefined(this._barDuration)) {
      return fracEqual(this._barDuration, this.quarterLength)
    }
    return false
  }

  /** 所在小节的容量（由 makeNotation 的 padTrailingRests 回填，供 fullMeasure='auto' 判断）。 */
  _barDuration: number | undefined

  /**
   * 构建 tuplet notations 子元素（同 Note.buildNotations 的 tuplet 部分）。
   * Rest 上的 tuplet start/stop 由 makeTupletBracketsAll 设置（填充补全休止符）。
   */
  private buildTupletNotations(): ReactElement[] {
    const notations: ReactElement[] = []
    for (const tup of this.duration.tuplets) {
      if (tup.type === 'start' || tup.type === 'startStop') {
        const tupletChildren: ReactElement[] = []
        if (tup.durationActual) {
          const actualChildren: ReactElement[] = [
            el('tuplet-number', undefined, String(tup.numberNotesActual)),
            el('tuplet-type', undefined, tup.durationActual.type),
          ]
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
