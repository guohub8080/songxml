import defaultTo from 'lodash/defaultTo'
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'

/** 音节类型（ note.Lyric.syllabic）。 */
export type T_Syllabic = 'single' | 'begin' | 'middle' | 'end' | 'composite'

/** 歌词配置：可只给字符串，或带音节类型。 */
export interface I_LyricConfig {
  text: string
  /** 音节类型，默认 single（独立音节）。 */
  syllabic?: T_Syllabic
  /** 歌词行号，默认 1。 */
  number?: number
  /** 歌词标识符（非数字 number 时用，如 'part2verse1'）。 */
  identifier?: string
}

/**
 * 歌词（ note.Lyric）。
 *
 * MusicXML：`<lyric number="1"><syllabic>single</syllabic><text>...</text></lyric>`
 *
 * 支持复合歌词（components + elisionBefore）， toSongXml
 */
export class Lyric {
  static className = 'Lyric'
  /** 歌词文本。 */
  text: string
  /** 音节类型。 */
  syllabic: T_Syllabic
  /** 歌词行号（默认 1）。 */
  number: number
  /** 歌词标识符（非数字 number 时用）。 */
  identifier: string | undefined
  /**
   * 复合歌词组件。
   * 如 "co_e" → [Lyric('co', end), Lyric('e', single)]
   */
  components: Lyric[] | undefined
  /** 组件前的连音符号。 */
  elisionBefore: string | undefined

  constructor(textOrConfig: string | I_LyricConfig = '') {
    if (isString(textOrConfig)) {
      this.text = textOrConfig
      this.syllabic = 'single'
      this.number = 1
      this.identifier = undefined
    } else {
      this.text = textOrConfig.text
      this.syllabic = defaultTo(textOrConfig.syllabic, 'single')
      this.number = defaultTo(textOrConfig.number, 1)
      this.identifier = textOrConfig.identifier
    }
  }

  toElement(): ReactElement {
    const attrs: Record<string, string> = {}
    if (this.number !== 0) {
      attrs.number = String(this.number)
      attrs.name = String(this.number)
    }
    if (isDefined(this.identifier)) attrs.name = this.identifier

    // 复合歌词：输出多个 text/syllabic/elision
    if (isDefined(this.components) && this.components.length > 1) {
      const children: ReactElement[] = []
      for (let i = 0; i < this.components.length; i++) {
        const comp = this.components[i]
        if (i > 0 && isDefined(comp.elisionBefore)) {
          children.push(el('elision', undefined, comp.elisionBefore))
        }
        children.push(el('syllabic', undefined, comp.syllabic))
        children.push(el('text', undefined, comp.text))
      }
      return el('lyric', Object.keys(attrs).length > 0 ? attrs : undefined, ...children)
    }

    // 单一歌词
    return el(
      'lyric',
      Object.keys(attrs).length > 0 ? attrs : undefined,
      el('syllabic', undefined, this.syllabic),
      el('text', undefined, this.text),
    )
  }
}

/** 是否为非空歌词对象（供类型收窄）。 */
export function isLyric(v: unknown): v is Lyric {
  return v instanceof Lyric && isDefined(v.text) && v.text !== ''
}
