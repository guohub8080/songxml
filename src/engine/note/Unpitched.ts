import { opFrac, type OffsetQL } from '@engine/common/numberTools'
import isDefined from '@engine/common/isDefined'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { NotRest } from '@engine/note/GeneralNote'
import { Duration, type T_DurationValue } from '@engine/duration/Duration'

/** Unpitched 配置。 */
export interface I_UnpitchedConfig {
  /** 显示音名（打击乐位置），如 'C'。 */
  displayStep?: string
  /** 显示八度。 */
  displayOctave?: number
  /** 时值。 */
  duration?: T_DurationValue
  /** 声部号。 */
  voice?: number
}

/**
 * 无音高音。
 *
 * 继承 NotRest（有 notehead/stemDirection/volume/beams），但无 pitch。
 * 用于打击乐等无确定音高的音。
 * displayStep/displayOctave 决定在五线谱上的位置。
 *
 *
 */
export class Unpitched extends NotRest {
  static className = 'Unpitched'
  override readonly isNote = false
  override readonly isRest = false
  /** Unpitched 标志。 */
  readonly isUnpitched = true

  /** 显示音名。默认 'B'。 */
  displayStep: string
  /** 显示八度。默认 4。 */
  displayOctave: number
  /** 时值。 */
  protected _unpitchedDuration: Duration
  override get duration(): Duration { return this._unpitchedDuration }
  override set duration(value: Duration) { this._unpitchedDuration = value }
  readonly voice: number

  constructor(displayStep?: string, config: I_UnpitchedConfig = {}) {
    super()
    this.displayStep = defaultTo(displayStep, defaultTo(config.displayStep, 'B'))
    this.displayOctave = defaultTo(config.displayOctave, 4)
    this._unpitchedDuration = new Duration(defaultTo(config.duration, 1))
    this.voice = defaultTo(config.voice, 1)
  }

  override get quarterLength(): OffsetQL {
    return opFrac(this.duration.quarterLength)
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = [
      el('unpitched', undefined,
        el('display-step', undefined, this.displayStep),
        el('display-octave', undefined, this.displayOctave),
      ),
      this.duration.durationElement(),
    ]
    // voice 仅多声部时输出，单声部 voice=1 省略（与 一致）
    if (this.voice !== 1) {
      children.push(el('voice', undefined, this.voice))
    }
    children.push(...this.duration.notationChildren())
    // notehead（对齐 Python：非默认时输出 parentheses="no"）
    if (isDefined(this.notehead) && this.notehead !== 'normal') {
      children.push(el('notehead', { parentheses: 'no' }, this.notehead))
    }
    return el('note', undefined, ...children)
  }

  protected override _reprInternal(): string {
    return `${this.displayStep}${this.displayOctave}`
  }
}
