import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isNumber from 'lodash/isNumber'

/**
 * 小节线。
 *
 * 用法：
 * - `new Barline('double')`
 * - `new Barline('final', 'right')`
 * - `new Barline` → 默认 'regular'
 *
 * type 接受标准名或同义词（'light-light'→'double', 'light-heavy'→'final'）。
 */

/** 合法的 barline type。 */
export type T_BarlineType =
  | 'regular' | 'dotted' | 'dashed' | 'heavy' | 'double' | 'final'
  | 'heavy-light' | 'heavy-heavy' | 'tick' | 'short' | 'none'

/** barline 位置。 */
export type T_BarlineLocation = 'left' | 'right' | 'middle'

/** MusicXML style 同义词 → 标准名。 */
const BAR_TYPE_SYNONYMS: Readonly<Record<string, T_BarlineType>> = {
  'light-light': 'double',
  'light-heavy': 'final',
}

/** 标准名 → MusicXML style。 */
const REVERSE_BAR_TYPE: Readonly<Record<string, string>> = {
  'double': 'light-light',
  'final': 'light-heavy',
}

/** 合法标准名集合（用于校验）。 */
const VALID_TYPES: ReadonlySet<string> = new Set<T_BarlineType>([
  'regular', 'dotted', 'dashed', 'heavy', 'double', 'final',
  'heavy-light', 'heavy-heavy', 'tick', 'short', 'none',
])

/** 规约 barline type。 */
function standardizeBarType(value: string | undefined): T_BarlineType {
  if (isNil(value)) return 'regular'
  const lower = value.toLowerCase()
  if (VALID_TYPES.has(lower as T_BarlineType)) return lower as T_BarlineType
  if (lower in BAR_TYPE_SYNONYMS) return BAR_TYPE_SYNONYMS[lower]
  throw new Error(`未知的 barline 类型：${value}`)
}

/** 标准名 → MusicXML bar-style。 */
function typeToMusicXMLBarStyle(value: T_BarlineType): string {
  if (value in REVERSE_BAR_TYPE) return REVERSE_BAR_TYPE[value]
  return value
}

/** Barline 配置（除 type/location 外）。 */
export interface I_BarlineConfig {
  location?: T_BarlineLocation
}

/**
 * 小节线。
 *
 * classSortOrder = -5。
 * 产出 `<barline location="..."><bar-style>...</bar-style></barline>`。
 */
export class Barline extends SongXmlObject {
  static className = 'Barline'
  override classSortOrder = -5

  readonly type: T_BarlineType
  readonly location: T_BarlineLocation | undefined

  constructor(type?: string, location?: T_BarlineLocation) {
    super()
    this.type = standardizeBarType(type)
    this.location = location
  }

  /** 返回 MusicXML bar-style 名。 */
  musicXMLBarStyle(): string {
    return typeToMusicXMLBarStyle(this.type)
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = [el('bar-style', undefined, this.musicXMLBarStyle())]
    return el('barline',
      { location: isNil(this.location) ? 'right' : this.location },
      ...children,
    )
  }

  protected _reprInternal(): string {
    return `type=${this.type}`
  }
}
