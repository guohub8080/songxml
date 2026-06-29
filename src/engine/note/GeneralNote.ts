/**
 * GeneralNote / NotRest。
 *
 * GeneralNote: 所有音符基类（Note/Rest/Chord），持 lyrics/expressions/articulations/tie。
 * NotRest: 非休止符基类（Note/Chord/Unpitched），持 notehead/stemDirection/volume/beams。
 *
 * 这两个中间类是 Note/Rest/Chord 共享功能的载体。
 */

import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import { Duration, type T_DurationValue } from '@engine/duration/Duration'
import { Tie, type T_TieType } from '@engine/note/Tie'
import { Lyric, type I_LyricConfig } from '@engine/note/Lyric'
import { Beam } from '@engine/beam/Beam'
import { Volume } from '@engine/volume'
import type { Articulation } from '@engine/articulations'
import type { Expression } from '@engine/expressions'
import { SongXmlException } from '@engine/exceptions21'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'

/** NotRestException。 */
export class NotRestException extends SongXmlException {
  static className = 'NotRestException'
  constructor(message?: string) {
    super(message)
    this.name = 'NotRestException'
    Object.setPrototypeOf(this, NotRestException.prototype)
  }
}

/** 合法的 stemDirection 值。 */
export const STEM_DIRECTION_NAMES = ['double', 'down', 'noStem', 'none', 'unspecified', 'up'] as const
export type T_StemDirection = typeof STEM_DIRECTION_NAMES[number]

/** 合法的 notehead 类型。 */
export const NOTEHEAD_TYPE_NAMES: readonly string[] = [
  'arrow down', 'arrow up', 'back slashed', 'circle dot', 'circle-x', 'circled', 'cluster',
  'cross', 'diamond', 'do', 'fa', 'fa up', 'inverted triangle', 'la', 'left triangle',
  'mi', 'none', 'normal', 'other', 're', 'rectangle', 'slash', 'slashed', 'so',
  'square', 'ti', 'triangle', 'x',
]

/**
 * GeneralNote。
 *
 * 所有音符类（Note/Rest/Chord）的基类。
 * 持有 lyrics / expressions / articulations / tie。
 */
export abstract class GeneralNote extends SongXmlObject {
  static className = 'GeneralNote'
  /** 是否为 Note（ isNote 类属性）。 */
  readonly isNote: boolean = false
  /** 是否为 Rest。 */
  readonly isRest: boolean = false
  /** 是否为 Chord。 */
  readonly isChord: boolean = false

  /** 歌词列表。 */
  lyrics: Lyric[] = []
  /** 表情记号列表。 */
  expressions: Expression[] = []
  /** 装饰法列表。 */
  articulations: Articulation[] = []

  /** 多声部导出时由 MeasureExporter 设的 voice index（0-based），undefined=单声部不输出。 */
  _forceVoiceId: number | undefined = undefined

  /** 连音线。 */
  protected _tie: Tie | undefined

  // ---- tie ----

  get tie(): Tie | undefined {
    return this._tie
  }
  set tie(value: Tie | undefined) {
    this._tie = value
  }

  // ---- lyric ----

  /** 简化的歌词 getter/setter（操作 lyrics[0]）。 */
  get lyric(): string | undefined {
    if (this.lyrics.length === 0) return undefined
    return this.lyrics.map(l => defaultTo(l.text, '')).join('\n')
  }
  set lyric(value: string | Lyric | undefined) {
    this.lyrics = []
    if (isNil(value)) return
    if (value instanceof Lyric) {
      this.lyrics.push(value)
      return
    }
    const lines = value.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const l = new Lyric(lines[i])
      ;(l as { number: number }).number = i + 1
      this.lyrics.push(l)
    }
  }

  /**
   * 添加歌词。
   */
  addLyric(text: string, lyricNumber?: number): void {
    if (isNil(lyricNumber)) {
      const maxNum = this.lyrics.length > 0 ? Math.max(...this.lyrics.map(l => defaultTo(l.number, 0))) : 0
      const l = new Lyric(text)
      ;(l as { number: number }).number = maxNum + 1
      this.lyrics.push(l)
    } else {
      const existing = this.lyrics.find(l => l.number === lyricNumber)
      if (existing) {
        ;(existing as { text: string }).text = text
      } else {
        const l = new Lyric(text)
        ;(l as { number: number }).number = lyricNumber
        this.lyrics.push(l)
      }
    }
  }

  /**
   * 插入歌词。
   */
  insertLyric(text: string, index = 0): void {
    this.lyrics.splice(index, 0, new Lyric(text))
    // 重新编号
    this.lyrics.forEach((l, i) => { (l as { number: number }).number = i + 1 })
  }

  // ---- 添加装饰法/表情 ----

  addArticulation(a: Articulation): this {
    this.articulations.push(a)
    return this
  }

  addExpression(e: Expression): this {
    this.expressions.push(e)
    return this
  }
}

/**
 * NotRest。
 *
 * 非休止符基类（Note/Chord/Unpitched）。
 * 持有 notehead / noteheadFill / noteheadParenthesis / stemDirection / volume / beams。
 */
export abstract class NotRest extends GeneralNote {
  static className = 'NotRest'
  protected _notehead: string | undefined = 'normal'
  protected _noteheadFill: boolean | undefined
  protected _noteheadParenthesis = false
  protected _stemDirection: string = 'unspecified'
  protected _volume: Volume | undefined
  /** 连杠。 */
  beams: Beam[] = []

  // ---- stemDirection ----

  get stemDirection(): string {
    return this._stemDirection
  }
  set stemDirection(direction: string | undefined) {
    if (isNil(direction)) {
      this._stemDirection = 'unspecified'
    } else if (direction === 'none') {
      this._stemDirection = 'noStem'
    } else if (!STEM_DIRECTION_NAMES.includes(direction as T_StemDirection)) {
      throw new NotRestException(`not a valid stem direction name: ${direction}`)
    } else {
      this._stemDirection = direction
    }
  }

  // ---- notehead ----

  get notehead(): string | undefined {
    return this._notehead
  }
  set notehead(value: string | undefined) {
    if (value === 'none' || isNil(value) || value === '') {
      this._notehead = undefined
    } else if (!NOTEHEAD_TYPE_NAMES.includes(value)) {
      throw new NotRestException(`not a valid notehead type name: '${value}'`)
    } else {
      this._notehead = value
    }
  }

  // ---- noteheadFill ----

  get noteheadFill(): boolean | undefined {
    return this._noteheadFill
  }
  set noteheadFill(value: boolean | undefined | string) {
    if (value === 'none' || isNil(value) || value === 'default') {
      this._noteheadFill = undefined
    } else if (value === true || value === 'filled' || value === 'yes') {
      this._noteheadFill = true
    } else if (value === false || value === 'notfilled' || value === 'no') {
      this._noteheadFill = false
    } else {
      throw new NotRestException(`not a valid notehead fill value: '${value}'`)
    }
  }

  // ---- noteheadParenthesis ----

  get noteheadParenthesis(): boolean {
    return this._noteheadParenthesis
  }
  set noteheadParenthesis(value: boolean) {
    this._noteheadParenthesis = value
  }

  // ---- volume ----

  /** 是否已有 Volume。 */
  hasVolumeInformation(): boolean {
    return isDefined(this._volume)
  }

  /** 获取/创建 Volume（延迟创建）。 */
  get volume(): Volume {
    if (isNil(this._volume)) {
      this._volume = new Volume({ client: this })
    }
    return this._volume
  }
  set volume(value: Volume) {
    this._volume = value
  }
}
