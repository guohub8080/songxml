/**
 * 文字处理。
 *
 * 核心函数：
 * - assembleLyrics: 拼接 Stream 中的歌词文本
 * - prependArticle / postpendArticle: 冠词前后调整
 * - TextBox: 任意位置文本框
 *
 * 不还原 LanguageDetector/Trigram（语言检测，分析功能）。
 */

import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import defaultTo from 'lodash/defaultTo'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import { SongXmlException } from '@engine/exceptions21'
import { TextStyle } from '@engine/style'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'

/**
 * 文字异常。
 */
export class TextException extends SongXmlException {
  static className = 'TextException'
  constructor(message?: string) {
    super(defaultTo(message, 'Text exception'))
    this.name = 'TextException'
    Object.setPrototypeOf(this, TextException.prototype)
  }
}

/**
 * 拼接 Stream 中的歌词文本。
 *
 * 遍历 Stream 中所有音符的第一个 lyric，按 syllabic（begin/middle/end/single）
 * 拼接成完整歌词文本。
 *
 *
 * @param stream 含音符的 Stream
 * @returns 拼接后的歌词字符串
 */
export function assembleLyrics(stream: {
  notesAndRests: ReadonlyArray<{
    lyric?: string
    lyrics?: ReadonlyArray<{ text?: string; syllabic?: string } | undefined>
  }>
}): string {
  let result = ''
  let previousWasJoining = false  // 前一个音节是 begin/middle（需连缀，不加空格）
  for (const n of stream.notesAndRests) {
    // 取第一个 lyric
    let text: string | undefined
    let syllabic: string | undefined
    if (isDefined(n.lyrics) && n.lyrics.length > 0 && isDefined(n.lyrics[0])) {
      text = n.lyrics[0].text
      syllabic = n.lyrics[0].syllabic
    } else if (isDefined(n.lyric)) {
      text = n.lyric
      syllabic = 'single'
    }
    if (isNil(text)) continue
    // 前一个音节是 begin/middle → 直接连缀（不加空格）
    // 前一个音节是 end/single → 加空格
    if (result.length > 0 && !previousWasJoining) {
      result += ' '
    }
    result += text
    // begin/middle → 后续连缀；end/single/undefined → 后续加空格
    previousWasJoining = syllabic === 'begin' || syllabic === 'middle'
  }
  return result
}

/**
 * 拼接所有声部的歌词。
 * 简化：对每个 lyric number（1,2,3...）分别 assembleLyrics，返回数组。
 */
export function assembleAllLyrics(stream: {
  notesAndRests: ReadonlyArray<{
    lyrics?: ReadonlyArray<{ text?: string; syllabic?: string; number?: number } | undefined>
  }>
}): string[] {
  // 收集所有 lyric number
  const numbers = new Set<number>()
  for (const n of stream.notesAndRests) {
    if (isDefined(n.lyrics)) {
      for (const l of n.lyrics) {
        if (isDefined(l) && isDefined(l.number)) numbers.add(l.number)
      }
    }
  }
  if (numbers.size === 0) return [assembleLyrics(stream)]
  const result: string[] = []
  for (const num of [...numbers].sort()) {
    // 过滤该 number 的 lyrics
    const filtered = {
      notesAndRests: stream.notesAndRests.map(n => ({
        lyric: undefined as string | undefined,
        lyrics: isNil(n.lyrics) ? [] : n.lyrics.filter(l => isDefined(l) && l.number === num),
      })),
    }
    result.push(assembleLyrics(filtered))
  }
  return result
}

/** 冠词参考表。 */
const ARTICLE_REFERENCE: Record<string, string[]> = {
  'en': ['the', 'a', 'an'],
  'de': ['der', 'die', 'das', 'des', 'dem', 'den', 'ein', 'eine', 'einer', 'einem', 'einen'],
  'nl': ['de', 'het', "'t", 'een'],
  'es': ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'],
  'pt': ['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas'],
  'fr': ['le', 'la', 'les', "l'", 'un', 'une', 'des', 'du', 'de la'],
  'it': ['il', 'lo', 'la', "l'", 'i', 'gli', 'le', "un'", 'un', 'uno', 'una',
         'del', 'dello', 'della', 'dei', 'degli', 'delle'],
  'ar': ['al-'],
}

/**
 * 冠词前移。
 * 'Ale is Dear, The' → 'The Ale is Dear'
 */
export function prependArticle(src: string, language?: string): string {
  if (!src.includes(',')) return src

  let ref: string[]
  if (isNil(language)) {
    ref = Object.values(ARTICLE_REFERENCE).flat()
  } else {
    ref = defaultTo(ARTICLE_REFERENCE[language], [])
  }

  const trailing = defaultTo(src.split(',').pop()?.trim(), '')
  const match = ref.find(candidate => trailing.toLowerCase() === candidate.toLowerCase())
  if (isDefined(match)) {
    const before = src.split(',').slice(0, -1).join(',').trim()
    // 用 trailing 的原始大小写（'Il' 而非表中小写 'il'）
    return `${trailing} ${before}`
  }
  return src
}

/**
 * 冠词后移。
 * 'The Ale is Dear' → 'Ale is Dear, The'
 */
export function postpendArticle(src: string, language?: string): string {
  if (!src.includes(' ')) return src

  let ref: string[]
  if (isNil(language)) {
    ref = Object.values(ARTICLE_REFERENCE).flat()
  } else {
    ref = defaultTo(ARTICLE_REFERENCE[language], [])
  }

  const leading = defaultTo(src.split(' ')[0]?.trim(), '')
  const match = ref.find(candidate => leading.toLowerCase() === candidate.toLowerCase())

  if (isDefined(match)) {
    const rest = src.split(' ').slice(1).join(' ')
    return `${rest}, ${leading}`
  }
  return src
}

/**
 * 文本框。
 *
 * 任意位置的文本，独立于音符/谱表。
 * classSortOrder = -31（文字表情是 -30）。
 */
export class TextBox extends SongXmlObject {
  static className = 'TextBox'
  override classSortOrder = -31
  private _textBoxStyle: TextStyle

  private _content: string | undefined
  private _page = 1

  constructor(content?: string) {
    super()
    this._content = content
    this._textBoxStyle = new TextStyle()
    this._textBoxStyle.absoluteX = 500
    this._textBoxStyle.absoluteY = 500
    this._textBoxStyle.alignVertical = 'top'
    this._textBoxStyle.alignHorizontal = 'center'
  }

  override get style(): TextStyle {
    return this._textBoxStyle
  }
  override set style(value: TextStyle) {
    this._textBoxStyle = value
  }

  get content(): string | undefined {
    return this._content
  }
  set content(value: string | undefined) {
    this._content = isString(value) ? value : String(value)
  }

  get page(): number {
    return this._page
  }
  set page(value: number) {
    this._page = Math.trunc(value)
  }

  override toElement(): ReactElement {
    return el('direction', undefined,
      el('direction-type', undefined,
        el('words',
          {
            'default-x': this.style.absoluteX,
            'default-y': this.style.absoluteY,
          },
          defaultTo(this._content, ''),
        ),
      ),
    )
  }

  protected override _reprInternal(): string {
    if (isNil(this._content)) return ''
    if (this._content.length > 10) return `'${this._content.slice(0, 10)}...'`
    return `'${this._content}'`
  }
}
